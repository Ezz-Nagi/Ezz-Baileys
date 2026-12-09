/**
 * Ezz Group toolkit — wrappers + descripción enriquecida + límites.
 */

/** Límite documentado de miembros en grupos recientes (~1500). */
export const EZZ_GROUP_MEMBER_LIMIT = 1500;

/**
 * Formatea descripción con markdown simple de WhatsApp.
 * Soporta **bold**, *italic*, listas con - o 1., y links [texto](url).
 */
export function ezzFormatGroupDescription(text = '') {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
}

/**
 * Builder de descripción rica (el cliente renderiza bold/listas/links).
 * @param {{ title?: string, rules?: string[], links?: {label: string, url: string}[], footer?: string }} parts
 */
export function ezzRichGroupDescription(parts = {}) {
  const lines = [];
  if (parts.title) lines.push(`*${parts.title}*`, '');
  if (parts.rules?.length) {
    lines.push('*Reglas*');
    parts.rules.forEach((r, i) => lines.push(`${i + 1}. ${r}`));
    lines.push('');
  }
  if (parts.links?.length) {
    lines.push('*Enlaces*');
    for (const l of parts.links) {
      lines.push(`• ${l.label}: ${l.url}`);
    }
    lines.push('');
  }
  if (parts.footer) lines.push(parts.footer);
  return ezzFormatGroupDescription(lines.join('\n'));
}

export function ezzGroup(sock) {
  return {
    metadata: (jid) => sock.groupMetadata?.(jid),
    inviteCode: (jid) => sock.groupInviteCode?.(jid),
    acceptInvite: (code) => sock.groupAcceptInvite?.(code),
    acceptInviteV4: (key, inviteMessage) => sock.groupAcceptInviteV4?.(key, inviteMessage),
    participantsUpdate: (jid, participants, action) =>
      sock.groupParticipantsUpdate?.(jid, participants, action),
    updateSubject: (jid, subject) => sock.groupUpdateSubject?.(jid, subject),
    updateDescription: (jid, description) =>
      sock.groupUpdateDescription?.(jid, ezzFormatGroupDescription(description)),
    updateRichDescription: (jid, parts) =>
      sock.groupUpdateDescription?.(jid, ezzRichGroupDescription(parts)),
    leave: (jid) => sock.groupLeave?.(jid),
    create: (subject, participants) => sock.groupCreate?.(subject, participants),
    settingUpdate: (jid, setting) => sock.groupSettingUpdate?.(jid, setting),
    inviteInfo: (code) => sock.groupGetInviteInfo?.(code),
    revokeInvite: (jid) => sock.groupRevokeInvite?.(jid),
    memberLimit: EZZ_GROUP_MEMBER_LIMIT,
  };
}

export function ezzGroupParticipantIds(metadata) {
  return (metadata?.participants || []).map((p) => p.id || p.jid).filter(Boolean);
}

export function ezzGroupIsNearLimit(metadata, limit = EZZ_GROUP_MEMBER_LIMIT) {
  const n = metadata?.participants?.length ?? 0;
  return n >= limit - 50;
}

export default {
  EZZ_GROUP_MEMBER_LIMIT,
  ezzFormatGroupDescription,
  ezzRichGroupDescription,
  ezzGroup,
  ezzGroupParticipantIds,
  ezzGroupIsNearLimit,
};
