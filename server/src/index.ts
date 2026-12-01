import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { processData } from './data.js';

const sourceRoot = new URL('../../', import.meta.url);
const builtRoot = new URL('../../../../', import.meta.url);
const root = existsSync(new URL('data/service-usage.json', sourceRoot)) ? sourceRoot : builtRoot;
const raw: unknown = JSON.parse(readFileSync(new URL('data/service-usage.json', root), 'utf8'));
const dataset = processData(raw);
const clientDirectory = fileURLToPath(new URL('client/dist/', root));
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

createApp(dataset, clientDirectory, process.env.FRONTEND_ORIGIN).listen(port, host, () => {
  console.log(`ServiceIQ API listening at http://${host}:${port}`);
});
