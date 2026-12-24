import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const CFB = require('cfb');

const EXCEL_MAX_CELL_CHARS = 32767;
const SKILL_MARKER = '{{SKILL}}';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = resolve(root, 'assets/template.xlsx');
const skillPath = resolve(root, 'skills/illustrator-content-substitution-sheet/SKILL.md');
const releaseDir = resolve(root, 'release');
const outPath = resolve(releaseDir, 'sample.xlsx');

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const skillMarkdown = readFileSync(skillPath, 'utf8').trim();
if (skillMarkdown.length > EXCEL_MAX_CELL_CHARS) {
  console.error(
    `SKILL.md (${skillMarkdown.length} chars) exceeds Excel's ${EXCEL_MAX_CELL_CHARS}-char cell limit.`,
  );
  process.exit(1);
}

const escapedSkill = escapeXml(skillMarkdown);
const templateBuf = readFileSync(templatePath);
const zip = CFB.read(templateBuf, { type: 'buffer' });

let replacedCount = 0;

// Replace {{SKILL}} directly inside sharedStrings.xml and worksheet XMLs
// so xl/styles.xml, themes, merges, column widths, and all Excel formatting stay 100% intact.
for (let i = 0; i < zip.FullPaths.length; i++) {
  const fullPath = zip.FullPaths[i];
  const entry = zip.FileIndex[i];
  if (!entry || entry.type !== 2 || !entry.content) continue;

  const isTargetXml =
    /(^|\/)xl\/sharedStrings\.xml$/i.test(fullPath) ||
    /(^|\/)xl\/worksheets\/sheet\d+\.xml$/i.test(fullPath);

  if (!isTargetXml) continue;

  const xml = Buffer.from(entry.content).toString('utf8');
  if (!xml.includes(SKILL_MARKER)) continue;

  // Ensure xml:space="preserve" on the enclosing <t> tag so newlines/indentation are preserved
  const updatedXml = xml.replace(
    /<t(\s[^>]*)?>([^<]*?)\{\{SKILL\}\}([^<]*?)<\/t>/g,
    (_match, attrs = '', before, after) => {
      replacedCount++;
      const hasPreserve = /xml:space=/.test(attrs);
      const nextAttrs = hasPreserve ? attrs : `${attrs} xml:space="preserve"`;
      return `<t${nextAttrs}>${before}${escapedSkill}${after}</t>`;
    },
  );

  const nextBuf = Buffer.from(updatedXml, 'utf8');
  entry.content = nextBuf;
  entry.size = nextBuf.length;
}

if (replacedCount === 0) {
  console.error(
    `Marker "${SKILL_MARKER}" not found in assets/template.xlsx (checked sharedStrings.xml and worksheets).`,
  );
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
const outBuf = CFB.write(zip, { type: 'buffer', fileType: 'zip', compression: true });
writeFileSync(outPath, outBuf);

console.log(
  `Built ${outPath}: injected SKILL.md (${skillMarkdown.length} chars) into ${replacedCount} "${SKILL_MARKER}" cell(s) with all styles preserved.`,
);
