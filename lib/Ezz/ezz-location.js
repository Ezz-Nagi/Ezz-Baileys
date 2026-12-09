/**
 * Ezz Location — solicitud y envío de ubicación.
 */

/** Mensaje de solicitud de ubicación (interactive request). */
export function ezzLocationRequest(text = 'Comparte tu ubicación') {
  return {
    requestPaymentMessage: undefined,
    liveLocationMessage: undefined,
    // Payload compatible con muchos clientes: texto + flag de request
    extendedTextMessage: {
      text: String(text),
      contextInfo: {
        isForwarded: false,
      },
    },
    // Alternativa usada en builders de bots
    locationRequestMessage: {
      body: { text: String(text) },
    },
  };
}

/** Envío de ubicación fija. */
export function ezzLocation(lat, lng, options = {}) {
  return {
    location: {
      degreesLatitude: Number(lat),
      degreesLongitude: Number(lng),
      name: options.name,
      address: options.address,
      url: options.url,
      isLive: false,
      ...(options.comment ? { comment: options.comment } : {}),
    },
  };
}

/** Live location (segundos de duración). */
export function ezzLiveLocation(lat, lng, options = {}) {
  return {
    location: {
      degreesLatitude: Number(lat),
      degreesLongitude: Number(lng),
      name: options.name,
      address: options.address,
      isLive: true,
      accuracyInMeters: options.accuracyInMeters ?? 0,
      speedInMps: options.speedInMps ?? 0,
      degreesClockwiseFromMagneticNorth: options.heading ?? 0,
      caption: options.caption,
    },
  };
}

/** Helper de alto nivel sobre sock.sendMessage */
export async function ezzSendLocation(sock, jid, lat, lng, options = {}) {
  return sock.sendMessage(jid, ezzLocation(lat, lng, options));
}

export async function ezzSendLocationRequest(sock, jid, text) {
  // Preferir API nativa si existe
  if (typeof sock.requestLocation === 'function') {
    return sock.requestLocation(jid, text);
  }
  return sock.sendMessage(jid, {
    text: text || '📍 Comparte tu ubicación',
  });
}

export default {
  ezzLocationRequest,
  ezzLocation,
  ezzLiveLocation,
  ezzSendLocation,
  ezzSendLocationRequest,
};
