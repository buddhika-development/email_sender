/** Where the Flask server is, set in mobile/.env.local. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
