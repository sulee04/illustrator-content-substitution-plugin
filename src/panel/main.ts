import { evaluateSheet } from '../engine/evaluator';
import { isSvgValue } from '../engine/preamble';
import { parseWorkbook, SPECIAL_ARTBOARD_ID } from '../engine/spreadsheet';
import type {
  ActiveDocumentInfo,
  EvaluationResult,
  LayoutMode,
  LayoutOptions,
  ParsedSheet,
} from '../engine/types';
import { currentLang, t, type MessageKey } from '../i18n';
import {
  getActiveDocumentInfo,
  isCepEnvironment,
  runSubstitutionsInIllustrator,
} from './bridge';

// DOM Elements
const docNameEl = document.getElementById('doc-name') as HTMLSpanElement;
const artboardNameEl = document.getElementById('artboard-name') as HTMLSpanElement;
const detectedPlaceholdersEl = document.getElementById('detected-placeholders') as HTMLSpanElement;
const docErrorEl = document.getElementById('doc-error') as HTMLDivElement;

const statusSection = document.getElementById('status-section') as HTMLElement;
const progressWrap = document.getElementById('progress-wrap') as HTMLDivElement;
const progressLabelEl = document.getElementById('progress-label') as HTMLSpanElement;
const progressPctEl = document.getElementById('progress-pct') as HTMLSpanElement;
const progressFillEl = document.getElementById('progress-fill') as HTMLDivElement;
const runStatusEl = document.getElementById('run-status') as HTMLDivElement;

const fileInput = document.getElementById('file-input') as HTMLInputElement;
const btnChooseFile = document.getElementById('btn-choose-file') as HTMLButtonElement;
const fileNameEl = document.getElementById('file-name') as HTMLSpanElement;
const sheetPickerRow = document.getElementById('sheet-picker-row') as HTMLDivElement;
const sheetSelect = document.getElementById('sheet-select') as HTMLSelectElement;
const parseErrorEl = document.getElementById('parse-error') as HTMLDivElement;
const evalErrorsEl = document.getElementById('eval-errors') as HTMLDivElement;

const btnRefreshDoc = document.getElementById('btn-refresh-doc') as HTMLButtonElement;
const btnSubstitute = document.getElementById('btn-substitute') as HTMLButtonElement;

const layoutModeEl = document.getElementById('layout-mode') as HTMLSelectElement;
const layoutCountField = document.getElementById('layout-count-field') as HTMLDivElement;
const layoutCountLabel = document.getElementById('layout-count-label') as HTMLLabelElement;
const layoutCountEl = document.getElementById('layout-count') as HTMLInputElement;
const spacingXEl = document.getElementById('spacing-x') as HTMLInputElement;
const spacingYEl = document.getElementById('spacing-y') as HTMLInputElement;
const keepTemplateEl = document.getElementById('keep-template') as HTMLInputElement;

const previewSection = document.getElementById('preview-section') as HTMLDetailsElement;
const rowCountEl = document.getElementById('row-count') as HTMLSpanElement;
const matchSummaryEl = document.getElementById('match-summary') as HTMLSpanElement;
const previewTable = document.getElementById('preview-table') as HTMLTableElement;

// State
let currentFileBuffer: ArrayBuffer | null = null;
let currentFileName = '';
let currentSheet: ParsedSheet | null = null;
let currentEval: EvaluationResult | null = null;
let currentDocInfo: ActiveDocumentInfo = { ok: false, detectedPlaceholders: [] };
let isBusy = false;

function applyI18n() {
  document.documentElement.lang = currentLang;
  document.title = t('appTitle');
  const nodes = document.querySelectorAll<HTMLElement>('[data-i18n]');
  for (const node of nodes) {
    const key = node.dataset.i18n as MessageKey | undefined;
    if (key) {
      node.textContent = t(key);
    }
  }
}

function showNotice(el: HTMLElement, message: string, variant: 'warn' | 'error' | 'ok') {
  el.textContent = message;
  el.classList.remove('hidden', 'notice-warn', 'notice-error', 'notice-ok');
  el.classList.add(`notice-${variant}`);
}

function hideNotice(el: HTMLElement) {
  el.textContent = '';
  el.classList.add('hidden');
}

function updateStatusSectionVisibility() {
  const hasProgress = !progressWrap.classList.contains('hidden');
  const hasStatus = !runStatusEl.classList.contains('hidden');
  statusSection.classList.toggle('hidden', !hasProgress && !hasStatus);
}

function setProgress(label: string, done: number, total: number) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  progressLabelEl.textContent = label;
  progressPctEl.textContent = `${pct}%`;
  progressFillEl.style.width = `${pct}%`;
  progressWrap.classList.remove('hidden');
  updateStatusSectionVisibility();
}

function clearProgress() {
  progressWrap.classList.add('hidden');
  progressFillEl.style.width = '0%';
  updateStatusSectionVisibility();
}

function showRunStatus(message: string, variant: 'warn' | 'error' | 'ok') {
  showNotice(runStatusEl, message, variant);
  updateStatusSectionVisibility();
}

function hideRunStatus() {
  hideNotice(runStatusEl);
  updateStatusSectionVisibility();
}

function updateControls() {
  const ready =
    !isBusy &&
    currentEval !== null &&
    !currentEval.hasErrors &&
    currentEval.rows.length > 0 &&
    (currentDocInfo.ok || !isCepEnvironment());
  btnSubstitute.disabled = !ready;
  btnRefreshDoc.disabled = isBusy;
  btnChooseFile.disabled = isBusy;
}

async function refreshDocumentInfo() {
  currentDocInfo = await getActiveDocumentInfo();
  if (currentDocInfo.ok) {
    docNameEl.textContent = currentDocInfo.documentName ?? '—';
    docNameEl.classList.remove('muted');
    artboardNameEl.textContent = currentDocInfo.activeArtboardName ?? '—';
    artboardNameEl.classList.remove('muted');
    hideNotice(docErrorEl);

    if (currentDocInfo.detectedPlaceholders.length === 0) {
      detectedPlaceholdersEl.textContent = t('noneFound');
      detectedPlaceholdersEl.classList.add('muted');
    } else {
      detectedPlaceholdersEl.textContent = currentDocInfo.detectedPlaceholders
        .map((id) => `<{${id}}>`)
        .join(', ');
      detectedPlaceholdersEl.classList.remove('muted');
    }
  } else {
    docNameEl.textContent = '—';
    docNameEl.classList.add('muted');
    artboardNameEl.textContent = '—';
    artboardNameEl.classList.add('muted');
    detectedPlaceholdersEl.textContent = '—';
    detectedPlaceholdersEl.classList.add('muted');
    if (currentDocInfo.error) {
      showNotice(docErrorEl, currentDocInfo.error, 'warn');
    }
  }

  renderPreview();
  updateControls();
}

function renderPreview() {
  if (!currentSheet || !currentEval) {
    previewSection.classList.add('hidden');
    return;
  }

  previewSection.classList.remove('hidden');
  rowCountEl.textContent = t('rowCountSuffix', { count: currentEval.rows.length });

  const detectedSet = new Set(currentDocInfo.detectedPlaceholders);
  const matchedCols = currentSheet.columns.filter((c) => detectedSet.has(c.id));
  if (currentDocInfo.ok) {
    matchSummaryEl.textContent = t('matchedSummary', {
      matched: matchedCols.length,
      total: currentSheet.columns.length,
    });
  } else {
    matchSummaryEl.textContent = t('columnCountSummary', {
      count: currentSheet.columns.length,
    });
  }

  const thead = previewTable.querySelector('thead')!;
  const tbody = previewTable.querySelector('tbody')!;
  thead.innerHTML = '';
  tbody.innerHTML = '';

  const headerTr = document.createElement('tr');
  const rowNumTh = document.createElement('th');
  rowNumTh.textContent = '#';
  headerTr.appendChild(rowNumTh);

  for (const col of currentSheet.columns) {
    const th = document.createElement('th');
    const wrap = document.createElement('div');
    wrap.className = 'col-header';

    const idSpan = document.createElement('span');
    idSpan.className = 'col-id';
    idSpan.textContent = col.id;
    wrap.appendChild(idSpan);

    const meta = document.createElement('div');
    meta.className = 'col-meta';

    const kindTag = document.createElement('span');
    kindTag.className = 'col-tag';
    kindTag.textContent = col.kind === 'data' ? t('badgeData') : t('badgeExpr');
    meta.appendChild(kindTag);

    if (col.id === SPECIAL_ARTBOARD_ID) {
      const idTag = document.createElement('span');
      idTag.className = 'col-tag';
      idTag.textContent = t('badgeArtboardId');
      meta.appendChild(idTag);
    }

    if (detectedSet.has(col.id)) {
      const matchTag = document.createElement('span');
      matchTag.className = 'col-tag col-tag-match';
      matchTag.textContent = t('badgeMatched');
      meta.appendChild(matchTag);
    }
    wrap.appendChild(meta);

    if (col.kind === 'expression' && col.expression) {
      const exprSpan = document.createElement('span');
      exprSpan.className = 'col-expr';
      exprSpan.title = col.expression;
      exprSpan.textContent = col.expression;
      wrap.appendChild(exprSpan);
    }

    th.appendChild(wrap);
    headerTr.appendChild(th);
  }
  thead.appendChild(headerTr);

  const previewLimit = 25;
  const rowsToShow = currentEval.rows.slice(0, previewLimit);

  for (const row of rowsToShow) {
    const tr = document.createElement('tr');
    const idxTd = document.createElement('td');
    idxTd.className = 'muted mono';
    idxTd.textContent = String(row.rowIndex + 1);
    tr.appendChild(idxTd);

    for (const col of currentSheet.columns) {
      const td = document.createElement('td');
      const cellErr = row.errors[col.id];
      if (cellErr) {
        td.className = 'cell-error';
        td.textContent = `Error: ${cellErr}`;
      } else {
        const val = row.values[col.id];
        if (isSvgValue(val)) {
          const thumb = document.createElement('div');
          thumb.className = 'svg-thumb';
          thumb.title = t('svgTitle');
          thumb.innerHTML = val.content;
          td.appendChild(thumb);
        } else {
          td.textContent = val ?? '';
        }
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }

  if (currentEval.rows.length > previewLimit) {
    const moreTr = document.createElement('tr');
    const moreTd = document.createElement('td');
    moreTd.colSpan = currentSheet.columns.length + 1;
    moreTd.className = 'muted mono';
    moreTd.textContent = t('moreRows', { count: currentEval.rows.length - previewLimit });
    moreTr.appendChild(moreTd);
    tbody.appendChild(moreTr);
  }
}

async function processLoadedBuffer(requestedSheetName?: string) {
  if (!currentFileBuffer) return;
  hideNotice(parseErrorEl);
  hideNotice(evalErrorsEl);
  hideRunStatus();

  try {
    currentSheet = parseWorkbook(currentFileBuffer, currentFileName, requestedSheetName);
  } catch (err) {
    currentSheet = null;
    currentEval = null;
    showNotice(parseErrorEl, err instanceof Error ? err.message : String(err), 'error');
    renderPreview();
    updateControls();
    return;
  }

  if (currentSheet.sheetNames.length > 1) {
    sheetPickerRow.classList.remove('hidden');
    sheetSelect.innerHTML = '';
    for (const name of currentSheet.sheetNames) {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === currentSheet.sheetName) opt.selected = true;
      sheetSelect.appendChild(opt);
    }
  } else {
    sheetPickerRow.classList.add('hidden');
  }

  isBusy = true;
  updateControls();
  const totalRows = currentSheet.rows.length;
  setProgress(t('progressEvaluating', { done: 0, total: totalRows }), 0, totalRows);

  try {
    currentEval = await evaluateSheet(currentSheet, {
      onProgress: (done, total) => {
        setProgress(t('progressEvaluating', { done, total }), done, total);
      },
    });
  } finally {
    isBusy = false;
    clearProgress();
  }

  if (currentEval.fatalErrors.length > 0) {
    showNotice(evalErrorsEl, currentEval.fatalErrors.join('\n'), 'error');
  } else if (currentEval.hasErrors) {
    const errLines: string[] = [];
    for (const row of currentEval.rows) {
      for (const [colId, msg] of Object.entries(row.errors)) {
        errLines.push(`Row ${row.rowIndex + 1} (${colId}): ${msg}`);
      }
    }
    showNotice(
      evalErrorsEl,
      `${t('errExprErrorsHeader', { count: errLines.length })}\n${errLines.slice(0, 5).join('\n')}`,
      'error',
    );
  }

  renderPreview();
  updateControls();
}

function getLayoutOptions(): LayoutOptions {
  return {
    mode: layoutModeEl.value as LayoutMode,
    count: Math.max(1, parseInt(layoutCountEl.value, 10) || 1),
    spacingX: Math.max(0, parseFloat(spacingXEl.value) || 0),
    spacingY: Math.max(0, parseFloat(spacingYEl.value) || 0),
    keepTemplate: keepTemplateEl.checked,
  };
}

function updateLayoutFieldVisibility() {
  const mode = layoutModeEl.value as LayoutMode;
  if (mode === 'grid-row') {
    layoutCountField.classList.remove('hidden');
    layoutCountLabel.textContent = t('labelColumns');
  } else if (mode === 'grid-col') {
    layoutCountField.classList.remove('hidden');
    layoutCountLabel.textContent = t('labelRows');
  } else {
    layoutCountField.classList.add('hidden');
  }
}

// Event Listeners
btnRefreshDoc.addEventListener('click', () => {
  void refreshDocumentInfo();
});

btnChooseFile.addEventListener('click', () => {
  fileInput.value = '';
  fileInput.click();
});

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  currentFileName = file.name;
  fileNameEl.textContent = file.name;
  fileNameEl.classList.remove('muted');
  currentFileBuffer = await file.arrayBuffer();
  await processLoadedBuffer();
});

sheetSelect.addEventListener('change', () => {
  void processLoadedBuffer(sheetSelect.value);
});

layoutModeEl.addEventListener('change', updateLayoutFieldVisibility);

btnSubstitute.addEventListener('click', async () => {
  if (!currentEval || currentEval.hasErrors || isBusy) return;

  isBusy = true;
  btnSubstitute.textContent = t('btnSubstituting');
  updateControls();
  hideRunStatus();

  const total = currentEval.rows.length;
  setProgress(t('progressSubstituting', { done: 0, total }), 0, total);

  try {
    const layout = getLayoutOptions();
    const res = await runSubstitutionsInIllustrator(currentEval, layout, {
      onProgress: (done, count) => {
        setProgress(t('progressSubstituting', { done, total: count }), done, count);
      },
      onFinalizing: () => {
        setProgress(t('progressFinalizing'), total, total);
      },
    });

    if (res.ok) {
      let msg = t('statusSuccess', {
        artboards: res.createdArtboards,
        replaced: res.replacedCount,
      });
      if (res.warnings.length > 0) {
        msg += `\n${t('statusWarningsHeader')}\n- ${res.warnings.join('\n- ')}`;
      }
      showRunStatus(msg, res.warnings.length > 0 ? 'warn' : 'ok');
      await refreshDocumentInfo();
    } else {
      showRunStatus(res.error ?? t('errUnknown'), 'error');
    }
  } finally {
    isBusy = false;
    btnSubstitute.textContent = t('btnSubstitute');
    clearProgress();
    updateControls();
  }
});

// Init
applyI18n();
updateLayoutFieldVisibility();
void refreshDocumentInfo();
