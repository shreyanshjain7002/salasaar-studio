import zlib from 'node:zlib';

const MIN_COMPRESS_BYTES = 1024;
const COMPRESSIBLE_RE = /^(application\/json|text\/|application\/javascript|image\/svg\+xml)/i;

/**
 * Lightweight zero-dependency gzip response compression middleware for JSON/text API
 * responses >= 1 KB. Never buffers or compresses binary media streams (`/content`).
 */
export function gzipResponseCompression() {
  return (req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/i.test(acceptEncoding)) {
      return next();
    }

    const originalSend = res.send.bind(res);

    res.send = (body) => {
      // Skip if headers already sent, already encoded, HEAD/204/304, or non-compressible
      if (
        res.headersSent ||
        req.method === 'HEAD' ||
        res.statusCode === 204 ||
        res.statusCode === 304 ||
        res.getHeader('Content-Encoding')
      ) {
        return originalSend(body);
      }

      const contentType = String(res.getHeader('Content-Type') || '');
      if (contentType && !COMPRESSIBLE_RE.test(contentType)) {
        return originalSend(body);
      }

      let buf;
      if (Buffer.isBuffer(body)) {
        buf = body;
      } else if (typeof body === 'string') {
        buf = Buffer.from(body, 'utf8');
      } else {
        return originalSend(body);
      }

      if (buf.length < MIN_COMPRESS_BYTES) {
        return originalSend(body);
      }

      const compressed = zlib.gzipSync(buf, { level: 6 });
      if (compressed.length >= buf.length) {
        return originalSend(body);
      }

      res.vary('Accept-Encoding');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(compressed.length));
      return originalSend(compressed);
    };

    return next();
  };
}
