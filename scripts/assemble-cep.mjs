import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const lang = (process.env.PLUGIN_LANG || 'en').toLowerCase();

const MENU_TITLES = {
  en: 'Content Substitution',
  ko: '콘텐츠 치환',
};
const menuTitle = MENU_TITLES[lang] ?? MENU_TITLES.en;

mkdirSync(resolve(dist, 'CSXS'), { recursive: true });
mkdirSync(resolve(dist, 'host'), { recursive: true });

let manifest = readFileSync(resolve(root, 'CSXS/manifest.xml'), 'utf8');
manifest = manifest.replace(/<Menu>[^<]*<\/Menu>/, `<Menu>${menuTitle}</Menu>`);
writeFileSync(resolve(dist, 'CSXS/manifest.xml'), manifest, 'utf8');

cpSync(resolve(root, 'src/host/illustrator.jsx'), resolve(dist, 'host/illustrator.jsx'));

console.log(`Assembled standalone CEP extension (lang=${lang}, menu="${menuTitle}") in:`, dist);
