import { cpSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');

mkdirSync(resolve(dist, 'CSXS'), { recursive: true });
mkdirSync(resolve(dist, 'host'), { recursive: true });

cpSync(resolve(root, 'CSXS/manifest.xml'), resolve(dist, 'CSXS/manifest.xml'));
cpSync(resolve(root, 'src/host/illustrator.jsx'), resolve(dist, 'host/illustrator.jsx'));

console.log('Assembled standalone CEP extension in:', dist);
