// Tiny local preview server for the wedding site. No dependencies: `npm run dev` (or `node dev-server.js`).
// Serves the site folder (exactly what goes live on GitHub Pages) on http://localhost:5173.
// The old editorial mockup is at /mockup/wedding-mockup.html (not published).
const http = require('http'), fs = require('fs'), path = require('path');

const SITE = path.join(__dirname, 'site'), MOCKUP = path.join(__dirname, 'mockup');
const PORT = Number(process.env.PORT) || 5173;
const TYPES = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.json':'application/json',
  '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon' };

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const root = p.startsWith('/mockup/') ? MOCKUP : SITE;
  const file = path.join(root, p.replace(/^\/mockup\//, '/'));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }   // stay inside the folder
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type':'text/plain' }); return res.end('Not found: ' + p); }
    // no-store: a plain reload always shows your latest edits
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control':'no-store' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Wedding site running at http://localhost:${PORT}  (Ctrl+C to stop)`);
  console.log(`  old editorial mockup: http://localhost:${PORT}/mockup/wedding-mockup.html`);
}).on('error', e => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use: the site is probably already running at http://localhost:${PORT}` : e.message);
  process.exit(1);
});
