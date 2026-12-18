import { open, type CountryResponse, type Reader } from 'maxmind';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';

let readerPromise: Promise<Reader<CountryResponse> | null> | undefined;

function getReader(): Promise<Reader<CountryResponse> | null> {
  if (!env.GEOIP_DB_PATH) return Promise.resolve(null);
  readerPromise ??= open<CountryResponse>(env.GEOIP_DB_PATH).catch((err: unknown) => {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, 'GeoIP database unreadable; country disabled');
    return null;
  });
  return readerPromise;
}

/** ISO-3166 alpha-2 or null. Reader is loaded lazily once; the IP is never logged. */
export async function lookupCountry(ip: string): Promise<string | null> {
  try {
    const reader = await getReader();
    const code = reader?.get(ip)?.country?.iso_code;
    return code && /^[A-Z]{2}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}
