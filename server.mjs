import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/game.mjs', ['game.mjs', 'text/javascript']],
  ['/puzzle.mjs', ['puzzle.mjs', 'text/javascript']],
  ['/clues.mjs', ['clues.mjs', 'text/javascript']],
  ['/shop.mjs', ['shop.mjs', 'text/javascript']],
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/icons/letterfest.svg', ['icons/letterfest.svg', 'image/svg+xml']],
  ['/icons/icon-192.png', ['icons/icon-192.png', 'image/png']],
  ['/icons/icon-512.png', ['icons/icon-512.png', 'image/png']],
  ['/files/Niveaus.txt', ['files/Niveaus.txt', 'text/plain']],
  ['/files/Bonuswoorden.txt', ['files/Bonuswoorden.txt', 'text/plain']],
  ['/files/SpecialeWoorden.txt', ['files/SpecialeWoorden.txt', 'text/plain']],
  ['/files/SpecialePuzzels.json', ['files/SpecialePuzzels.json', 'application/json']],
  ['/Licenties.md', ['Licenties.md', 'text/plain']],
]);
const port = Number(process.env.LETTERRONDE_PORT ?? 3000);
const host = process.env.LETTERRONDE_HOST ?? '127.0.0.1';

createServer((request, response) => {
  const asset = assets.get(request.url.split('?')[0]);
  if (!asset || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(asset ? 405 : 404).end();
    return;
  }
  const [file, type] = asset;
  const stream = createReadStream(new URL(file, import.meta.url));
  stream.on('error', () => {
    if (response.headersSent) response.destroy();
    else response.writeHead(500).end();
  });
  stream.on('open', () => {
    response.writeHead(200, { 'Content-Type': type.startsWith('text/') ? `${type}; charset=utf-8` : type });
    if (request.method === 'HEAD') {
      stream.destroy();
      response.end();
    } else {
      stream.pipe(response);
    }
  });
  response.on('close', () => stream.destroy());
}).listen(port, host, () => console.log(`Letterfest draait op http://${host}:${port}/`));
