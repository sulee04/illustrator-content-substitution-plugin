export const en = {
  appTitle: 'Content Substitution',
  btnRefresh: 'Refresh',
  btnSubstitute: 'Substitute',
  btnSubstituting: 'Working...',
  btnChooseFile: 'Choose .xlsx / .csv',

  labelDocument: 'Document',
  labelArtboard: 'Artboard',
  labelPlaceholders: 'Detected',
  none: 'None',
  noneFound: 'None on active artboard',
  noFileSelected: 'No file selected',

  sectionSpreadsheet: 'Spreadsheet',
  labelSheet: 'Sheet',
  sectionPreview: 'Preview',
  sectionLayout: 'Artboard Layout',

  rowCountSuffix: '{count} rows',
  matchedSummary: '{matched}/{total} matched',
  columnCountSummary: '{count} cols',
  moreRows: '...and {count} more rows',
  badgeData: '@data',
  badgeExpr: 'expr',
  badgeMatched: 'match',
  badgeArtboardId: 'artboard',
  svgTitle: 'SVG output',

  labelArrangement: 'Arrangement',
  modeGridRow: 'Grid by Row',
  modeGridCol: 'Grid by Column',
  modeSingleRow: 'Single Row',
  modeSingleCol: 'Single Column',
  labelColumns: 'Columns',
  labelRows: 'Rows',
  labelSpacingX: 'Gap X (pt)',
  labelSpacingY: 'Gap Y (pt)',
  labelKeepTemplate: 'Keep original template artboard',

  progressEvaluating: 'Evaluating expressions ({done}/{total})...',
  progressSubstituting: 'Substituting artboard ({done}/{total})...',
  progressFinalizing: 'Finalizing artboards...',

  errBrowserPreview: 'Browser preview mode (outside Adobe Illustrator).',
  errCannotRunOutside: 'Cannot substitute outside Adobe Illustrator.',
  errExprErrorsHeader: '{count} expression error(s). Fix before substituting:',
  errUnknown: 'Unknown error during substitution.',
  statusSuccess: 'Created {artboards} artboard(s), replaced {replaced} item(s).',
  statusWarningsHeader: 'Warnings:',
  defaultArtboardName: 'Row {index}',
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;
