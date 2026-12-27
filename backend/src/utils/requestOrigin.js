/**
 * Origin the browser used to reach this deployment. Behind the Vercel proxy the public
 * hostname arrives in `x-forwarded-host`; browsers cannot set that header cross-site
 * without a CORS preflight, which the allowlist rejects.
 */
export function getRequestOrigin(req) {
  const forwarded = req.headers?.['x-forwarded-host'];
  const host = (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || req.headers?.host;
  return host ? `${req.protocol}://${host}`.toLowerCase() : null;
}
