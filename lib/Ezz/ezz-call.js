/**
 * Ezz Call helpers — audio en llamada (tipo “música en call”).
 *
 * VoipClient ya alimenta el uplink con AudioFeeder + ffmpeg.
 * audioSource puede ser:
 *  - "silence" (default)
 *  - ruta a archivo (mp3/ogg/wav…) → ffmpeg lo decodifica a PCM
 *  - "lavfi:..." filtro ffmpeg
 *
 * Requiere ffmpeg en PATH.
 */

/**
 * @param {import('../VoIP/index.js').VoipClient} voip
 * @param {string} jid
 * @param {{ audioSource?: string, durationMs?: number }} [opts]
 */
export async function ezzStartCallWithAudio(voip, jid, opts = {}) {
  if (!voip?.startCall) {
    throw new Error('Ezz Call: VoipClient no disponible o sin startCall');
  }
  const audioSource = opts.audioSource || opts.file || 'silence';
  return voip.startCall(jid, {
    durationMs: opts.durationMs,
    audioSource,
  });
}

/**
 * Cambia la fuente de audio de la llamada activa reiniciando el feeder
 * (si el VoipClient expone API interna limitada, documentamos el patrón).
 */
export function ezzCallAudioSourceHint() {
  return {
    silence: 'silence',
    fileExample: './music.mp3',
    lavfiTone: 'lavfi:sine=frequency=440:duration=60',
    note: 'Pasa audioSource al iniciar la llamada. ffmpeg debe estar instalado.',
  };
}

export default { ezzStartCallWithAudio, ezzCallAudioSourceHint };
