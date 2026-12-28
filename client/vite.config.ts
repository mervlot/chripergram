import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { X509Certificate } from 'crypto';
import fs from 'fs';
import path from 'path';

const certDir = path.resolve(__dirname, '../.cert');
const devCaPath = process.env.DEV_HTTPS_CA || path.join(certDir, 'dev-ca.pem');

function buildAppleProfile(der: Buffer): string {
  const hex = new X509Certificate(der).fingerprint256.replace(/:/g, '').toLowerCase();
  const id = (offset: number) =>
    `${hex.slice(offset, offset + 8)}-${hex.slice(offset + 8, offset + 12)}-4${hex.slice(offset + 13, offset + 16)}-8${hex.slice(offset + 17, offset + 20)}-${hex.slice(offset + 20, offset + 32)}`;
  const base64 = der.toString('base64');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadCertificateFileName</key><string>chirpergram-dev-ca.crt</string>
      <key>PayloadContent</key><data>${base64}</data>
      <key>PayloadDescription</key><string>Trust the local Chirpergram development server certificate.</string>
      <key>PayloadDisplayName</key><string>Chirpergram Dev CA</string>
      <key>PayloadIdentifier</key><string>dev.chirpergram.ca.${id(0)}</string>
      <key>PayloadType</key><string>com.apple.security.root</string>
      <key>PayloadUUID</key><string>${id(0)}</string>
      <key>PayloadVersion</key><integer>1</integer>
    </dict>
  </array>
  <key>PayloadDescription</key><string>Trust the local Chirpergram development server certificate.</string>
  <key>PayloadDisplayName</key><string>Chirpergram Dev CA</string>
  <key>PayloadIdentifier</key><string>dev.chirpergram.profile.${id(16)}</string>
  <key>PayloadOrganization</key><string>Chirpergram Dev</string>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${id(16)}</string>
  <key>PayloadVersion</key><integer>1</integer>
  <key>PayloadRemovalDisallowed</key><false/>
</dict>
</plist>
`;
}

export default defineConfig({
  plugins: [
    react(),
    {
      // Serves the local dev CA so a phone can download and trust it before
      // opening the HTTPS dev proxy (needed for camera/microphone access).
      name: 'dev-ca-download',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const pathname = (req.url || '').split('?')[0];
          if (pathname !== '/__dev/ca.crt' && pathname !== '/__dev/ca.mobileconfig') {
            next();
            return;
          }
          if (!fs.existsSync(devCaPath)) {
            res.statusCode = 404;
            res.end('Run scripts/gen-dev-cert.sh first.');
            return;
          }
          const pem = fs.readFileSync(devCaPath);
          if (pathname === '/__dev/ca.mobileconfig') {
            const der = new X509Certificate(pem).raw;
            res.setHeader('Content-Type', 'application/x-apple-aspen-config');
            res.setHeader('Content-Disposition', 'attachment; filename="chirpergram-dev-ca.mobileconfig"');
            res.end(buildAppleProfile(der));
            return;
          }
          res.setHeader('Content-Type', 'application/x-x509-ca-cert');
          res.setHeader('Content-Disposition', 'attachment; filename="chirpergram-dev-ca.crt"');
          res.end(pem);
        });
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          data: ['axios', '@tanstack/react-query', 'zod'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    port: 5000,
    host: true,
    allowedHosts: true,
    proxy: {
      '/uploads': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
