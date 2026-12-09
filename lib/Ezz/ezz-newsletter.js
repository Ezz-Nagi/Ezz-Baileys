/**
 * Ezz Newsletter helpers — wrappers del socket (no reimplementan protocolo).
 * Uso: const api = ezzNewsletter(sock)
 */

function asNewsletterJid(id) {
  if (!id) return id;
  const s = String(id).trim();
  if (s.endsWith('@newsletter')) return s;
  if (/^\d+$/.test(s)) return `${s}@newsletter`;
  return s;
}

export function ezzNewsletter(sock) {
  return {
    jid: asNewsletterJid,
    follow: (jid) => sock.newsletterAction?.(asNewsletterJid(jid), 'follow'),
    unfollow: (jid) => sock.newsletterAction?.(asNewsletterJid(jid), 'unfollow'),
    mute: (jid) => sock.newsletterAction?.(asNewsletterJid(jid), 'mute'),
    unmute: (jid) => sock.newsletterAction?.(asNewsletterJid(jid), 'unmute'),
    action: (jid, type) => sock.newsletterAction?.(asNewsletterJid(jid), type),
    subscribed: () => sock.newsletterFetchAllSubscribed?.() ?? sock.newsletterFetchAllSubscribe?.(),
    metadata: (jid, params) => sock.newsletterMetadata?.(asNewsletterJid(jid), params),
    create: (name, description) => sock.newsletterCreate?.(name, description),
    update: (jid, updates) => sock.newsletterUpdate?.(asNewsletterJid(jid), updates),
  };
}

export { asNewsletterJid as ezzAsNewsletterJid };

export default { ezzNewsletter, ezzNormalizeChannelInsights, ezzGetChannelPostInsights };

/**
 * Normaliza insights de un post de canal (views, reactions, forwards, stars).
 * Acepta el objeto crudo que devuelva el sock si existe getNewsletter* / metadata.
 */
export function ezzNormalizeChannelInsights(raw = {}) {
  const r = raw?.insights || raw?.updateInsights || raw || {};
  return {
    views: Number(r.views ?? r.viewCount ?? 0),
    reactions: Number(r.reactions ?? r.reactionCount ?? 0),
    forwards: Number(r.forwards ?? r.forwardCount ?? 0),
    stars: Number(r.stars ?? r.starCount ?? 0),
    raw: r,
  };
}

/** Intenta obtener insights de un mensaje de canal vía sock. */
export async function ezzGetChannelPostInsights(sock, jid, serverId) {
  if (typeof sock?.newsletterGetInsights === 'function') {
    return ezzNormalizeChannelInsights(await sock.newsletterGetInsights(jid, serverId));
  }
  if (typeof sock?.getNewsletterMessageInsights === 'function') {
    return ezzNormalizeChannelInsights(await sock.getNewsletterMessageInsights(jid, serverId));
  }
  return ezzNormalizeChannelInsights({});
}
