import { platform, release } from 'os';
import { proto } from '../../WAProto/index.js';

const PLATFORM_MAP = {
  aix: 'AIX',
  darwin: 'Mac OS',
  win32: 'Windows',
  android: 'Android',
  freebsd: 'FreeBSD',
  openbsd: 'OpenBSD',
  sunos: 'Solaris',
  linux: undefined,
  haiku: undefined,
  cygwin: undefined,
  netbsd: undefined,
};

/**
 * Identidades de cliente para el handshake MD.
 *
 * View-once / media completa: WhatsApp NO envía el cuerpo real a clientes web.
 * Tras registrar la sesión usa Android (o SMB Android en cuentas business).
 * En el QR inicial suele ir mejor Ubuntu/Chrome.
 */
export const Browsers = {
  ubuntu: (browser) => ['Ubuntu', browser, '22.04.4'],
  macOS: (browser) => ['Mac OS', browser, '14.4.1'],
  baileys: (browser) => ['Baileys', browser, '6.5.0'],
  windows: (browser) => ['Windows', browser, '10.0.22631'],
  /** Cliente Android genérico — necesario para recibir media view-once */
  android: (version = '13') => ['Android', 'Chrome', String(version)],
  /** Cuentas WhatsApp Business */
  smbAndroid: (version = '13') => ['SMB Android', 'Chrome', String(version)],
  /** Alias estilo docs comunitarias */
  SMB_ANDROID: (version = '13') => ['SMB Android', 'Chrome', String(version)],
  /** Según OS del host */
  appropriate: (browser) => [PLATFORM_MAP[platform()] || 'Ubuntu', browser, release()],
};

/**
 * Elige browser según estado de registro.
 * - pairing / sin creds: Ubuntu (QR estable)
 * - ya registrado: Android (media view-once y stubs correctos)
 */
export function ezzRecommendedBrowser(authState, options = {}) {
  const registered = Boolean(authState?.creds?.registered || authState?.creds?.me?.id);
  const isBiz = Boolean(options.business || authState?.creds?.accountType === 'business');
  if (!registered) {
    return Browsers.ubuntu(options.pairingBrowser || 'Chrome');
  }
  if (isBiz) {
    return Browsers.smbAndroid(options.androidVersion || '13');
  }
  return Browsers.android(options.androidVersion || '13');
}

export const getPlatformId = (browser) => {
  const platformType = proto.DeviceProps.PlatformType[browser.toUpperCase()];
  return platformType ? platformType.toString() : '1';
};
