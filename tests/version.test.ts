import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '..');

describe('version synchronization', () => {
  it('keeps package.json and CSXS/manifest.xml versions strictly in sync', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      version: string;
    };
    const manifest = readFileSync(resolve(root, 'CSXS/manifest.xml'), 'utf8');

    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);

    const bundleMatch = manifest.match(/ExtensionBundleVersion="([^"]*)"/);
    expect(bundleMatch?.[1]).toBe(pkg.version);

    const extensionMatches = Array.from(
      manifest.matchAll(/<Extension\s+Id="[^"]+"\s+Version="([^"]*)"/g),
    );
    expect(extensionMatches.length).toBeGreaterThan(0);
    for (const match of extensionMatches) {
      expect(match[1]).toBe(pkg.version);
    }
  });
});
