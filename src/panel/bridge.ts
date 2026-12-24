import { isSvgValue } from '../engine/preamble';
import type {
  ActiveDocumentInfo,
  EvaluationResult,
  HostExecutionResult,
  HostSubstitutionPayload,
  LayoutOptions,
} from '../engine/types';

interface AdobeCepRuntime {
  evalScript: (script: string, callback?: (result: string) => void) => void;
  getSystemPath: (pathType: string) => string;
}

declare global {
  interface Window {
    __adobe_cep__?: AdobeCepRuntime;
    cep_node?: {
      require: NodeRequire;
    };
  }
}

export function isCepEnvironment(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__adobe_cep__);
}

function getNodeRequire(): NodeRequire | null {
  if (typeof window === 'undefined') return null;
  if (window.cep_node?.require) return window.cep_node.require;
  const winReq = (window as unknown as { require?: NodeRequire }).require;
  return typeof winReq === 'function' ? winReq : null;
}

function evalScript(script: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const cep = window.__adobe_cep__;
    if (!cep) {
      reject(new Error('Adobe Illustrator CEP runtime is not available.'));
      return;
    }
    cep.evalScript(script, (result: string) => {
      if (result === 'EvalScript error.') {
        reject(new Error('Illustrator ExtendScript evaluation failed.'));
      } else {
        resolve(result);
      }
    });
  });
}

let hostLoaded = false;

export async function ensureHostLoaded(): Promise<void> {
  if (!isCepEnvironment() || hostLoaded) return;
  const cep = window.__adobe_cep__!;
  // SystemPath.EXTENSION = "extension"
  const extRoot = cep.getSystemPath('extension');
  const jsxPath = `${extRoot}/host/illustrator.jsx`.replace(/\\/g, '/');
  const script = `if (typeof $.global.ContentSubHost === "undefined") { $.evalFile(${JSON.stringify(jsxPath)}); } "ok";`;
  await evalScript(script);
  hostLoaded = true;
}

export async function getActiveDocumentInfo(): Promise<ActiveDocumentInfo> {
  if (!isCepEnvironment()) {
    return {
      ok: false,
      detectedPlaceholders: [],
      error: 'Running in browser preview mode (outside Adobe Illustrator).',
    };
  }

  try {
    await ensureHostLoaded();
    const raw = await evalScript('$.global.ContentSubHost.getActiveDocumentInfo();');
    return JSON.parse(raw) as ActiveDocumentInfo;
  } catch (err) {
    return {
      ok: false,
      detectedPlaceholders: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runSubstitutionsInIllustrator(
  evaluation: EvaluationResult,
  layout: LayoutOptions,
): Promise<HostExecutionResult> {
  if (!isCepEnvironment()) {
    return {
      ok: false,
      createdArtboards: 0,
      replacedCount: 0,
      warnings: [],
      error: 'Cannot generate artboards outside Adobe Illustrator.',
    };
  }

  const nodeRequire = getNodeRequire();
  if (!nodeRequire) {
    return {
      ok: false,
      createdArtboards: 0,
      replacedCount: 0,
      warnings: [],
      error: 'CEP Node.js runtime is not enabled (check --enable-nodejs in manifest.xml).',
    };
  }

  const fs = nodeRequire('fs') as typeof import('node:fs');
  const os = nodeRequire('os') as typeof import('node:os');
  const path = nodeRequire('path') as typeof import('node:path');

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-content-sub-'));

  try {
    await ensureHostLoaded();

    const payload: HostSubstitutionPayload = {
      layout,
      rows: evaluation.rows.map((row) => {
        const substitutions: HostSubstitutionPayload['rows'][number]['substitutions'] = {};

        for (const col of evaluation.columns) {
          const val = row.values[col.id];
          if (isSvgValue(val)) {
            const safeId = col.id.replace(/[^A-Za-z0-9_-]/g, '_');
            const svgPath = path.join(tempDir, `row-${row.rowIndex + 1}-${safeId}.svg`);
            fs.writeFileSync(svgPath, val.content, 'utf8');
            substitutions[col.id] = {
              type: 'svg',
              filePath: svgPath.replace(/\\/g, '/'),
            };
          } else {
            substitutions[col.id] = {
              type: 'text',
              value: val ?? '',
            };
          }
        }

        let artboardName = `Row ${row.rowIndex + 1}`;
        if (layout.artboardNameColumn) {
          const nameVal = row.values[layout.artboardNameColumn];
          if (typeof nameVal === 'string' && nameVal.trim()) {
            artboardName = nameVal.trim();
          }
        }

        return {
          artboardName,
          substitutions,
        };
      }),
    };

    const payloadJson = JSON.stringify(payload);
    const script = `$.global.ContentSubHost.applySubstitutions(${JSON.stringify(payloadJson)});`;
    const rawResult = await evalScript(script);
    return JSON.parse(rawResult) as HostExecutionResult;
  } catch (err) {
    return {
      ok: false,
      createdArtboards: 0,
      replacedCount: 0,
      warnings: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup
    }
  }
}
