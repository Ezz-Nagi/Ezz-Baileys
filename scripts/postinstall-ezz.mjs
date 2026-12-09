/**
 * Ezz Baileys postinstall — solo comprueba ffmpeg del SISTEMA (no descarga binarios).
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);

async function main() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push('ffmpeg');
  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ['-version'], { timeout: 8000 });
      console.log('[ezz-baileys] ffmpeg del sistema OK →', bin);
      return;
    } catch {}
  }
  console.log('[ezz-baileys] ffmpeg del sistema no encontrado.');
  console.log('[ezz-baileys] Instálalo en el SO (apt/brew/pkg) o define FFMPEG_PATH.');
  console.log('[ezz-baileys] Sin ffmpeg: audio-stickers y algunas conversiones no funcionarán.');
}
main().catch(() => {});
