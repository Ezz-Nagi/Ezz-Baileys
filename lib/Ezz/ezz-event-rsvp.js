/**
 * Ezz Event RSVP — parseo y envío de respuestas a eventos.
 */

export function ezzIsEventResponse(msg) {
  return Boolean(
    msg?.message?.eventResponseMessage ||
      msg?.message?.protocolMessage?.eventResponseMessage,
  );
}

export function ezzParseEventResponse(msg) {
  const er =
    msg?.message?.eventResponseMessage ||
    msg?.message?.protocolMessage?.eventResponseMessage ||
    null;
  if (!er) return null;
  const response = er.response ?? er.eventResponseType ?? null;
  // Normalizar nombres comunes
  let status = response;
  if (typeof response === 'number') {
    // 0 unknown, 1 going, 2 not going, 3 maybe (aprox. protocolo)
    status = ['unknown', 'going', 'not_going', 'maybe'][response] || response;
  }
  return {
    response,
    status,
    extraGuestCount: er.extraGuestCount ?? 0,
    key: msg.key,
    timestamp: msg.messageTimestamp,
    raw: er,
  };
}

/** Payload de respuesta RSVP para relay/sendMessage si el sock lo soporta. */
export function ezzEventResponsePayload(response, extraGuestCount = 0) {
  const map = {
    going: 1,
    yes: 1,
    not_going: 2,
    no: 2,
    maybe: 3,
  };
  const code = typeof response === 'number' ? response : map[String(response).toLowerCase()] ?? 1;
  return {
    eventResponseMessage: {
      response: code,
      extraGuestCount: Number(extraGuestCount) || 0,
    },
  };
}

export default {
  ezzIsEventResponse,
  ezzParseEventResponse,
  ezzEventResponsePayload,
};
