import type { Messages } from './en';

export const ko: Messages = {
  appTitle: '콘텐츠 치환',
  btnRefresh: '새로고침',
  btnSubstitute: '치환',
  btnSubstituting: '진행 중...',
  btnChooseFile: '.xlsx / .csv 선택',

  labelDocument: '문서',
  labelArtboard: '대지',
  labelPlaceholders: '감지됨',
  none: '없음',
  noneFound: '활성 대지에 없음',
  noFileSelected: '선택된 파일 없음',

  sectionSpreadsheet: '스프레드시트',
  labelSheet: '시트',
  sectionPreview: '미리보기',
  sectionLayout: '대지 배열',

  rowCountSuffix: '{count}행',
  matchedSummary: '{matched}/{total} 일치',
  columnCountSummary: '{count}열',
  moreRows: '...외 {count}행 더 있음',
  badgeData: '@data',
  badgeExpr: '수식',
  badgeMatched: '일치',
  badgeArtboardId: '대지명',
  svgTitle: 'SVG 출력',

  labelArrangement: '배열 방식',
  modeGridRow: '행 기준 격자',
  modeGridCol: '열 기준 격자',
  modeSingleRow: '단일 행',
  modeSingleCol: '단일 열',
  labelColumns: '열 수',
  labelRows: '행 수',
  labelSpacingX: '가로 간격 (pt)',
  labelSpacingY: '세로 간격 (pt)',
  labelKeepTemplate: '원본 템플릿 대지 유지',

  progressEvaluating: '수식 계산 중 ({done}/{total})...',
  progressSubstituting: '대지 치환 중 ({done}/{total})...',
  progressFinalizing: '대지 마무리 중...',

  errBrowserPreview: '브라우저 미리보기 모드 (Adobe Illustrator 외부).',
  errCannotRunOutside: 'Adobe Illustrator 외부에서는 치환을 실행할 수 없습니다.',
  errExprErrorsHeader: '수식 오류 {count}건. 실행 전에 수정해 주세요:',
  errUnknown: '치환 중 알 수 없는 오류가 발생했습니다.',
  statusSuccess: '대지 {artboards}개 생성, 항목 {replaced}개 치환 완료.',
  statusWarningsHeader: '경고:',
  defaultArtboardName: '행 {index}',
};
