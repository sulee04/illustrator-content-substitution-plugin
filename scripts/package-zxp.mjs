import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const lang = (process.env.PLUGIN_LANG || 'ko').toLowerCase();
const distDir = resolve(root, 'dist');
const releaseDir = resolve(root, 'release');
const certPath = process.env.ZXP_CERT_PATH || resolve(releaseDir, 'self-signed.p12');
const certPass = process.env.ZXP_CERT_PASSWORD || 'content-sub-dev';
const outZxp = resolve(releaseDir, `content-substitution-v${pkg.version}-${lang}.zxp`);

function resolveZxpBinary() {
  if (process.env.ZXPSIGNCMD) {
    return process.env.ZXPSIGNCMD;
  }
  const zxpProvider = require('zxp-provider');
  // zxp-provider wraps the path in double quotes; strip them for execFileSync
  const binPath = String(zxpProvider()).replace(/^"|"$/g, '');
  if (process.platform !== 'win32') {
    chmodSync(binPath, 0o755);
  }
  return binPath;
}

if (!existsSync(resolve(distDir, 'CSXS', 'manifest.xml'))) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });

const zxpBin = resolveZxpBinary();

if (!existsSync(certPath)) {
  console.log(`Generating self-signed certificate at ${certPath}...`);
  execFileSync(
    zxpBin,
    ['-selfSignedCert', 'US', 'CA', 'Rescene', 'Content Substitution', certPass, certPath],
    { stdio: 'inherit' },
  );
}

if (existsSync(outZxp)) {
  rmSync(outZxp, { force: true });
}

console.log(`Signing ${outZxp}...`);
execFileSync(zxpBin, ['-sign', distDir, outZxp, certPath, certPass], {
  stdio: 'inherit',
});

console.log('Verifying signature...');
execFileSync(zxpBin, ['-verify', outZxp], {
  stdio: 'inherit',
});

console.log(`\nBuilt signed ZXP package: ${outZxp}`);
console.log("Install via Anastasiy's Extension Manager (https://install.anastasiy.com/).");
