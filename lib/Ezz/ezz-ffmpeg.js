/**
 * Ezz FFmpeg — solo binario del sistema (o FFMPEG_PATH).
 *  */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
let cachedPath = null;

export async function ezzResolveFfmpegPath() {
  if (cachedPath) return cachedPath;
  if (process.env.FFMPEG_PATH) {
    cachedPath = process.env.FFMPEG_PATH;
    return cachedPath;
  }
  cachedPath = 'ffmpeg';
  return cachedPath;
}

export async function ezzFfmpegAvailable() {
  try {
    const bin = await ezzResolveFfmpegPath();
    await execFileAsync(bin, ['-version'], { timeout: 8000 });
    return { ok: true, path: bin, source: process.env.FFMPEG_PATH ? 'FFMPEG_PATH' : 'system' };
  } catch (e) {
    return { ok: false, path: null, error: String(e?.message || e) };
  }
}

export async function ezzExecFfmpeg(args, options = {}) {
  const bin = await ezzResolveFfmpegPath();
  return execFileAsync(bin, args, { timeout: options.timeout || 120000, ...options });
}

export default { ezzResolveFfmpegPath, ezzFfmpegAvailable, ezzExecFfmpeg };
