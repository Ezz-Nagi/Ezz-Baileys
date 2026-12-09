/**
 * Ejemplo: versión desde WhatsApp Web + pairing code + audio en llamada.
 * node Example/pairing-and-calls.js
 */
import makeWASocket, {
  useMultiFileAuthState,
  ezzFetchWaWebVersion,
  ezzRecommendedBrowser,
  Browsers,
} from '../lib/index.js';
// VoipClient se exporta desde el paquete principal en builds completos

const PHONE = process.env.WA_PHONE || ''; // ej. 521XXXXXXXXXX

const { state, saveCreds } = await useMultiFileAuthState('./session-example');

// 1) Versión REAL de WhatsApp Web (no la de otro Baileys en GitHub)
const { version, source } = await ezzFetchWaWebVersion();
console.log('WA Web version', version, 'from', source);

const sock = makeWASocket({
  version, // crítico: client_revision de sw.js
  auth: state,
  browser: ezzRecommendedBrowser(state),
  // browser: state.creds.registered ? Browsers.android('13') : Browsers.ubuntu('Chrome'),
});

sock.ev.on('creds.update', saveCreds);

sock.ev.on('connection.update', async (u) => {
  const { connection, qr } = u;
  if (qr) console.log('QR disponible (o usa pairing abajo)');
  // 2) Pairing code (si hay número y aún no hay sesión)
  if (PHONE && !state.creds.registered && sock.requestPairingCode) {
    try {
      const code = await sock.requestPairingCode(PHONE);
      console.log('Pairing code:', code);
    } catch (e) {
      console.warn('pairing', e?.message || e);
    }
  }
  if (connection === 'open') {
    console.log('conectado');
    // 3) Audio en llamada (requiere VoipClient + ffmpeg):
    // const voip = new VoipClient(sock)
    // await voip.startCall('521...@s.whatsapp.net', { audioSource: './track.mp3' })
  }
});
