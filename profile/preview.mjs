import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; transition: background .2s, color .2s; }
    body.light { background: #ffffff; color: #1f2328; }
    body.dark { background: #0d1117; color: #e6edf3; }
    .toolbar {
      position: sticky; top: 0; z-index: 10;
      display: flex; align-items: center; justify-content: center; gap: 12px;
      padding: 12px 16px; border-bottom: 1px solid rgba(128,128,128,.25);
      backdrop-filter: blur(8px);
      background: inherit;
    }
    button {
      padding: 6px 14px; border-radius: 6px; border: 1px solid rgba(128,128,128,.35);
      background: transparent; color: inherit; cursor: pointer; font-weight: 600;
    }
    button.active { background: #e1141a; color: #fff; border-color: #e1141a; }
    .wrap { max-width: 896px; margin: 28px auto 64px; padding: 24px; border-radius: 12px; border: 1px solid rgba(128,128,128,.22); }
    .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 1.5%; margin-bottom: 14px; }
    .row img { display: block; height: auto; }
    .w100 { width: 100%; }
    .w49 { width: 49%; }
    .w23 { width: 23.5%; }
    a { display: contents; }
  </style>
</head>
<body class="light">
  <div class="toolbar">
    <span>GitHub README Width (896px)</span>
    <button id="btnLight" class="active">Light</button>
    <button id="btnDark">Dark</button>
  </div>
  <main class="wrap" id="cards"></main>
  <script>
    let theme = 'light';
    const cards = document.getElementById('cards');
    const src = (name) => '/profile/cards/' + name + '-' + theme + '.svg';
    function render() {
      document.body.className = theme;
      document.getElementById('btnLight').className = theme === 'light' ? 'active' : '';
      document.getElementById('btnDark').className = theme === 'dark' ? 'active' : '';
      cards.innerHTML = [
        '<div class="row"><img class="w100" src="' + src('header') + '" alt="header" /></div>',
        '<div class="row"><img class="w100" src="' + src('about') + '" alt="about" /></div>',
        '<div class="row"><img class="w100" src="' + src('stack') + '" alt="stack" /></div>',
        '<div class="row"><img class="w49" src="' + src('stats') + '" alt="stats" /><img class="w49" src="' + src('languages') + '" alt="languages" /></div>',
        '<div class="row"><img class="w100" src="' + src('streak') + '" alt="streak" /></div>',
        '<div class="row"><img class="w100" src="' + src('projects-heading') + '" alt="projects" /></div>',
        '<div class="row"><img class="w49" src="' + src('project-1') + '" alt="project 1" /><img class="w49" src="' + src('project-2') + '" alt="project 2" /></div>',
        '<div class="row"><img class="w49" src="' + src('project-3') + '" alt="project 3" /><img class="w49" src="' + src('project-4') + '" alt="project 4" /></div>',
        '<div class="row">' + [1,2,3,4].map((i) => '<img class="w23" src="' + src('link-' + i) + '" alt="link ' + i + '" />').join('') + '</div>',
        '<div class="row"><img class="w100" src="' + src('footer') + '" alt="footer" /></div>',
      ].join('');
    }
    document.getElementById('btnLight').onclick = () => { theme = 'light'; render(); };
    document.getElementById('btnDark').onclick = () => { theme = 'dark'; render(); };
    render();
  </script>
</body>
</html>
`;

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
    const safeName = path.basename(urlPath);
    const filePath = path.join(ROOT, 'profile', 'cards', safeName);
    try {
      const data = await fs.readFile(filePath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
