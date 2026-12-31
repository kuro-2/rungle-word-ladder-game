import pino from 'pino';
import { config } from './config';

/** Player ids are fine to log. Tokens and names are not. */
export const log = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'token', 'name'],
  ...(config.production ? {} : { transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname' } } }),
});
