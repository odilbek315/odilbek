import pino from 'pino';
import { env } from '../config/env';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', 'req.headers["user-agent"]', 'req.headers["x-forwarded-for"]', 'req.remoteAddress', 'req.remotePort'],
    censor: '[Redacted]',
  },
});
