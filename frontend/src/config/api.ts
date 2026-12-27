/**
 * Central API configuration for the SALASAR Studio React + Vite frontend.
 * Reads `VITE_API_URL` from `frontend/.env` (with backward-compatible fallback
 * to `VITE_API_BASE_URL` and the default local Express backend URL).
 */
const rawApiUrl =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000/api';

export const API_BASE_URL = String(rawApiUrl).trim().replace(/\/+$/, '');
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '');
