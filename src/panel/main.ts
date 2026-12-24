import { evaluateSheet } from '../engine/evaluator';
import { isSvgValue } from '../engine/preamble';
import { parseWorkbook } from '../engine/spreadsheet';
import type {
  ActiveDocumentInfo,
  EvaluationResult,
  LayoutMode,
  LayoutOptions,
  ParsedSheet,
} from '../engine/types';
import {
  getActiveDocumentInfo,
  isCepEnvironment,
  runSubstitutionsInIllustrator,
} from './bridge';

// DOM Elements
const envBadge = document.getElementById('env-badge') as HTMLSpanElement;
const btnRefreshDoc = document.getElementById('btn-refresh-doc') as HTMLButtonElement;
const docNameEl = document.getElementById('doc-name') as HTMLSpanElement;
const artboardNameEl = document.getElementById('artboard-name') as HTMLSpanElement;
const detectedPlaceholdersEl = document.getElementById('detected-placeholders') as HTMLDivElement;
const docErrorEl = document.getElementById('doc-error') as HTMLDivElement;

const fileInput = document.getElementById('file-input') as HTMLInputElement;
const btnChooseFile = document.getElementById('btn-choose-file') as HTMLButtonElement;
const btnSampleCsv = document.getElementById('btn-sample-csv') as HTMLButtonElement;
const fileNameEl = document.getElementById('file-name') as HTMLSpanElement;
const sheetPickerRow = document.getElementById('sheet-picker-row') as HTMLDivElement;
const sheetSelect = document.getElementById('sheet-select') as HTMLSelectElement;
const parseErrorEl = document.getElementById('parse-error') as HTMLDivElement;
const evalErrorsEl = document.getElementById('eval-errors') as HTMLDivElement;

const previewSection = document.getElementById('preview-section') as HTMLElement;
const rowCountEl = document.getElementById('row-count') as HTMLSpanElement;
const matchSummaryEl = document.getElementById('match-summary') as HTMLSpanElement;
const previewTable = document.getElementById('preview-table') as HTMLTableElement;

const layoutModeEl = document.getElementById('layout-mode') as HTMLSelectElement;
const layoutCountField = document.getElementById('layout-count-field') as HTMLDivElement;
const layoutCountLabel = document.getElementById('layout-count-label') as HTMLLabelElement;
const layoutCountEl = document.getElementById('layout-count') as HTMLInputElement;
const spacingXEl = document.getElementById('spacing-x') as HTMLInputElement;
const spacingYEl = document.getElementById('spacing-y') as HTMLInputElement;
const artboardNameColEl = document.getElementById('artboard-name-col') as HTMLSelectElement;
const keepTemplateEl = document.getElementById('keep-template') as HTMLInputElement;

const btnGenerate = document.getElementById('btn-generate') as HTMLButtonElement;
const runStatusEl = document.getElementById('run-status') as HTMLDivElement;

// State
let currentFileBuffer: ArrayBuffer | null = null;
let currentFileName = '';
let currentSheet: ParsedSheet | null = null;
let currentEval: EvaluationResult | null = null;
let currentDocInfo: ActiveDocumentInfo = { ok: false, detectedPlaceholders: [] };
let isRunning = false;

function showAlert(el: HTMLElement, message: string, variant?: 'warn' | 'error' | 'ok') {
  el.textContent = message;
  el.classList.remove('hidden', 'alert-warn', 'alert-error', 'alert-ok');
  if (variant) el.classList.add(`alert-${variant}`);
}

function hideAlert(el: HTMLElement) {
  el.textContent = '';
  el.classList.add('hidden');
}

function updateGenerateButton() {
  const ready =
    !isRunning &&
    currentEval !== null &&
    !currentEval.hasErrors &&
    currentEval.rows.length > 0 &&
    (currentDocInfo.ok || !isCepEnvironment());
  btnGenerate.disabled = !ready;
}

async function refreshDocumentInfo() {
  currentDocInfo = await getActiveDocumentInfo();
  if (currentDocInfo.ok) {
    docNameEl.textContent = currentDocInfo.documentName ?? '—';
    docNameEl.classList.remove('muted');
    artboardNameEl.textContent = currentDocInfo.activeArtboardName ?? '—';
    artboardNameEl.classList.remove('muted');
    hideAlert(docErrorEl);

    detectedPlaceholdersEl.innerHTML = '';
    if (currentDocInfo.detectedPlaceholders.length === 0) {
      detectedPlaceholdersEl.innerHTML = '<span class="muted">None found on active artboard</span>';
    } else {
      for (const id of currentDocInfo.detectedPlaceholders) {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = `<{${id}}>`;
        detectedPlaceholdersEl.appendChild(chip);
      }
    }
  } else {
    docNameEl.textContent = '—';
    docNameEl.classList.add('muted');
    artboardNameEl.textContent = '—';
    artboardNameEl.classList.add('muted');
    detectedPlaceholdersEl.innerHTML = '<span class="muted">—</span>';
    if (currentDocInfo.error) {
      showAlert(docErrorEl, currentDocInfo.error, 'warn');
    }
  }

  renderPreview();
  updateGenerateButton();
}

function populateArtboardNameColumns(sheet: ParsedSheet) {
  const previous = artboardNameColEl.value;
  artboardNameColEl.innerHTML = '<option value="">Default (Row 1, Row 2, ...)</option>';
  for (const col of sheet.columns) {
    const opt = document.createElement('option');
    opt.value = col.id;
    opt.textContent = col.id;
    artboardNameColEl.appendChild(opt);
  }
  if (sheet.columns.some((c) => c.id === previous)) {
    artboardNameColEl.value = previous;
  }
}

function renderPreview() {
  if (!currentSheet || !currentEval) {
    previewSection.classList.add('hidden');
    return;
  }

  previewSection.classList.remove('hidden');
  rowCountEl.textContent = String(currentEval.rows.length);

  const detectedSet = new Set(currentDocInfo.detectedPlaceholders);
  const matchedCols = currentSheet.columns.filter((c) => detectedSet.has(c.id));
  if (currentDocInfo.ok) {
    matchSummaryEl.textContent = `${matchedCols.length}/${currentSheet.columns.length} matched on artboard`;
  } else {
    matchSummaryEl.textContent = `${currentSheet.columns.length} columns`;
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

    const kindBadge = document.createElement('span');
    kindBadge.className = `badge ${col.kind === 'data' ? 'badge-data' : 'badge-expr'}`;
    kindBadge.textContent = col.kind === 'data' ? '@data' : 'expr';
    meta.appendChild(kindBadge);

    if (detectedSet.has(col.id)) {
      const matchBadge = document.createElement('span');
      matchBadge.className = 'badge badge-ok';
      matchBadge.textContent = 'matched';
      meta.appendChild(matchBadge);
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
    idxTd.className = 'muted';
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
          thumb.title = 'SVG output';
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
    moreTd.className = 'muted';
    moreTd.textContent = `...and ${currentEval.rows.length - previewLimit} more rows`;
    moreTr.appendChild(moreTd);
    tbody.appendChild(moreTr);
  }
}

async function processLoadedBuffer(requestedSheetName?: string) {
  if (!currentFileBuffer) return;
  hideAlert(parseErrorEl);
  hideAlert(evalErrorsEl);
  hideAlert(runStatusEl);

  try {
    currentSheet = parseWorkbook(currentFileBuffer, currentFileName, requestedSheetName);
  } catch (err) {
    currentSheet = null;
    currentEval = null;
    showAlert(parseErrorEl, err instanceof Error ? err.message : String(err), 'error');
    renderPreview();
    updateGenerateButton();
    return;
  }

  // Sheet picker for multi-sheet workbooks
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

  populateArtboardNameColumns(currentSheet);

  currentEval = await evaluateSheet(currentSheet);

  if (currentEval.fatalErrors.length > 0) {
    showAlert(evalErrorsEl, currentEval.fatalErrors.join('\n'), 'error');
  } else if (currentEval.hasErrors) {
    const errLines: string[] = [];
    for (const row of currentEval.rows) {
      for (const [colId, msg] of Object.entries(row.errors)) {
        errLines.push(`Row ${row.rowIndex + 1} (${colId}): ${msg}`);
      }
    }
    showAlert(
      evalErrorsEl,
      `${errLines.length} expression error(s) found. Fix before generating:\n${errLines.slice(0, 5).join('\n')}`,
      'error',
    );
  }

  renderPreview();
  updateGenerateButton();
}

function getLayoutOptions(): LayoutOptions {
  return {
    mode: layoutModeEl.value as LayoutMode,
    count: Math.max(1, parseInt(layoutCountEl.value, 10) || 1),
    spacingX: Math.max(0, parseFloat(spacingXEl.value) || 0),
    spacingY: Math.max(0, parseFloat(spacingYEl.value) || 0),
    keepTemplate: keepTemplateEl.checked,
    artboardNameColumn: artboardNameColEl.value,
  };
}

function updateLayoutFieldVisibility() {
  const mode = layoutModeEl.value as LayoutMode;
  if (mode === 'grid-row') {
    layoutCountField.classList.remove('hidden');
    layoutCountLabel.textContent = 'Columns';
  } else if (mode === 'grid-col') {
    layoutCountField.classList.remove('hidden');
    layoutCountLabel.textContent = 'Rows';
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

btnSampleCsv.addEventListener('click', async () => {
  const sampleCsv = [
    'name,slug,url,qr_code,badge_label',
    '@data,@data,`https://example.com/u/${slug}`,"qr(url, { dotsOptions: { type: \'rounded\', color: \'#111111\' }, backgroundOptions: { color: \'#ffffff\' } })",`${name.toUpperCase()} (#${$row})`',
    'Alice Kim,alice-kim,,,',
    'Bob Park,bob-park,,,',
    'Charlie Lee,charlie-lee,,,',
  ].join('\n');

  currentFileName = 'sample.csv';
  fileNameEl.textContent = 'sample.csv (built-in)';
  fileNameEl.classList.remove('muted');
  currentFileBuffer = new TextEncoder().encode(sampleCsv).buffer;
  await processLoadedBuffer();
});

sheetSelect.addEventListener('change', () => {
  void processLoadedBuffer(sheetSelect.value);
});

layoutModeEl.addEventListener('change', updateLayoutFieldVisibility);

btnGenerate.addEventListener('click', async () => {
  if (!currentEval || currentEval.hasErrors) return;

  isRunning = true;
  btnGenerate.textContent = 'Generating...';
  updateGenerateButton();
  hideAlert(runStatusEl);

  try {
    const layout = getLayoutOptions();
    const res = await runSubstitutionsInIllustrator(currentEval, layout);
    if (res.ok) {
      let msg = `Created ${res.createdArtboards} artboard(s) and replaced ${res.replacedCount} placeholder(s).`;
      if (res.warnings.length > 0) {
        msg += `\n\nWarnings:\n- ${res.warnings.join('\n- ')}`;
      }
      showAlert(runStatusEl, msg, res.warnings.length > 0 ? 'warn' : 'ok');
      await refreshDocumentInfo();
    } else {
      showAlert(runStatusEl, res.error ?? 'Unknown error during generation.', 'error');
    }
  } finally {
    isRunning = false;
    btnGenerate.textContent = 'Generate Artboards';
    updateGenerateButton();
  }
});

// Init
if (isCepEnvironment()) {
  envBadge.textContent = 'Illustrator CEP';
  envBadge.className = 'badge badge-ok';
} else {
  envBadge.textContent = 'Browser Preview';
  envBadge.className = 'badge badge-muted';
}

updateLayoutFieldVisibility();
void refreshDocumentInfo();
