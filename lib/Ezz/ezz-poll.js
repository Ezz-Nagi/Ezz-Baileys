/**
 * Ezz Poll / Event builders — plazo, votos ocultos, RSVP.
 */

/**
 * @param {string} name
 * @param {string[]} values
 * @param {{
 *   selectableCount?: number,
 *   toAnnouncementGroup?: boolean,
 *   endDate?: Date|number,
 *   hideVoter?: boolean,
 *   canAddOption?: boolean,
 * }} [options]
 */
export function ezzPoll(name, values, options = {}) {
  if (!name || !Array.isArray(values) || values.length < 2) {
    throw new Error('ezzPoll requiere name y al menos 2 opciones');
  }
  const end =
    options.endDate instanceof Date
      ? options.endDate.getTime()
      : typeof options.endDate === 'number'
        ? options.endDate
        : undefined;

  return {
    poll: {
      name: String(name),
      values: values.map(String),
      selectableCount: options.selectableCount ?? 1,
      toAnnouncementGroup: options.toAnnouncementGroup ?? false,
      ...(end != null ? { endDate: end } : {}),
      ...(options.hideVoter != null ? { hideVoter: Boolean(options.hideVoter) } : {}),
      ...(options.canAddOption != null ? { canAddOption: Boolean(options.canAddOption) } : {}),
    },
  };
}

/** Atajo: encuesta con plazo (ms desde ahora o Date). */
export function ezzPollWithDeadline(name, values, deadline, options = {}) {
  const endDate =
    deadline instanceof Date
      ? deadline
      : typeof deadline === 'number'
        ? new Date(Date.now() + deadline)
        : undefined;
  return ezzPoll(name, values, { ...options, endDate, hideVoter: options.hideVoter ?? false });
}

/** Encuesta anónima. */
export function ezzAnonymousPoll(name, values, options = {}) {
  return ezzPoll(name, values, { ...options, hideVoter: true });
}

/**
 * Evento de calendario WhatsApp.
 * @param {{
 *   name: string,
 *   description?: string,
 *   startDate?: Date|number,
 *   endDate?: Date|number,
 *   call?: boolean,
 *   isScheduleCall?: boolean,
 *   extraGuestsAllowed?: boolean,
 *   location?: { name?: string, degreesLatitude?: number, degreesLongitude?: number },
 *   joinLink?: string,
 * }} options
 */
export function ezzEvent(options = {}) {
  const start =
    options.startDate instanceof Date
      ? options.startDate
      : typeof options.startDate === 'number'
        ? new Date(options.startDate)
        : new Date(Date.now() + 3600000);
  const end =
    options.endDate instanceof Date
      ? options.endDate
      : typeof options.endDate === 'number'
        ? new Date(options.endDate)
        : undefined;

  return {
    event: {
      name: options.name || 'Event',
      description: options.description,
      startDate: start,
      endDate: end,
      call: options.call,
      isCancelled: options.isCancelled ?? false,
      isScheduleCall: options.isScheduleCall ?? false,
      extraGuestsAllowed: options.extraGuestsAllowed ?? false,
      location: options.location,
      joinLink: options.joinLink,
    },
  };
}

export default {
  ezzPoll,
  ezzPollWithDeadline,
  ezzAnonymousPoll,
  ezzEvent,
};
