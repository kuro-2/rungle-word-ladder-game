import { createHash, randomBytes } from 'node:crypto';

/** The phone keeps the token. The database only ever sees its hash. */
export const newToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
