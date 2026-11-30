/**
 * 섬 타일 맵 레이아웃
 * 문자 범례:
 *   ~ 깊은 바다   - 얕은 물   . 모래   g 잔디   h 고지대(절벽 위 잔디)   p 연못   d 부두
 * 각 문자열이 한 row, 문자 인덱스가 col 이다. (모든 줄의 길이는 같아야 함)
 *
 * 화면 방향 참고: (0,0)=화면 위쪽 꼭짓점, col 증가 = 오른쪽 아래, row 증가 = 왼쪽 아래
 */
export type TileType = '~' | '-' | '.' | 'g' | 'h' | 'p' | 'd';

export const MAP_ROWS: string[] = [
  '~~~~~~~~~~~~~~~~', // 0
  '~~~hhhggggggg~~~', // 1
  '~~hhhhgggggggg~~', // 2
  '~-hhhhggggggggg~', // 3
  '~-gpppggggggggg~', // 4
  '~-gpppggggggggg~', // 5
  '~-ggggggggggggg~', // 6
  '~-gggggggggggg-~', // 7
  '~-.gggggggggggg~', // 8
  '~-..ggggggggggdd', // 9
  '~--...gggggggg-~', // 10
  '~~--....ggggg-~~', // 11
  '~~~--......--~~~', // 12
  '~~~~~------~~~~~', // 13
  '~~~~~~~~~~~~~~~~', // 14
  '~~~~~~~~~~~~~~~~', // 15
];

/** 타일 종류별 높이(z). 물은 지면보다 낮게 그려 섬의 단면(디오라마) 느낌을 준다 */
export const TILE_Z: Record<TileType, number> = {
  '~': -0.6,
  '-': -0.6,
  d: -0.6,
  p: -0.45,
  '.': -0.15,
  g: 0,
  h: 1,
};

/** 부두 상판 높이 */
export const DOCK_Z = -0.2;

/**
 * 소품 정의
 * - sprite: public/assets/sprites.json 의 스프라이트 id (= PNG 파일명)
 *   특수 id: 'campfire' (campfire_base + campfire_flame 흔들림), 'waterfall' (waterfall_0~5 프레임 애니메이션)
 *   'flower_' 로 시작하면 바람에 살랑이는 연출이 붙는다
 */
export interface PropDef {
  sprite: string;
  col: number;
  row: number;
  scale?: number;
  depth_bias?: number;
}

/** 정적 소품 배치 (2주차 꾸미기 시스템과는 별개인 기본 지형 장식) */
export const MAP_PROPS: PropDef[] = [
  // 고지대 + 폭포
  { sprite: 'waterfall', col: 3, row: 3, depth_bias: -0.4 },
  { sprite: 'pine_light', col: 2, row: 2, scale: 0.9 },
  { sprite: 'pine_dark', col: 4, row: 1, scale: 0.95 },
  { sprite: 'mushroom_red', col: 5, row: 2 },
  { sprite: 'flower_yellow', col: 4, row: 2 },
  { sprite: 'rock', col: 5, row: 3, scale: 0.7 },
  { sprite: 'flower_pink', col: 2, row: 3 },

  // 침엽수 숲 (화면 오른쪽 위 가장자리)
  { sprite: 'pine_light', col: 6, row: 1 },
  { sprite: 'pine_dark', col: 8, row: 1, scale: 1.1 },
  { sprite: 'pine_light', col: 10, row: 1, scale: 1.05 },
  { sprite: 'pine_dark', col: 12, row: 1 },
  { sprite: 'pine_dark', col: 7, row: 2, scale: 0.95 },
  { sprite: 'pine_light', col: 9, row: 2 },
  { sprite: 'pine_dark', col: 11, row: 2, scale: 1.1 },
  { sprite: 'pine_light', col: 13, row: 2, scale: 0.95 },
  { sprite: 'pine_light', col: 12, row: 3, scale: 0.85 },
  { sprite: 'pine_dark', col: 14, row: 3 },
  { sprite: 'pine_dark', col: 14, row: 5, scale: 0.9 },
  { sprite: 'mushroom_orange', col: 10, row: 3, scale: 1.1 },
  { sprite: 'mushroom_red', col: 13, row: 4 },
  { sprite: 'mushroom_red', col: 14, row: 6, scale: 0.8 },
  { sprite: 'bush', col: 6, row: 3, scale: 0.8 },

  // 캠프장
  { sprite: 'tent_orange', col: 9, row: 5 },
  { sprite: 'tent_blue', col: 11, row: 5 },
  { sprite: 'tent_yellow', col: 12, row: 7 },
  { sprite: 'campfire', col: 8, row: 6 },
  { sprite: 'stump', col: 7, row: 6 },
  { sprite: 'bucket', col: 5, row: 7 },

  // 꽃 덤불 스팟 주변
  { sprite: 'bush_flower', col: 9, row: 8 },
  { sprite: 'flower_pink', col: 10, row: 9 },
  { sprite: 'flower_purple', col: 12, row: 9 },
  { sprite: 'flower_yellow', col: 6, row: 8 },
  { sprite: 'flower_red', col: 13, row: 7 },
  { sprite: 'flower_pink', col: 5, row: 9 },
  { sprite: 'flower_yellow', col: 10, row: 10 },
  { sprite: 'bush', col: 13, row: 9, scale: 0.75 },

  // 바위 해안 / 모래사장
  { sprite: 'rock', col: 2, row: 8, scale: 1.2 },
  { sprite: 'rock', col: 1, row: 10, scale: 1.0 },
  { sprite: 'rock', col: 3, row: 10, scale: 0.6 },
  { sprite: 'rock', col: 2, row: 5, scale: 0.8 },
  { sprite: 'rock', col: 2, row: 4, scale: 0.55 },
  { sprite: 'shell_pink', col: 2, row: 9 },
  { sprite: 'shell_pink', col: 4, row: 11 },
  { sprite: 'shell_peach', col: 6, row: 11 },
  { sprite: 'starfish', col: 7, row: 12 },
];
