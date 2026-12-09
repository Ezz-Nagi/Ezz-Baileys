/**
 * Ezz Usernames — helpers para identificadores sin número.
 * WhatsApp usernames usan keys de 6 caracteres (numérico / alfanumérico).
 */

/** @param {string} username */
export function ezzNormalizeUsername(username = '') {
  return String(username || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

/** Formato básico de username key (6 chars, sin I/O/U). */
export function ezzIsValidUsernameKey(key = '') {
  const k = String(key || '').trim();
  if (k.length !== 6) return false;
  return /^[0-9a-hj-np-zA-HJ-NP-Z]{6}$/.test(k);
}

/**
 * Construye JID de usuario si el socket expone resolución por username.
 * Fallback: devuelve el string normalizado para que el bot lo use con APIs del sock.
 */
export async function ezzResolveUsername(sock, username) {
  const u = ezzNormalizeUsername(username);
  if (!u) throw new Error('username vacío');
  if (typeof sock?.onWhatsApp === 'function') {
    try {
      // Algunos forks aceptan @username en onWhatsApp / consultas LID
      const r = await sock.onWhatsApp(u.includes('@') ? u : `${u}@s.whatsapp.net`);
      if (Array.isArray(r) && r[0]?.jid) return r[0];
    } catch {}
  }
  if (typeof sock?.queryUsername === 'function') {
    return sock.queryUsername(u);
  }
  return { username: u, jid: null, note: 'resolver no disponible en este socket' };
}

export function ezzUsernameMention(username) {
  return `@${ezzNormalizeUsername(username)}`;
}

export default {
  ezzNormalizeUsername,
  ezzIsValidUsernameKey,
  ezzResolveUsername,
  ezzUsernameMention,
};
