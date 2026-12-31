/** Without a setting, local work finds the server on the same machine, also from a phone on the same Wi-Fi. */
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || `${location.protocol}//${location.hostname}:3000`).replace(/\/$/, '');
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
