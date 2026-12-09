/**
 * Ezz View Once — store + unwrap + descarga helpers.
 *
 * Contexto (2024–2026):
 * WhatsApp no entrega media view-once real a clientes web.
 * Si el socket usa browser Ubuntu/Chrome tras el registro, solo llega stub
 * (messageStubType / sin message). Hay que:
 *  1) Usar Browsers.android (o smbAndroid) cuando ya hay sesión.
 *  2) Guardar cada messages.upsert con cuerpo mientras el bot está online.
 *  3) Al comando .vv, recuperar del store o del quoted y descargar mediaKey/directPath.
 */

import { downloadContentFromMessage } from '../Utils/messages-media.js';

/** Límite por defecto de mensajes en memoria */
export const EZZ_MESSAGE_STORE_LIMIT = 1500;

/**
 * Crea un store LRU simple (Map orden de inserción).
 * @param {number} [limit]
 */
export function createEzzMessageStore(limit = EZZ_MESSAGE_STORE_LIMIT) {
  /** @type {Map<string, { message: any, jids: Set<string>, ts: number }>} */
  const store = new Map();

  function jidAliases(jids) {
    const set = new Set();
    for (const j of jids || []) {
      if (!j || typeof j !== 'string') continue;
      set.add(j);
      // variantes sin device
      const bare = j.replace(/:\d+@/, '@');
      set.add(bare);
    }
    return set;
  }

  return {
    get size() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    /** Guarda un WAMessage de messages.upsert */
    remember(waMessage) {
      const id = waMessage?.key?.id;
      if (!id || !waMessage.message) return false;
      const jids = jidAliases([
        waMessage.key.remoteJid,
        waMessage.key.remoteJidAlt,
        waMessage.key.participant,
      ]);
      // refresh order
      store.delete(id);
      store.set(id, {
        message: waMessage.message,
        jids,
        ts: Date.now(),
        key: { ...waMessage.key },
      });
      while (store.size > limit) {
        const oldest = store.keys().next().value;
        store.delete(oldest);
      }
      return true;
    },
    /**
     * Obtiene y refresca la entrada (no borra: el bot puede reintentar).
     * @param {{ id?: string, remoteJid?: string, remoteJidAlt?: string, participant?: string }} key
     */
    get(key) {
      const id = key?.id;
      if (!id) return undefined;
      const entry = store.get(id);
      if (!entry) return undefined;
      const requested = jidAliases([key.remoteJid, key.remoteJidAlt, key.participant]);
      if (requested.size && entry.jids.size) {
        let hit = false;
        for (const j of requested) {
          if (entry.jids.has(j)) {
            hit = true;
            break;
          }
        }
        // si no hay solapamiento de jid, igual devolvemos por id (LID/PN mismatch)
        if (!hit && key.remoteJid) {
          // permitir match solo por id — muchos bots solo tienen stanzaId
        }
      }
      // LRU touch
      store.delete(id);
      store.set(id, entry);
      return entry.message;
    },
    getEntry(key) {
      const id = key?.id;
      return id ? store.get(id) : undefined;
    },
    delete(id) {
      return store.delete(id);
    },
  };
}

/** Normaliza capas viewOnce / ephemeral / documentWithCaption */
export function ezzUnwrapViewOnce(message, maxDepth = 6) {
  let cur = message;
  let viewOnce = false;
  for (let i = 0; i < maxDepth && cur; i++) {
    const vo =
      cur.viewOnceMessage ||
      cur.viewOnceMessageV2 ||
      cur.viewOnceMessageV2Extension;
    if (vo?.message) {
      viewOnce = true;
      cur = vo.message;
      continue;
    }
    const wrap = cur.ephemeralMessage || cur.documentWithCaptionMessage;
    if (wrap?.message) {
      cur = wrap.message;
      continue;
    }
    break;
  }
  const type = cur?.imageMessage
    ? 'image'
    : cur?.videoMessage
      ? 'video'
      : cur?.audioMessage
        ? 'audio'
        : null;
  const media = type ? cur[`${type}Message`] : null;
  return {
    content: cur,
    type,
    media,
    viewOnce,
    hasMediaKey: Boolean(media?.mediaKey),
    hasDirectPath: Boolean(media?.directPath),
  };
}

/** Detecta si el mensaje (o stub) parece view-once */
export function ezzIsViewOnceMessage(waMessage) {
  const msg = waMessage?.message || waMessage;
  if (!msg) return false;
  if (
    msg.viewOnceMessage ||
    msg.viewOnceMessageV2 ||
    msg.viewOnceMessageV2Extension
  ) {
    return true;
  }
  const u = ezzUnwrapViewOnce(msg);
  return u.viewOnce;
}

/**
 * Descarga media de un objeto media ya unwrapped (imageMessage etc).
 * @returns {Promise<Buffer|null>}
 */
export async function ezzDownloadViewOnceMedia(media, type, options = {}) {
  if (!media || !type) return null;
  const chunks = [];
  try {
    const stream = await downloadContentFromMessage(
      {
        mediaKey: media.mediaKey,
        directPath: media.directPath,
        url: media.url,
      },
      type,
      options,
    );
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    return buf.length ? buf : null;
  } catch {
    return null;
  }
}

/**
 * Intenta recuperar view-once desde store y/o quotedMessage del contextInfo.
 * @returns {Promise<{ buffer: Buffer, type: string, media: any, source: string }|null>}
 */
export async function ezzResolveViewOnce(options = {}) {
  const {
    store,
    key,
    quotedMessage,
    downloadOptions = {},
  } = options;

  const sources = [];
  if (store && key) {
    const stored = store.get(key);
    if (stored) sources.push(['store', stored]);
  }
  if (quotedMessage) sources.push(['quoted', quotedMessage]);

  for (const [label, src] of sources) {
    const u = ezzUnwrapViewOnce(src);
    if (!u.type || !u.media) continue;
    const buffer = await ezzDownloadViewOnceMedia(u.media, u.type, downloadOptions);
    if (buffer) {
      return {
        buffer,
        type: u.type,
        media: u.media,
        content: u.content,
        viewOnce: u.viewOnce,
        source: label,
      };
    }
  }
  return null;
}

/** Wrappers de envío (marcar saliente como view-once) */
export function ezzViewOnce(content) {
  return { ...content, viewOnce: true };
}
export function ezzViewOnceV2(content) {
  return { ...content, viewOnceV2: true };
}
export function ezzViewOnceV2Extension(content) {
  return { ...content, viewOnceV2Extension: true };
}

/**
 * Enlaza store a un socket: remember en messages.upsert + getMessage opcional.
 */
export function ezzAttachMessageStore(sock, store, options = {}) {
  if (!sock?.ev || !store) return () => {};
  const handler = (upsert) => {
    for (const m of upsert?.messages || []) {
      try {
        store.remember(m);
      } catch {}
    }
  };
  sock.ev.on('messages.upsert', handler);

  if (options.patchGetMessage !== false) {
    const prev = sock.getMessage?.bind(sock);
    sock.getMessage = async (key) => {
      const fromStore = store.get(key);
      if (fromStore) return fromStore;
      if (prev) return prev(key);
      return undefined;
    };
  }

  return () => {
    try {
      sock.ev.off('messages.upsert', handler);
    } catch {}
  };
}



/** Marca un texto saliente como view-once (capa viewOnceMessage). */
export function ezzViewOnceText(text) {
  return {
    viewOnceMessage: {
      message: {
        extendedTextMessage: { text: String(text ?? '') },
      },
    },
  };
}

/** True si el mensaje es view-once de texto (sin media). */
export function ezzIsViewOnceText(msg) {
  const m = msg?.message || msg;
  const layers = [
    m?.viewOnceMessage?.message,
    m?.viewOnceMessageV2?.message,
    m?.viewOnceMessageV2Extension?.message,
  ];
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.conversation || layer.extendedTextMessage) {
      const hasMedia = layer.imageMessage || layer.videoMessage || layer.audioMessage || layer.documentMessage;
      if (!hasMedia) return true;
    }
  }
  return false;
}

export default {
  EZZ_MESSAGE_STORE_LIMIT,
  createEzzMessageStore,
  ezzUnwrapViewOnce,
  ezzIsViewOnceMessage,
  ezzDownloadViewOnceMedia,
  ezzResolveViewOnce,
  ezzViewOnce,
  ezzViewOnceV2,
  ezzViewOnceV2Extension,
  ezzAttachMessageStore,
};
