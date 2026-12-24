import { isSvgValue } from '../engine/preamble';
import { SPECIAL_ARTBOARD_ID } from '../engine/spreadsheet';
import type {
  ActiveDocumentInfo,
  EvaluationResult,
  HostExecutionResult,
  HostRowPayload,
  LayoutOptions,
} from '../engine/types';
import { t } from '../i18n';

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

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

let hostLoaded = false;

export async function ensureHostLoaded(): Promise<void> {
  if (!isCepEnvironment() || hostLoaded) return;
  const cep = window.__adobe_cep__!;
  const extRoot = cep.getSystemPath('extension');
  const jsxPath = `${extRoot}/host/illustrator.jsx`.replace(/\\/g, '/');
  const script = `if (typeof $.global.ContentSubHost === "undefined" || typeof $.global.ContentSubHost.beginBatch !== "function") { $.evalFile(${JSON.stringify(jsxPath)}); } "ok";`;
  await evalScript(script);
  hostLoaded = true;
}

export async function getActiveDocumentInfo(): Promise<ActiveDocumentInfo> {
  if (!isCepEnvironment()) {
    return {
      ok: false,
      detectedPlaceholders: [],
      error: t('errBrowserPreview'),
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

export interface SubstitutionProgressCallbacks {
  onProgress?: (done: number, total: number) => void;
  onFinalizing?: () => void;
}

export async function runSubstitutionsInIllustrator(
  evaluation: EvaluationResult,
  layout: LayoutOptions,
  callbacks?: SubstitutionProgressCallbacks,
): Promise<HostExecutionResult> {
  if (!isCepEnvironment()) {
    return {
      ok: false,
      createdArtboards: 0,
      replacedCount: 0,
      warnings: [],
      error: t('errCannotRunOutside'),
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
  let batchStarted = false;

  try {
    await ensureHostLoaded();

    const beginRaw = await evalScript(
      `$.global.ContentSubHost.beginBatch(${JSON.stringify(JSON.stringify(layout))});`,
    );
    const beginRes = JSON.parse(beginRaw) as { ok: boolean; error?: string };
    if (!beginRes.ok) {
      return {
        ok: false,
        createdArtboards: 0,
        replacedCount: 0,
        warnings: [],
        error: beginRes.error ?? t('errUnknown'),
      };
    }
    batchStarted = true;

    const total = evaluation.rows.length;
    callbacks?.onProgress?.(0, total);
    await nextFrame();

    for (let i = 0; i < total; i++) {
      const row = evaluation.rows[i];
      const substitutions: HostRowPayload['substitutions'] = {};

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

      const idVal = row.values[SPECIAL_ARTBOARD_ID];
      const artboardName =
        typeof idVal === 'string' && idVal.trim()
          ? idVal.trim()
          : t('defaultArtboardName', { index: row.rowIndex + 1 });

      const rowPayload: HostRowPayload = {
        rowIndex: row.rowIndex,
        artboardName,
        substitutions,
      };

      const rowRaw = await evalScript(
        `$.global.ContentSubHost.processRow(${JSON.stringify(JSON.stringify(rowPayload))});`,
      );
      const rowRes = JSON.parse(rowRaw) as { ok: boolean; error?: string };
      if (!rowRes.ok) {
        await evalScript('$.global.ContentSubHost.endBatch(false);');
        batchStarted = false;
        return {
          ok: false,
          createdArtboards: i,
          replacedCount: 0,
          warnings: [],
          error: rowRes.error ?? t('errUnknown'),
        };
      }

      callbacks?.onProgress?.(i + 1, total);
      await nextFrame();
    }

    callbacks?.onFinalizing?.();
    await nextFrame();

    const endRaw = await evalScript('$.global.ContentSubHost.endBatch(true);');
    batchStarted = false;
    return JSON.parse(endRaw) as HostExecutionResult;
  } catch (err) {
    if (batchStarted) {
      try {
        await evalScript('$.global.ContentSubHost.endBatch(false);');
      } catch {
        // Ignore cleanup errors
      }
    }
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
