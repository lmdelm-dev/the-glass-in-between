// Simple static file server for the Glass In Between client.
//
// Serves files from the client directory on port 8080. When the browser
// requests src/main.ts (as referenced by index.html), serves the pre-built
// dist/bundle.js instead, so no TypeScript transpilation is needed at runtime.
//
// Usage: node static-server.js
//
const http = require('http');
const fs = require('fs');
const path = require('path');

const CLIENT_DIR = path.resolve(__dirname, '../../../client');
const PORT = 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.ts': 'application/typescript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0].split('#')[0];
  let filePath = path.join(CLIENT_DIR, urlPath === '/' ? '/index.html' : urlPath);

  // When index.html requests src/main.ts, serve the pre-built bundle instead.
  // This avoids needing esbuild's --serve mode (which requires stdin to stay open).
  if (filePath.endsWith(path.join('src', 'main.ts'))) {
    filePath = path.join(CLIENT_DIR, 'dist', 'bundle.js');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found\n');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`[static-server] listening on http://localhost:${PORT}`);
  console.log(`[static-server] serving ${CLIENT_DIR}`);
});

process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});
process.on('SIGINT', () => {
  server.close();
  process.exit(0);
});
