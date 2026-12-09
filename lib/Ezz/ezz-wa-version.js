/**
 * Versión del cliente = la de WhatsApp Web real (web.whatsapp.com/sw.js),
 * NO la que publica otro repo de Baileys en GitHub.
 */

import {
  fetchLatestWaWebVersion,
  fetchLatestBaileysVersion,
} from '../Utils/generics.js';

/**
 * Obtiene [2, 3000, client_revision] desde https://web.whatsapp.com/sw.js
 * Fallback: versión embebida / Baileys GitHub solo si falla la red.
 */
export async function ezzFetchWaWebVersion(options = {}) {
  const fromWeb = await fetchLatestWaWebVersion(options);
  if (fromWeb?.version && !fromWeb.error) {
    return {
      version: fromWeb.version,
      source: 'web.whatsapp.com/sw.js',
      isLatest: true,
      error: undefined,
    };
  }
  // último recurso: no prioritario
  const fromRepo = await fetchLatestBaileysVersion(options).catch(() => null);
  if (fromRepo?.version) {
    return {
      version: fromRepo.version,
      source: 'baileys-github-fallback',
      isLatest: false,
      error: fromWeb?.error,
    };
  }
  return {
    version: fromWeb?.version,
    source: 'bundled',
    isLatest: false,
    error: fromWeb?.error || new Error('no version'),
  };
}

export { fetchLatestWaWebVersion, fetchLatestBaileysVersion };

export default { ezzFetchWaWebVersion, fetchLatestWaWebVersion, fetchLatestBaileysVersion };
