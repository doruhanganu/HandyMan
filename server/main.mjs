// Starts HandyMan locally.
// Usage: node server/main.mjs [--port 8080] [--data data/handyman.jsonl] [--reset]
// On first start (empty journal) the demo data is generated.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './store.js';
import { generateDemo, seedStore } from './seed.js';
import { createApp } from './app.js';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const port = Number(arg('--port', process.env.PORT ?? 8080));
const dataFile = path.resolve(root, arg('--data', 'data/handyman.jsonl'));

if (process.argv.includes('--reset') && fs.existsSync(dataFile)) fs.rmSync(dataFile);

const store = openStore(dataFile);
if (store.truncatedBytes) console.warn(`Removed an incomplete last write (${store.truncatedBytes} bytes) from the journal.`);
if (store.count('pros') === 0) {
  seedStore(store, generateDemo());
  console.log(`Created demo data: ${store.count('localities')} localities, ${store.count('pros')} professionals.`);
}

const app = createApp({ store });
const server = app.server();
server.listen(port, '127.0.0.1', () => {
  console.log(`HandyMan running at http://127.0.0.1:${port}/`);
});

function shutdown() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
