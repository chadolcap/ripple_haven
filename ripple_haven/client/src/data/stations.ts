import type { ItemCategory, ShopType, TilePos } from '../core/types';

/**
 * 맵 위 상점 — 생선가게(고양이 주인)와 잡화점(너구리 주인) (12차)
 * - category      : 이 상점이 사들이는 아이템 분류 (생선가게 = 어종, 잡화점 = 채집물)
 * - origin + size : 건물이 차지하는 칸 (꾸미기·이동 불가). 앞면은 +row 쪽(화면 왼쪽 아래)이 손님을 향한다
 * - flip          : true 면 그림을 좌우로 뒤집어 앞면이 +col 쪽(화면 오른쪽 아래)을 향한다. 이때 size 는 w↔h 를 바꿔 적는다
 *                   (꾸미기 데코의 회전 1 과 같은 방식 — 아이소메트릭에서 좌우 반전 = col·row 축 교환)
 * - npc           : 카운터 뒤에 서 있는 주인의 월드 좌표 (건물 그림 뒤판과 앞판 사이에 그린다)
 * - approach      : 상점을 탭했을 때 운영자가 걸어가 서는 칸
 * - marker_dx     : 마커 가로 위치 보정(보드 px) — 뒤쪽 스팟 마커와 겹치지 않게
 * - 그림: props/{sprite}_back.png · props/{sprite}_front.png, 주인: characters/{npc_species}_{pose}.png
 * 좌표는 data/mapLayout.ts 의 MAP_ROWS 기준
 */
export interface StationDef {
  id: ShopType;
  name: string;
  npc_name: string;
  npc_species: 'raccoon' | 'cat';
  npc_icon: string; // 모달 주인 얼굴 (icons/ui/{npc_icon}.png)
  icon: string; // 마커 아이콘 (icons/ui/{icon}.png)
  category: ItemCategory; // 대표 품목 분류 (실제로 사는 품목은 ShopForCategory 가 정한다)
  category_label: string; // 취급 품목 이름 (어종 / 채집물·목재)
  accent: string; // 마커·모달 강조색
  sprite: string;
  origin: TilePos;
  size: { w: number; h: number };
  flip: boolean;
  npc: { x: number; y: number };
  npc_lift: number; // 주인을 화면에서 올려 그리는 높이(px) — 카운터에 가려지지 않게 (2026-12-04 직접 그린 상점 그림)
  approach: TilePos;
  marker_dx: number;
}

export const STATION_DEFS: StationDef[] = [
  {
    id: 'fish',
    name: '생선가게',
    npc_name: '고양이 주인 미코',
    npc_species: 'cat',
    npc_icon: 'cat_owner',
    icon: 'fish_shop',
    category: 'fish',
    category_label: '어종',
    accent: '#3d8fd6',
    sprite: 'fish_shop',
    // 2026-12-04: 1×2 → 1×1 칸 (2,7). 손님 쪽 (3,7) 은 그대로. 비운 (2,6) 은 꾸미기에 쓸 수 있다 (잡화점은 한 칸 띄운 (2,5))
    origin: { col: 2, row: 7 }, // 섬 가운데를 바라보도록 뒤집음 (이전: 1×2 칸 (2,6)~(2,7))
    size: { w: 1, h: 1 },
    flip: true,
    npc: { x: 2.4, y: 7.55 }, // 칸 중심 (2.5, 7.5) 에서 카운터 뒤쪽
    npc_lift: 16,
    approach: { col: 3, row: 7 },
    marker_dx: -26, // 오른쪽 위 스팟 마커와 겹치지 않게 왼쪽으로
  },
  {
    id: 'general',
    name: '잡화점',
    npc_name: '너구리 주인 라루',
    npc_species: 'raccoon',
    npc_icon: 'raccoon',
    icon: 'general_store',
    category: 'gather',
    category_label: '채집물·목재', // 벌목 목재도 잡화점이 산다 (ShopForCategory)
    accent: '#e0843f',
    sprite: 'general_store',
    // 12차: 꽃 화단이 있던 (7,3)~(8,3) → 맵 정리: 뒤쪽이 갈 수도 쓸 수도 없는 칸이라 위쪽 해안선 (7,1)~(8,1)에 붙임
    // 2026-12-04: 2×1 → 1×1 칸 (7,1) → 생선가게 뒤 (2,5) 로 옮김. 생선가게처럼 뒤집어 섬 가운데를 바라본다
    // (2,6) 에 붙여 두면 앞쪽 생선가게 차양이 주인을 가려서 한 칸 띄웠다
    origin: { col: 2, row: 5 }, // (이전: (2,6) → (7,1), 그 전 (7,1)~(8,1))
    size: { w: 1, h: 1 },
    flip: true,
    npc: { x: 2.4, y: 5.55 }, // 칸 중심 (2.5, 5.5) 에서 카운터 뒤쪽 (생선가게와 같은 방향)
    npc_lift: 16,
    approach: { col: 3, row: 5 }, // 생선가게 손님 칸 (3,7) 에서 두 칸 위
    marker_dx: 24, // 앞(왼쪽 아래) 생선가게 마커와 떨어지게 오른쪽으로
  },
];

export const STATION_MAP: Record<ShopType, StationDef> = Object.fromEntries(STATION_DEFS.map((d) => [d.id, d])) as Record<ShopType, StationDef>;

export const SHOP_TYPES: ShopType[] = STATION_DEFS.map((d) => d.id);

/** 아이템 분류 → 그 아이템을 사들이는 상점 */
export function ShopForCategory(category: ItemCategory): ShopType {
  return category === 'fish' ? 'fish' : 'general';
}

/** 건물 칸 (footprint) — 꾸미기·운영자 이동이 막히는 칸 */
export function GetStationTiles(def: StationDef): TilePos[] {
  const out: TilePos[] = [];
  for (let r = 0; r < def.size.h; r++) {
    for (let c = 0; c < def.size.w; c++) {
      out.push({ col: def.origin.col + c, row: def.origin.row + r });
    }
  }
  return out;
}

/** 타일이 어느 상점 건물에 속하는지 */
export function FindStationAtTile(pos: TilePos): ShopType | null {
  for (const def of STATION_DEFS) {
    if (GetStationTiles(def).some((t) => t.col === pos.col && t.row === pos.row)) {
      return def.id;
    }
  }
  return null;
}

/** 건물 footprint 중심 (스프라이트 기준점·깊이 정렬 기준) */
export function GetStationCenter(def: StationDef): { x: number; y: number } {
  return { x: def.origin.col + def.size.w / 2, y: def.origin.row + def.size.h / 2 };
}

/** 주인 대사 — 열 때 / 팔았을 때 / 팔 것이 없을 때 / 이벤트 중 무작위로 하나 */
export const NPC_LINES: Record<ShopType, { greet: string[]; done: string[]; empty: string[]; event: string[] }> = {
  fish: {
    greet: ['어서 오세요냥! 싱싱한 생선 있나요?', '오늘 잡은 물고기, 제값에 사 드려요냥.', '부두 쪽 물고기가 요즘 인기예요냥.'],
    done: ['좋은 생선이네요냥! 또 와요.', '얼음 위에 예쁘게 올려 둘게요냥.', '덕분에 오늘 장사 잘되겠어요냥.'],
    empty: ['가방에 생선이 없네요냥. 낚시 다녀와요!', '물고기를 잡으면 언제든 와요냥.'],
    event: ['지금은 고가 매입 시간이에요냥! 얼른 팔아요!', '이벤트 타임! 평소보다 비싸게 사요냥.'],
  },
  general: {
    greet: ['어서 와요! 숲에서 뭘 주워 왔어요?', '꽃이든 조개든 다 사 드려요.', '가방이 묵직해 보이는데요?'],
    done: ['좋은 거래였어요! 또 와요~', '이건 진열대 맨 앞에 둬야겠네요!', '손님들이 좋아하겠어요.'],
    empty: ['팔 채집물이 없네요. 꽃 덤불에 다녀와요!', '채집물이 생기면 언제든 와요.'],
    event: ['지금은 고가 매입 시간이에요! 놓치지 마요!', '이벤트 타임이라 두 배로 쳐 드려요!'],
  },
};
