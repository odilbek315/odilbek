import pino, { type DestinationStream, type Logger } from 'pino';
import { env } from '../config/env';

const REDACT = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  // client identity: never logged
  'req.headers["user-agent"]',
  'req.headers["x-forwarded-for"]',
  'req.headers["x-real-ip"]',
  'req.headers["cf-connecting-ip"]',
  'req.headers.forwarded',
  // page URL of the visitor (beacons) or dashboard; query strings may carry personal data
  'req.headers.referer',
  'req.remoteAddress',
  'req.remotePort',
];

export function createLogger(level: string = env.LOG_LEVEL, destination?: DestinationStream): Logger {
  return pino({ level, redact: { paths: REDACT, censor: '[Redacted]' } }, destination);
}

export const logger = createLogger();
