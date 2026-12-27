/**
 * Central API configuration for the SALASAR Studio React + Vite frontend.
 * Reads `VITE_API_URL` from `frontend/.env` (with backward-compatible fallback
 * to `VITE_API_BASE_URL`, same-origin `/api` in production builds on Vercel,
 * and `http://localhost:5000/api` during local Vite development).
 */
const defaultApiUrl = import.meta.env?.PROD ? '/api' : 'http://localhost:5000/api';
const rawApiUrl =
  import.meta.env?.VITE_API_URL ||
  import.meta.env?.VITE_API_BASE_URL ||
  defaultApiUrl;

export const API_BASE_URL = String(rawApiUrl).trim().replace(/\/+$/, '');
export const API_ORIGIN = API_BASE_URL.replace(/\/api$/, '');
