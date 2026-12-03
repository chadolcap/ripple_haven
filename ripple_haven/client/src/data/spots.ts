import { SPOT_CONFIG } from '../config/spotConfig';
import type { ItemCategory, SpotDef, SpotKind } from '../core/types';
import { LOOT_POOLS } from './lootPools';

/**
 * 낚시 / 채집 스팟 정의
 * - tile: 마커·상호작용 위치 / stand_tile: 운영자·도우미가 서는 위치
 * - 좌표는 data/mapLayout.ts 의 MAP_ROWS 기준 (col = 문자 인덱스, row = 줄 번호)
 * - 진행 시간·드롭 풀·해금 여부는 config/spotConfig.ts, 드롭 풀 내용은 data/lootPools.ts 에서 관리한다
 *   (드롭 풀의 weight 를 생략하면 아이템의 weight(data/items.ts)를 쓴다)
 */
type SpotPlacement = Pick<SpotDef, 'id' | 'name' | 'tile' | 'stand_tile' | 'marker_tile' | 'bobber_offset' | 'helper' | 'trees'>;

const SPOT_PLACEMENTS: SpotPlacement[] = [
  // 맵 정리: 호수를 없애면서 왼쪽 해안 「개울 어귀」로 → 다시 맵 맨 위 꼭짓점 고지대 「해안 절벽」으로 옮김
  // (절벽 위에서 바다로 낚싯줄을 드리운다). id 'pond' 는 세이브·드롭 풀 호환을 위해 그대로 둔다
  // 마커는 절벽 위 (2,1) 에 띄운다 — 물 칸 (1,1) 기준이면 낮게 그려져 (2,2) 위 마커처럼 보였다
  // 찌도 (1,1) 가운데면 (2,2) 잔디 위에 찍혀 보여서 바깥 바다(화면 왼쪽 위) 쪽으로 민다
  {
    id: 'pond',
    name: '해안 절벽',
    tile: { col: 1, row: 1 },
    stand_tile: { col: 2, row: 1 },
    marker_tile: { col: 2, row: 1 },
    bobber_offset: { col: -0.8, row: -0.45 },
    helper: 'penguin', // 알바: 곰 → 펭귄
  },
  { id: 'dock', name: '나무 부두', tile: { col: 12, row: 14 }, stand_tile: { col: 12, row: 13 }, helper: 'rabbit' }, // (15,9) → 남쪽 해안 (12,12) → 부두를 (12,12)~(12,13) 으로 옮겨 부두 끝 (12,13) 에서 (12,14) 바다로
  { id: 'beach', name: '모래 해변', tile: { col: 5, row: 13 }, stand_tile: { col: 5, row: 12 }, helper: 'fox' },
  // 꾸미기 공간 정리: 스팟은 섬 가장자리로 모으고 가운데는 꾸미기 광장으로 비운다
  { id: 'flower_bush', name: '꽃 덤불', tile: { col: 14, row: 8 }, stand_tile: { col: 13, row: 8 }, helper: 'squirrel' }, // (9,8) → 남동쪽 해안 (12,11) → 동쪽 해안 (14,8)
  { id: 'rocky_shore', name: '바위 해안', tile: { col: 2, row: 9 }, stand_tile: { col: 3, row: 9 }, helper: 'hippo' }, // 알바: 토끼 → 하마
  { id: 'pine_forest', name: '침엽수 숲', tile: { col: 14, row: 6 }, stand_tile: { col: 13, row: 6 }, helper: 'dog' }, // (10,3) → 오른쪽 숲 가장자리
  // 벌목장: 해안선 소나무 숲 안쪽의 나무 한 그루 (13,3) 를 베고 다시 자라게 한다 (예전 「벌목 터」·소나무 1~7 세이브는 id 'lumber' 로 이어짐)
  // 서는 칸 (13,4) 는 나무 앞쪽(화면 왼쪽 아래)이라 캐릭터가 가려지지 않는다. 나무는 섬 안쪽(왼쪽)으로 쓰러진다
  // (trees 에 나무를 더 넣으면 사이클마다 번갈아 벤다)
  {
    id: 'lumber',
    name: '벌목장',
    tile: { col: 13, row: 3 },
    stand_tile: { col: 13, row: 4 },
    helper: 'bear',
    trees: [{ col: 13, row: 3, sprite: 'pine_dark', scale: 1, fall: -1 }],
  },
];

/**
 * 스팟 종류별 표시 정보 — 화면 곳곳(마커·카드·도감·능력치 표)이 같은 이름·아이콘·색을 쓰도록 한곳에 모은다
 * - icon       : UI 아이콘 키 (data/icons.ts)
 * - action     : 탭했을 때 하는 일 (「탭하면 바로 ○○해요」)
 * - accent     : 마커 진행 링 색
 * - marker_lift: 마커를 타일 위로 더 띄우는 높이(줌 1 기준 px) — 벌목은 키 큰 나무 위에 띄운다
 */
export const SPOT_KIND_INFO: Record<SpotKind, { label: string; spot_label: string; icon: string; action: string; accent: string; marker_lift: number }> = {
  fishing: { label: '낚시', spot_label: '낚시 스팟', icon: 'spot_fishing', action: '캐스팅', accent: '#36a9d6', marker_lift: 0 },
  gathering: { label: '채집', spot_label: '채집 스팟', icon: 'spot_gathering', action: '채집', accent: '#5cb85c', marker_lift: 0 },
  chopping: { label: '벌목', spot_label: '벌목 스팟', icon: 'spot_chopping', action: '벌목', accent: '#c9803f', marker_lift: 46 },
};

/** 아이템 분류별 표시 이름 (도감 탭·상점 등) */
export const ITEM_CATEGORY_LABEL: Record<ItemCategory, string> = {
  fish: '어종',
  gather: '채집물',
  wood: '목재',
};

/** 배치 정보 + 설정 파일을 합쳐 SpotDef 를 만든다 (설정·드롭 풀 누락은 시작 시 바로 알 수 있게 오류) */
function BuildSpotDef(p: SpotPlacement): SpotDef {
  const cfg = SPOT_CONFIG[p.id];
  if (!cfg) {
    throw new Error(`[spots] config/spotConfig.ts 에 '${p.id}' 설정이 없습니다`);
  }
  const pool = LOOT_POOLS[cfg.loot_pool_id];
  if (!pool || pool.length === 0) {
    throw new Error(`[spots] '${p.id}' 의 드롭 풀 '${cfg.loot_pool_id}' 이(가) data/lootPools.ts 에 없습니다`);
  }
  return {
    ...p,
    kind: cfg.spot_type,
    base_duration: cfg.base_duration,
    loot_pool_id: cfg.loot_pool_id,
    loot_table: pool,
    is_unlocked: cfg.is_unlocked,
    unlock_cost: cfg.is_unlocked ? 0 : cfg.unlock_cost,
  };
}

export const SPOT_DEFS: SpotDef[] = SPOT_PLACEMENTS.map(BuildSpotDef);

export const SPOT_MAP: Record<string, SpotDef> = Object.fromEntries(SPOT_DEFS.map((def) => [def.id, def]));
