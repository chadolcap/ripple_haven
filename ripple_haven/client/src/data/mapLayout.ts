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
  '~~hhhhggggggg~~~', // 1  ((2,1) 맨 위 꼭짓점을 고지대로 메워 「해안 절벽」 낚시터로)
  '~~hhhhgggggggg~~', // 2
  '~-hhhhggggggggg~', // 3
  '~-gggggggggggggg~', // 4  (맵 정리: 위쪽 호수를 잔디로 — 섬 둘레가 모두 낚시터라 호수는 공간만 차지했다)
  '~-gggggggggggggg~', // 5
  '~-ggggggggggggg~', // 6
  '~-gggggggggggg-~', // 7
  '~-.gggggggggggg~', // 8
  '~-..gggggggggg-~', // 9  (나무 부두 (14,9)~(15,9) → 아래 해안 (11,12)~(12,12) 로 옮김)
  '~--...gggggggg-~', // 10
  '~~--....ggggg-~~', // 11
  '~~~--......dd~~~', // 12 (나무 부두: 모래 (10,12) 에서 바다 쪽으로 2칸)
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
 * - blocks_decor: true 면 그 칸에 꾸미기를 놓을 수 없다 (모닥불·해안 소나무·통나무 더미 등 큰 소품)
 *   기본(false)은 「비켜나는 장식」 — 꾸미기를 막지 않고, 그 칸에 꾸미기가 놓이면 그리지 않는다 (회수하면 다시 보임)
 */
export interface PropDef {
  sprite: string;
  col: number;
  row: number;
  scale?: number;
  depth_bias?: number;
  blocks_decor?: boolean;
}

/** 정적 소품 배치 (2주차 꾸미기 시스템과는 별개인 기본 지형 장식) */
export const MAP_PROPS: PropDef[] = [
  // 고지대 (맵 정리: 호수와 함께 폭포 제거 / (2,2) 소나무는 해안 절벽 낚시 모습을 가려서 제거, (4,1) 소나무는 오른쪽 숲으로)
  { sprite: 'mushroom_red', col: 5, row: 2 },
  { sprite: 'flower_yellow', col: 4, row: 2 },
  { sprite: 'rock', col: 5, row: 3, scale: 0.7 },
  { sprite: 'flower_pink', col: 2, row: 3 },

  // 침엽수 숲: 해안선 소나무 7그루 (풍경 — 벌목은 안쪽 줄 「벌목장」 나무 2그루에서, data/spots.ts)
  { sprite: 'pine_dark', col: 6, row: 1, scale: 1.05, blocks_decor: true },
  { sprite: 'pine_light', col: 11, row: 1, scale: 1.05, blocks_decor: true },
  { sprite: 'pine_dark', col: 12, row: 1, scale: 1.1, blocks_decor: true },
  { sprite: 'pine_light', col: 12, row: 2, scale: 0.95, blocks_decor: true },
  { sprite: 'pine_light', col: 13, row: 2, blocks_decor: true },
  { sprite: 'pine_dark', col: 14, row: 3, scale: 1.05, blocks_decor: true },
  { sprite: 'pine_light', col: 15, row: 4, scale: 0.95, blocks_decor: true },
  // 침엽수 숲 채집 스팟 (꾸미기 공간 정리: 가운데 (10,3) → 오른쪽 숲 가장자리 (14,6))
  { sprite: 'mushroom_orange', col: 14, row: 6, scale: 1.1 },
  { sprite: 'bush', col: 6, row: 3, scale: 0.8 },

  // 캠프장 (맵 정리: 처음부터 있던 텐트 3개 제거 — 그 자리는 꾸미기로 채운다)
  { sprite: 'campfire', col: 8, row: 6, blocks_decor: true }, // 캠프장 랜드마크 — 고정 (그루터기·양동이는 비켜나는 장식)
  { sprite: 'stump', col: 7, row: 6 },
  { sprite: 'bucket', col: 5, row: 7 },

  // 꽃 덤불 스팟 (꾸미기 공간 정리: 가운데 (9,8) → 남동쪽 해안 가장자리 (12,11) → 동쪽 해안 (14,8)). 주변 꽃은 비켜나는 장식으로 남김
  { sprite: 'bush_flower', col: 14, row: 8 },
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
  { sprite: 'rock', col: 2, row: 5, scale: 0.8 }, // (2,4) 작은 바위는 맵 정리 때 개울 어귀(현 해안 절벽) 스팟 자리로 치움
  { sprite: 'shell_pink', col: 2, row: 9 },
  { sprite: 'shell_pink', col: 4, row: 11 },
  { sprite: 'shell_peach', col: 6, row: 11 },
  { sprite: 'starfish', col: 7, row: 12 },
];
