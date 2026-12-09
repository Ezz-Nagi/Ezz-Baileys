/**
 * Ezz Audio Sticker — stickers con sonido (proto patch + builders).
 *
 * WhatsApp codifica el audio embebido en el sticker vía campos no estándar
 * (audioMessage dentro de StickerMessage + FutureProofMessage field 1074).
 *
 * API de librería (sin comandos de bot):
 *   await ezzEnsureAudioStickerProto()
 *   await ezzSendAudioSticker(sock, jid, { visual, audio, packname, author })
 *
 * Requiere: ffmpeg en PATH. Opcional: sharp, node-webpmux.
 */

import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { ezzExecFfmpeg } from './ezz-ffmpeg.js';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);

/** Máx. segundos de audio/vídeo en el sticker */
export const EZZ_AUDIO_STICKER_MAX_SECONDS = 25;

// ---------------------------------------------------------------------------
// Proto patch (idempotente)
// ---------------------------------------------------------------------------

/**
 * Parchea proto.Message para serializar audioMessage dentro del sticker
 * y audioStickerMessage como FutureProofMessage (tag 1074).
 * @param {any} p - objeto proto (WAProto)
 */
export function ezzPatchAudioStickerProto(p) {
  const M = p?.Message;
  if (!M || M.__ezzAudioStickerPatched) return false;

  if (M.StickerMessage) {
    const prevEncode = M.StickerMessage.encode;
    M.StickerMessage.encode = function (mensaje, writer) {
      const audio = mensaje?.audioMessage;
      if (audio && Object.prototype.hasOwnProperty.call(mensaje, 'audioMessage')) {
        delete mensaje.audioMessage;
      }
      const w = prevEncode.call(this, mensaje, writer);
      if (audio && M.AudioMessage) {
        mensaje.audioMessage = audio;
        M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim();
      }
      return w;
    };
    if (typeof M.StickerMessage.fromObject === 'function') {
      const prevFrom = M.StickerMessage.fromObject;
      M.StickerMessage.fromObject = function (objeto) {
        const mensaje = prevFrom.call(this, objeto);
        if (objeto?.audioMessage) {
          mensaje.audioMessage = M.AudioMessage?.fromObject
            ? M.AudioMessage.fromObject(objeto.audioMessage)
            : objeto.audioMessage;
        }
        return mensaje;
      };
    }
  }

  const prevMsgEncode = M.encode;
  M.encode = function (mensaje, writer) {
    const audioSticker = mensaje?.audioStickerMessage;
    if (audioSticker) {
      if (Object.prototype.hasOwnProperty.call(mensaje, 'stickerMessage')) {
        delete mensaje.stickerMessage;
      }
      if (Object.prototype.hasOwnProperty.call(mensaje, 'audioStickerMessage')) {
        delete mensaje.audioStickerMessage;
      }
    }
    const w = prevMsgEncode.call(this, mensaje, writer);
    if (audioSticker && M.FutureProofMessage) {
      mensaje.audioStickerMessage = audioSticker;
      M.FutureProofMessage.encode(audioSticker, w.uint32(1074).fork()).ldelim();
    }
    return w;
  };

  if (typeof M.fromObject === 'function') {
    const prevFrom = M.fromObject;
    M.fromObject = function (objeto) {
      const mensaje = prevFrom.call(this, objeto);
      if (objeto?.audioStickerMessage) {
        const interno =
          objeto.audioStickerMessage.message || objeto.audioStickerMessage;
        if (
          interno?.stickerMessage &&
          objeto.audioStickerMessage.message?.stickerMessage?.audioMessage
        ) {
          interno.stickerMessage.audioMessage =
            objeto.audioStickerMessage.message.stickerMessage.audioMessage;
        }
        mensaje.audioStickerMessage = { message: interno };
        delete mensaje.stickerMessage;
        if (interno) Object.setPrototypeOf(mensaje, interno);
      }
      return mensaje;
    };
  }

  M.__ezzAudioStickerPatched = true;
  return true;
}

/** Aplica el parche al proto del paquete actual. */
export async function ezzEnsureAudioStickerProto() {
  try {
    const { proto } = await import('../../WAProto/index.js');
    ezzPatchAudioStickerProto(proto);
  } catch {}
  for (const name of ['ezz-baileys', 'baileys', '@whiskeysockets/baileys']) {
    try {
      const mod = await import(name);
      if (mod?.proto) ezzPatchAudioStickerProto(mod.proto);
      if (mod?.default?.proto) ezzPatchAudioStickerProto(mod.default.proto);
    } catch {}
  }
}

// ---------------------------------------------------------------------------
// EXIF / WebP
// ---------------------------------------------------------------------------

export function ezzCreateStickerExif(packname = '', author = '') {
  const json = {
    'sticker-pack-id': 'com.ezz.audiosticker',
    'sticker-pack-name': String(packname ?? ''),
    'sticker-pack-publisher': String(author ?? ''),
    emojis: ['🔊'],
  };
  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
    0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf-8');
  const exif = Buffer.concat([header, jsonBuf]);
  exif.writeUIntLE(jsonBuf.length, 14, 4);
  return exif;
}

export function ezzInsertExifWebp(webpBuffer, exifData) {
  if (
    !Buffer.isBuffer(webpBuffer) ||
    webpBuffer.length < 16 ||
    webpBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    webpBuffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return webpBuffer;
  }
  const fragments = [];
  let offset = 12;
  let hasVp8x = false;
  let animated = false;
  while (offset + 8 <= webpBuffer.length) {
    const id = webpBuffer.toString('ascii', offset, offset + 4);
    const size = webpBuffer.readUInt32LE(offset + 4);
    const padded = size + (size % 2);
    const end = Math.min(webpBuffer.length, offset + 8 + padded);
    const frag = Buffer.from(webpBuffer.subarray(offset, end));
    if (id === 'VP8X') hasVp8x = true;
    if (id === 'ANIM' || id === 'ANMF') animated = true;
    if (id !== 'EXIF') fragments.push({ id, fragment: frag });
    offset = end;
  }
  if (!hasVp8x) {
    const vp8x = Buffer.alloc(18);
    vp8x.write('VP8X', 0, 4, 'ascii');
    vp8x.writeUInt32LE(10, 4);
    vp8x[8] = 0x18;
    vp8x.writeUIntLE(511, 12, 3);
    vp8x.writeUIntLE(511, 15, 3);
    fragments.unshift({ id: 'VP8X', fragment: vp8x });
  } else {
    const entry = fragments.find((f) => f.id === 'VP8X');
    if (entry && entry.fragment.length >= 18) {
      entry.fragment[8] |= 0x08;
      if (animated) entry.fragment[8] |= 0x02;
    }
  }
  const pad = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0);
  const exifHeader = Buffer.alloc(8);
  exifHeader.write('EXIF', 0, 4, 'ascii');
  exifHeader.writeUInt32LE(exifData.length, 4);
  fragments.push({
    id: 'EXIF',
    fragment: Buffer.concat([exifHeader, exifData, pad]),
  });
  const body = Buffer.concat(fragments.map((f) => f.fragment));
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 4, 'ascii');
  riff.writeUInt32LE(body.length + 4, 4);
  riff.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([riff, body]);
}

export async function ezzAddStickerExif(webpBuffer, packname, author) {
  const exif = ezzCreateStickerExif(packname, author);
  try {
    const mod = await import('node-webpmux');
    const WebpImage = mod.default?.Image || mod.Image || mod.default;
    if (WebpImage) {
      const img = new WebpImage();
      await img.load(webpBuffer);
      img.exif = exif;
      return await img.save(null);
    }
  } catch {}
  return ezzInsertExifWebp(webpBuffer, exif);
}

export function ezzIsAnimatedWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return false;
  if (buffer.toString('ascii', 12, 16) === 'VP8X' && (buffer[20] & 0x02) !== 0) {
    return true;
  }
  return buffer.includes(Buffer.from('ANIM'));
}

// ---------------------------------------------------------------------------
// Conversores (ffmpeg / sharp)
// ---------------------------------------------------------------------------

async function withTemp(prefix, ext, fn) {
  const id = randomBytes(6).toString('hex');
  const file = path.join(os.tmpdir(), `${prefix}_${id}.${ext}`);
  try {
    return await fn(file, id);
  } finally {
    await fs.unlink(file).catch(() => {});
  }
}

export async function ezzVideoToStickerWebp(buffer, maxSeconds = EZZ_AUDIO_STICKER_MAX_SECONDS) {
  const id = randomBytes(6).toString('hex');
  const input = path.join(os.tmpdir(), `ezz_vid_${id}.mp4`);
  const output = path.join(os.tmpdir(), `ezz_vid_out_${id}.webp`);
  const profiles = [
    [10, 50],
    [8, 36],
    [6, 24],
    [5, 16],
  ];
  try {
    await fs.writeFile(input, buffer);
    let webp = null;
    for (const [fps, q] of profiles) {
      await ezzExecFfmpeg( [
        '-y',
        '-i',
        input,
        '-t',
        String(maxSeconds),
        '-vf',
        `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-compression_level',
        '6',
        '-q:v',
        String(q),
        '-loop',
        '0',
        '-preset',
        'picture',
        '-an',
        '-vsync',
        '0',
        output,
      ]);
      webp = await fs.readFile(output);
      if (webp.length <= 880 * 1024) break;
    }
    return webp;
  } finally {
    await fs.unlink(input).catch(() => {});
    await fs.unlink(output).catch(() => {});
  }
}

export async function ezzImageToStickerWebp(buffer) {
  try {
    const sharp = (await import('sharp')).default;
    return await sharp(buffer, { animated: true })
      .rotate()
      .resize(512, 512, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    const id = randomBytes(6).toString('hex');
    const input = path.join(os.tmpdir(), `ezz_img_${id}.jpg`);
    const output = path.join(os.tmpdir(), `ezz_img_out_${id}.webp`);
    try {
      await fs.writeFile(input, buffer);
      await ezzExecFfmpeg( [
        '-y',
        '-i',
        input,
        '-vf',
        'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1',
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-q:v',
        '80',
        '-an',
        output,
      ]);
      return await fs.readFile(output);
    } finally {
      await fs.unlink(input).catch(() => {});
      await fs.unlink(output).catch(() => {});
    }
  }
}

function parseFfmpegDuration(stderr) {
  const matches = [...String(stderr || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  if (!matches.length) return 0;
  const last = matches[matches.length - 1];
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]);
}

export function ezzGenerateWaveform(seedBuffer, length = 64) {
  const form = Buffer.alloc(length);
  for (let i = 0; i < length; i++) {
    const b =
      seedBuffer && seedBuffer.length
        ? seedBuffer[(i * 19 + 7) % seedBuffer.length]
        : i * 11;
    form[i] = 18 + (b % 76);
  }
  return form;
}

/**
 * Convierte audio arbitrario a OGG/Opus (ptt-friendly).
 * @returns {{ oggBuffer: Buffer, realSeconds: number }}
 */
export async function ezzAudioToOggOpus(
  buffer,
  extension = 'mp3',
  maxSeconds = EZZ_AUDIO_STICKER_MAX_SECONDS,
) {
  const id = randomBytes(6).toString('hex');
  const input = path.join(os.tmpdir(), `ezz_ptt_in_${id}.${extension}`);
  const output = path.join(os.tmpdir(), `ezz_ptt_out_${id}.ogg`);
  try {
    await fs.writeFile(input, buffer);
    const { stderr } = await ezzExecFfmpeg( [
      '-y',
      '-i',
      input,
      '-vn',
      '-map',
      '0:a:0',
      '-t',
      String(maxSeconds),
      '-af',
      'aresample=48000:async=1:first_pts=0',
      '-c:a',
      'libopus',
      '-b:a',
      '48k',
      '-vbr',
      'on',
      '-compression_level',
      '10',
      '-ac',
      '1',
      '-ar',
      '48000',
      '-application',
      'audio',
      '-avoid_negative_ts',
      'make_zero',
      '-f',
      'ogg',
      output,
    ]);
    const oggBuffer = await fs.readFile(output);
    if (!oggBuffer || oggBuffer.length < 200) {
      throw new Error('Audio vacío o demasiado corto');
    }
    return { oggBuffer, realSeconds: parseFfmpegDuration(stderr) };
  } finally {
    await fs.unlink(input).catch(() => {});
    await fs.unlink(output).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Build + send
// ---------------------------------------------------------------------------

/**
 * Prepara audioMessage (OGG/Opus ptt) listo para incrustar.
 * @param {any} sock - socket con waUploadToServer
 */
export async function ezzPrepareStickerAudioMessage(
  sock,
  audioBuffer,
  extension = 'mp3',
  secondsHint = 0,
) {
  const { prepareWAMessageMedia } = await import('../Utils/messages.js');
  const { oggBuffer, realSeconds } = await ezzAudioToOggOpus(audioBuffer, extension);
  const { audioMessage } = await prepareWAMessageMedia(
    { audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true },
    { upload: sock.waUploadToServer },
  );
  const secs =
    realSeconds > 0 ? realSeconds : secondsHint > 0 ? secondsHint : 5;
  audioMessage.seconds = Math.max(
    1,
    Math.min(EZZ_AUDIO_STICKER_MAX_SECONDS, Math.round(secs)),
  );
  audioMessage.ptt = true;
  audioMessage.mimetype = 'audio/ogg; codecs=opus';
  if (!audioMessage.waveform?.length) {
    audioMessage.waveform = ezzGenerateWaveform(oggBuffer);
  }
  return audioMessage;
}

/**
 * Envía un audio-sticker ya con buffers listos.
 *
 * @param {any} sock
 * @param {string} jid
 * @param {{
 *   stickerWebp: Buffer,
 *   audioMessage: object,
 *   isAnimated?: boolean,
 * }} opts
 */
export async function ezzRelayAudioSticker(sock, jid, opts) {
  await ezzEnsureAudioStickerProto();
  const { prepareWAMessageMedia } = await import('../Utils/messages.js');
  const prepared = await prepareWAMessageMedia(
    { sticker: opts.stickerWebp, isAnimated: Boolean(opts.isAnimated) },
    { upload: sock.waUploadToServer },
  );
  prepared.stickerMessage.isAnimated = Boolean(opts.isAnimated);
  prepared.stickerMessage.audioMessage = opts.audioMessage;

  const payload = {
    __proto__: prepared,
    audioStickerMessage: { message: prepared },
    messageContextInfo: { messageSecret: randomBytes(32) },
  };
  return sock.relayMessage(jid, payload, {});
}

/**
 * API de alto nivel: visual (imagen/vídeo/webp) + audio → audio-sticker.
 *
 * @param {any} sock
 * @param {string} jid
 * @param {{
 *   visualBuffer: Buffer,
 *   visualKind: 'image'|'video'|'webp',
 *   audioBuffer: Buffer,
 *   audioExtension?: string,
 *   audioSeconds?: number,
 *   packname?: string,
 *   author?: string,
 * }} opts
 */
export async function ezzSendAudioSticker(sock, jid, opts) {
  const {
    visualBuffer,
    visualKind,
    audioBuffer,
    audioExtension = 'mp3',
    audioSeconds = 0,
    packname = 'Ezz Audio Sticker',
    author = 'Ezz',
  } = opts;

  if (!Buffer.isBuffer(visualBuffer) || !visualBuffer.length) {
    throw new Error('ezzSendAudioSticker: visualBuffer vacío');
  }
  if (!Buffer.isBuffer(audioBuffer) || !audioBuffer.length) {
    throw new Error('ezzSendAudioSticker: audioBuffer vacío');
  }

  await ezzEnsureAudioStickerProto();

  let webp = visualBuffer;
  if (visualKind === 'video') {
    webp = await ezzVideoToStickerWebp(visualBuffer);
  } else if (visualKind === 'image') {
    webp = await ezzImageToStickerWebp(visualBuffer);
  } else if (visualKind === 'webp') {
    webp = visualBuffer;
  } else {
    throw new Error(`visualKind no soportado: ${visualKind}`);
  }

  webp = await ezzAddStickerExif(webp, packname, author);
  const isAnimated =
    visualKind === 'video' || ezzIsAnimatedWebp(webp);

  // Si el visual es vídeo, el audio puede venir del mismo archivo
  const audioMsg = await ezzPrepareStickerAudioMessage(
    sock,
    audioBuffer,
    audioExtension,
    audioSeconds,
  );

  return ezzRelayAudioSticker(sock, jid, {
    stickerWebp: webp,
    audioMessage: audioMsg,
    isAnimated,
  });
}

/**
 * Atajo: vídeo con su propia pista de audio → audio-sticker.
 */
export async function ezzSendAudioStickerFromVideo(
  sock,
  jid,
  videoBuffer,
  options = {},
) {
  return ezzSendAudioSticker(sock, jid, {
    visualBuffer: videoBuffer,
    visualKind: 'video',
    audioBuffer: videoBuffer,
    audioExtension: 'mp4',
    audioSeconds: options.seconds || 0,
    packname: options.packname,
    author: options.author,
  });
}

export default {
  EZZ_AUDIO_STICKER_MAX_SECONDS,
  ezzPatchAudioStickerProto,
  ezzEnsureAudioStickerProto,
  ezzCreateStickerExif,
  ezzInsertExifWebp,
  ezzAddStickerExif,
  ezzIsAnimatedWebp,
  ezzVideoToStickerWebp,
  ezzImageToStickerWebp,
  ezzGenerateWaveform,
  ezzAudioToOggOpus,
  ezzPrepareStickerAudioMessage,
  ezzRelayAudioSticker,
  ezzSendAudioSticker,
  ezzSendAudioStickerFromVideo,
};
