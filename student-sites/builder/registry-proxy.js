// Read-only npm registry relay. The builder network has no internet route; only this relay does.
// It accepts GET/HEAD for package metadata and tarballs and forwards them to the public registry.
import http from 'node:http';
import https from 'node:https';

const UPSTREAM = new URL(process.env.REGISTRY_UPSTREAM || 'https://registry.npmjs.org');
const PORT = Number(process.env.REGISTRY_PORT || 4873);
const PUBLIC = (process.env.REGISTRY_PUBLIC_URL || `http://registry:${PORT}`).replace(/\/$/, '');
const MAX = 200 * 1024 * 1024;

http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method) || !/^\/[@A-Za-z0-9._~%\-\/]*$/.test(request.url.split('?')[0]) || request.url.startsWith('/-/')) {
    response.writeHead(403).end(); return;
  }
  const target = new URL(request.url, UPSTREAM);
  if (target.origin !== UPSTREAM.origin) { response.writeHead(403).end(); return; }
  const upstream = https.request(target, { method: request.method, headers: { accept: request.headers.accept || '*/*', 'accept-encoding': 'identity', 'user-agent': 'student-builder-relay' }, timeout: 60_000 }, reply => {
    const type = String(reply.headers['content-type'] || '');
    if (/json/.test(type) && reply.statusCode === 200) {
      const chunks = []; let size = 0;
      reply.on('data', c => { size += c.length; if (size > MAX) reply.destroy(); else chunks.push(c); });
      reply.on('end', () => {
        const body = Buffer.from(Buffer.concat(chunks).toString('utf8').replaceAll(UPSTREAM.origin, PUBLIC));
        response.writeHead(200, { 'content-type': type, 'content-length': body.length });
        response.end(request.method === 'HEAD' ? undefined : body);
      });
      reply.on('error', () => response.destroy());
    } else {
      const headers = { 'content-type': type || 'application/octet-stream' };
      if (reply.headers['content-length']) headers['content-length'] = reply.headers['content-length'];
      response.writeHead(reply.statusCode, headers);
      reply.pipe(response);
    }
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end(); });
  upstream.end();
}).listen(PORT, '0.0.0.0', () => console.log(`registry relay on ${PORT}`));
