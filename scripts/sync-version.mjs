import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkgPath = resolve(root, 'package.json');
const manifestPath = resolve(root, 'CSXS/manifest.xml');

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const version = pkg.version;

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(
    `Invalid CEP version "${version}". CSXS/manifest.xml requires numeric MAJOR.MINOR.PATCH (e.g. 1.0.0).`,
  );
  process.exit(1);
}

let manifest = readFileSync(manifestPath, 'utf8');
manifest = manifest.replace(
  /ExtensionBundleVersion="[^"]*"/,
  `ExtensionBundleVersion="${version}"`,
);
manifest = manifest.replace(
  /(<Extension\s+Id="[^"]+"\s+Version=")[^"]*(")/g,
  `$1${version}$2`,
);

writeFileSync(manifestPath, manifest, 'utf8');
console.log(`Synced CSXS/manifest.xml to version ${version}`);
