// Color themes for the Tile Words screen. Each player picks their own (saved on their device);
// bonus-square positions never change.

export type ThemeId = 'traditional' | 'midnight' | 'blossom' | 'ocean' | 'forest' | 'mountain'

export interface WordTheme {
  id: ThemeId
  name: string
  dark: boolean
  // page
  background: string
  surface: string
  border: string
  text: string
  textMuted: string
  accent: string
  accentText: string
  danger: string
  // board
  boardFrame: string
  square: string
  squareLine: string
  bonus: { TW: string; DW: string; TL: string; DL: string; START: string }
  bonusText: { TW: string; DW: string; TL: string; DL: string; START: string }
  // tiles
  tile: string
  tileEdge: string
  tileText: string
  tilePending: string
  pendingEdge: string
  lastMove: string
  lastMoveTile: string // fill for the tiles of the most recent word
  blankText: string
}

export const THEMES: Record<ThemeId, WordTheme> = {
  traditional: {
    id: 'traditional',
    name: 'Traditional',
    dark: false,
    background: '#F3EBDD',
    surface: '#FFFDF8',
    border: '#DDCFB6',
    text: '#2E2418',
    textMuted: '#7D6E5A',
    accent: '#2F6B4F',
    accentText: '#FFFFFF',
    danger: '#B23A2B',
    boardFrame: '#6E4F2E',
    square: '#E9DCC0',
    squareLine: '#C9B48E',
    bonus: { TW: '#C8553D', DW: '#EBB0A0', TL: '#3E6E9E', DL: '#A8C8E0', START: '#EBB0A0' },
    bonusText: { TW: '#FFFFFF', DW: '#5A2A20', TL: '#FFFFFF', DL: '#23405C', START: '#5A2A20' },
    tile: '#F1DCAA',
    tileEdge: '#C29E5C',
    tileText: '#2E2418',
    tilePending: '#FFF0C7',
    pendingEdge: '#2F6B4F',
    lastMove: '#D9772B',
    lastMoveTile: '#FFB067',
    blankText: '#2F6B4F',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    dark: true,
    background: '#0E1621',
    surface: '#172331',
    border: '#24364A',
    text: '#E6EEF5',
    textMuted: '#8AA0B5',
    accent: '#2BB38A',
    accentText: '#06231A',
    danger: '#FF7A6B',
    boardFrame: '#070C12',
    square: '#1A2836',
    squareLine: '#0E1621',
    bonus: { TW: '#14806A', DW: '#1D5A55', TL: '#2C5EA8', DL: '#1E3D63', START: '#1D5A55' },
    bonusText: { TW: '#E6FFF6', DW: '#9FE3CF', TL: '#E3EDFF', DL: '#9FC2EE', START: '#9FE3CF' },
    tile: '#D4E9F2',
    tileEdge: '#7FA5B8',
    tileText: '#0E1621',
    tilePending: '#B9F0DC',
    pendingEdge: '#2BB38A',
    lastMove: '#F2C14E',
    lastMoveTile: '#F2C14E',
    blankText: '#14806A',
  },
  blossom: {
    id: 'blossom',
    name: 'Blossom',
    dark: false,
    background: '#FBF1F6',
    surface: '#FFFFFF',
    border: '#EED3E2',
    text: '#43223B',
    textMuted: '#946C88',
    accent: '#9C3D8C',
    accentText: '#FFFFFF',
    danger: '#C2334D',
    boardFrame: '#C99BBE',
    square: '#FFF7FB',
    squareLine: '#EED3E2',
    bonus: { TW: '#7B3FA0', DW: '#F2A7CB', TL: '#A97BE0', DL: '#E3D3F7', START: '#F2A7CB' },
    bonusText: { TW: '#FFFFFF', DW: '#6B1F48', TL: '#FFFFFF', DL: '#4C2F7A', START: '#6B1F48' },
    tile: '#FFD9E8',
    tileEdge: '#D98BB0',
    tileText: '#43223B',
    tilePending: '#FFF0F6',
    pendingEdge: '#9C3D8C',
    lastMove: '#E0569B',
    lastMoveTile: '#FFD36E',
    blankText: '#9C3D8C',
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    dark: false,
    background: '#E4F3F6',
    surface: '#FFFFFF',
    border: '#BFDDE5',
    text: '#0D3346',
    textMuted: '#4F7A8C',
    accent: '#11698E',
    accentText: '#FFFFFF',
    danger: '#D1495B',
    boardFrame: '#0D4D6B',
    square: '#BFE3EC',
    squareLine: '#9CCFDC',
    bonus: { TW: '#0B3954', DW: '#2A9D8F', TL: '#E76F51', DL: '#F6E7C1', START: '#2A9D8F' },
    bonusText: { TW: '#FFFFFF', DW: '#FFFFFF', TL: '#FFFFFF', DL: '#7A5A1F', START: '#FFFFFF' },
    tile: '#F3E2BD',
    tileEdge: '#C9A66B',
    tileText: '#0D3346',
    tilePending: '#FFF6DE',
    pendingEdge: '#11698E',
    lastMove: '#E76F51',
    lastMoveTile: '#7FD8C8',
    blankText: '#11698E',
  },
  forest: {
    id: 'forest',
    name: 'Forest',
    dark: false,
    background: '#E6EDDD',
    surface: '#F9FBF4',
    border: '#C8D6B6',
    text: '#22311C',
    textMuted: '#5E7150',
    accent: '#3B6B33',
    accentText: '#FFFFFF',
    danger: '#B4432F',
    boardFrame: '#33502C',
    square: '#D3E0C2',
    squareLine: '#B4C79D',
    bonus: { TW: '#24401F', DW: '#C98B4F', TL: '#6F9440', DL: '#EADBB4', START: '#C98B4F' },
    bonusText: { TW: '#EAF2DC', DW: '#FFFFFF', TL: '#FFFFFF', DL: '#6A5226', START: '#FFFFFF' },
    tile: '#E8CF9F',
    tileEdge: '#9F7A45',
    tileText: '#2A2014',
    tilePending: '#F6E8C8',
    pendingEdge: '#3B6B33',
    lastMove: '#C2572B',
    lastMoveTile: '#F2A65A',
    blankText: '#3B6B33',
  },
  mountain: {
    id: 'mountain',
    name: 'Mountain',
    dark: false,
    background: '#E7EAF0',
    surface: '#FFFFFF',
    border: '#CBD2DD',
    text: '#1F2733',
    textMuted: '#5D6879',
    accent: '#3D5A80',
    accentText: '#FFFFFF',
    danger: '#B4432F',
    boardFrame: '#46505F',
    square: '#D9DEE6',
    squareLine: '#BCC4D0',
    bonus: { TW: '#2B3646', DW: '#8EA7C2', TL: '#C2654A', DL: '#F7F8FA', START: '#8EA7C2' },
    bonusText: { TW: '#FFFFFF', DW: '#FFFFFF', TL: '#FFFFFF', DL: '#46505F', START: '#FFFFFF' },
    tile: '#F4EFE6',
    tileEdge: '#A9B1BE',
    tileText: '#1F2733',
    tilePending: '#FFFFFF',
    pendingEdge: '#3D5A80',
    lastMove: '#E09A2D',
    lastMoveTile: '#9EC5F0',
    blankText: '#3D5A80',
  },
}

export const THEME_ORDER: ThemeId[] = ['traditional', 'midnight', 'blossom', 'ocean', 'forest', 'mountain']

/** Blend two #rrggbb colors (t = 0 gives a, 1 gives b). */
export function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((v, k) => Math.round(v + (pb[k] - v) * t).toString(16).padStart(2, '0')).join('')
}
