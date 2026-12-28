// HTTPS reverse proxy for LAN/phone testing in development.
// Terminates TLS on :5443 and forwards HTTP + WebSocket traffic to the normal
// HTTP Vite dev server on :5000, so getUserMedia works on iOS/Android devices
// without changing the desktop workflow on http://localhost:5000.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const certDir = process.env.DEV_CERT_DIR || path.join(root, '.cert');
const keyPath = process.env.DEV_HTTPS_KEY || path.join(certDir, 'dev-key.pem');
const certPath = process.env.DEV_HTTPS_CERT || path.join(certDir, 'dev-cert.pem');
const targetHost = process.env.DEV_HTTPS_TARGET_HOST || '127.0.0.1';
const targetPort = Number(process.env.DEV_HTTPS_TARGET_PORT || 5000);
const port = Number(process.env.DEV_HTTPS_PORT || 5443);
const host = process.env.DEV_HTTPS_HOST || '0.0.0.0';

if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
  console.error('Missing TLS certificate. Run scripts/gen-dev-cert.sh first.');
  process.exit(1);
}

const key = fs.readFileSync(keyPath);
const cert = fs.readFileSync(certPath);

function forward(req, res) {
  const headers = { ...req.headers, 'x-forwarded-proto': 'https' };
  const upstream = http.request(
    {
      host: targetHost,
      port: targetPort,
      method: req.method,
      path: req.url,
      headers,
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  upstream.on('error', (err) => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end(`Dev HTTPS proxy error: ${err.message}`);
  });
  req.pipe(upstream);
}

const server = https.createServer({ key, cert }, forward);

server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(targetPort, targetHost, () => {
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head?.length) upstream.write(head);
    socket.pipe(upstream);
    upstream.pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(port, host, () => {
  console.log(`HTTPS dev proxy listening on https://${host}:${port} -> http://${targetHost}:${targetPort}`);
});
