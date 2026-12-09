/**
 * 핵심 데이터 스키마
 * - *Def  : 정적 데이터(밸런스 파일에서 정의, 저장하지 않음)
 * - *State: 런타임/세이브 데이터
 */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemCategory = 'fish' | 'gather' | 'wood'; // wood = 벌목으로 얻는 목재 (잡화점에서 판매)
export type SpotKind = 'fishing' | 'gathering' | 'chopping'; // chopping = 벌목 (나무 베기)
export type HelperSpecies = 'bear' | 'rabbit' | 'squirrel' | 'fox' | 'dog' | 'penguin' | 'hippo';
// 2026-12-08: 도구 손질(tool) → 낚싯대·채집망·도끼(rod·net·axe), 흥정 솜씨(value) → 생선가게·잡화점 흥정(haggle_fish·haggle_general) 으로 분리
export type UpgradeId = 'rod' | 'net' | 'axe' | 'haggle_fish' | 'haggle_general' | 'auto' | 'rest' | 'bag';

/**
 * 보너스 종류: speed = 소요 시간 감소, value = 판매 가치 증가, luck = 희귀 이상 등급 가중치 증가,
 *             offline = 오프라인 보상 인정 시간 +N시간 (값 단위가 '시간')
 */
export type BonusType = 'speed' | 'value' | 'luck' | 'offline';
/** 보너스 적용 대상 스팟 종류 */
export type BonusTarget = 'all' | SpotKind;

export interface TilePos {
  col: number;
  row: number;
}

/** 도감 아이템 (어종 / 채집물 / 목재) */
export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  spot_type: SpotKind; // 얻을 수 있는 스팟 종류
  rarity: Rarity;
  base_value: number; // 기본 판매 가치(골드)
  weight: number; // 기본 출현 가중치 (드롭 풀에서 weight 를 생략하면 이 값 사용)
  icon: string; // PNG 생성용 원본 이모지
  icon_key: string; // 아이콘 PNG 이름 (icons/items/{icon_key}.png)
  color: string; // 도감 카드 배경 강조색
  description: string;
}

/** 벌목장 나무 — fall: 쓰러지는 화면 방향 (-1 = 왼쪽, 1 = 오른쪽) */
export interface ChopTreeDef {
  col: number;
  row: number;
  sprite: string;
  scale: number;
  fall: 1 | -1;
}

export interface LootEntry {
  item_id: string;
  weight?: number; // 스팟별 가중치. 생략하면 ItemDef.weight
}

/** 낚시/채집/벌목 스팟 */
export interface SpotDef {
  id: string;
  name: string;
  kind: SpotKind;
  tile: TilePos; // 상호작용·마커 위치 (낚시는 찌가 떨어지는 물 타일)
  stand_tile: TilePos; // 운영자·도우미가 서는 타일
  marker_tile?: TilePos; // 마커(이모티콘)를 띄울 타일 — 생략하면 tile. 낮은 물 칸 마커가 앞쪽 높은 칸 위에 떠 보일 때 지정
  bobber_offset?: { col: number; row: number }; // 찌 위치 보정(칸 단위, tile 가운데 기준) — 찌가 앞쪽 땅과 겹쳐 보일 때 바다 쪽으로 민다
  base_duration: number; // 1회 소요 시간(초)
  loot_pool_id: string; // 드롭 풀 id (data/lootPools.ts)
  loot_table: LootEntry[]; // loot_pool_id 로 연결된 드롭 풀
  is_unlocked: boolean; // 처음부터 열려 있는지
  unlock_cost: number; // 해금 비용 (is_unlocked 면 0)
  helper: HelperSpecies; // 자동 슬롯 배정 시 등장하는 동물 도우미
  trees?: ChopTreeDef[]; // 벌목장: 번갈아 베는 나무들 (renderer 가 흔들림·쓰러짐·다시 자람까지 그린다)
}

/** 업그레이드 */
export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  base_cost: number;
  cost_growth: number; // 레벨당 비용 배율
  cost_accel?: number; // 고레벨 가속 — 비용에 (1 + cost_accel × 레벨²) 를 더 곱한다 (없으면 0 = 가속 없음)
  max_level: number;
}

/** 꾸미기 데코/시설 — 화면 그림은 props/decor_{id}.png */
export interface DecorDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  footprint: { w: number; h: number }; // rotation 0 기준 (w = col 방향, h = row 방향)
  bonus_type: BonusType;
  bonus_value: number; // 예: 0.05 = 5%
  bonus_target: BonusTarget;
  extra_bonuses?: { type: BonusType; value: number }[]; // 보너스가 여러 개인 데코(주인공 석상)의 추가 보너스 — 대상은 bonus_target 과 같다
  peddler?: boolean; // true = 거북이 보부상만 파는 장식 전용 꾸미기 (보너스 없음, bonus_value 0)
  front_only?: boolean; // true = _back 그림 없이 앞면 1장으로 4방향 (0·2: 앞면, 1·3: 앞면 좌우 반전) — 앞뒤가 같은 일자 울타리
  four_sprites?: boolean; // true = 회전 4방향을 각각 다른 그림으로 쓴다 (0: 앞면, 1: _r1, 2: _back, 3: _r1 좌우 반전) — 모서리 울타리처럼 앞·뒤를 반전으로 만들 수 없는 모양
  side_back?: boolean; // true = 앞·뒤 모양이 같아 _back 그림을 「옆으로 돌린 모양」으로 쓴다 (0·2: 앞면, 1·3: _back, 좌우 반전 없음)
}

/** 맵에 배치된 데코. (col,row) = footprint 의 가장 위쪽(최소 col,row) 타일 */
export interface PlacedDecor {
  uid: string;
  decor_id: string;
  col: number;
  row: number;
  rotation: 0 | 1 | 2 | 3; // 90° 단위. 홀수면 footprint w↔h 교환 + 스프라이트 좌우 반전
}

/** 도감 기록 */
export interface AlmanacEntry {
  discovered: boolean;
  count: number; // 누적 획득 수
  first_acquired_at: number; // 최초 획득 시각(ms), 미발견이면 0
  last_acquired_at: number; // 최근 획득 시각(ms) (v4)
  seen: boolean; // 도감에서 확인했는지 — false 면 NEW 배지 (v4)
}

/** 도감 수집 마일스톤 — 수집률이 ratio 이상이면 「수령 가능」, 수령하면 보너스가 영구 적용된다 (v5) */
export interface AlmanacMilestone {
  id: string;
  name: string;
  category: ItemCategory | 'all'; // 수집률 계산 범위
  ratio: number; // 0~1
  bonus_type: BonusType;
  bonus_value: number;
  bonus_target: BonusTarget;
}

/** 테마 세트 — items 를 모두 발견하면 「수령 가능」, 수령하면 보너스가 영구 적용된다 */
export interface AlmanacSet {
  id: string;
  name: string;
  theme: string; // 표시용 테마 이름 (해변·숲·바위 …)
  items: string[]; // 세트 구성 아이템 id
  bonus_type: BonusType;
  bonus_value: number;
  bonus_target: BonusTarget;
}

export type SpotPhase = 'IDLE' | 'WORKING' | 'COLLECTED';

/**
 * 스팟 진행 상태 — 진행도는 매 프레임 deltaTime 을 elapsed / wait 에 누적한다.
 * (자리를 비운 시간은 오프라인 정산 / 짧은 보충으로 채운다. started_at·ready_at 은 기록용)
 */
export interface SpotState {
  id: string;
  unlocked: boolean;
  phase: SpotPhase;
  started_at: number; // WORKING 시작 시각(ms, 기록용)
  duration: number; // 이번 회차 소요 시간(초)
  elapsed: number; // WORKING 누적 진행 시간(초)
  ready_at: number; // COLLECTED 진입 시각(ms, 기록용)
  wait: number; // COLLECTED 이후 누적 대기 시간(초) — 자동 수령 판정용
  pending_item_id: string | null; // 수령 대기 중인 획득물
  auto: boolean; // 자동 도우미 배정 여부
}

// ── 가방 · 생선가게 · 잡화점 (v6 가방, v7 상점 2곳) ──

/** 상점 종류 — 생선가게(어종 매입) / 잡화점(채집물 매입). 이벤트 스케줄의 shopType 과 같은 값 */
export type ShopType = 'fish' | 'general';

/** 상점별 누적 판매 기록 */
export interface ShopRecord {
  total_sales: number; // 이 상점에서 번 골드 합계 (가방이 넘쳐 바로 판 것 포함)
  items_sold: number; // 판매한 아이템 수 합계
  sold_by_item: Record<string, number>; // 아이템별 판매 수
  last_sold_at: number; // 마지막 판매 시각(ms)
  event_sales: number; // 그중 이벤트 타임에 번 골드
}

/** 오늘의 상점 이벤트 알림 확인 기록 */
export interface EventNoticeState {
  seen_date: string; // 마지막으로 알림을 확인한 날짜 (기기 현지 'YYYY-MM-DD', 없으면 '')
}

/** LocalStorage 세이브 데이터 */
/** 동물 도우미 한 마리의 상태 (v8) */
export interface HelperState {
  work_left_sec: number; // 남은 일하는 시간(초). 0 이면 잠든 상태
  started: boolean; // 처음 일을 시작했는지 (처음 시작할 때 기본 일하는 시간을 한 번 받는다)
  fed_count: number; // 먹이를 먹은 횟수 (나중에 친밀도 등에 쓰려고 기록만 한다)
}

/** 보부상이 파는 먹이 (data/feeds.ts) */
export interface FeedDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  work_sec: number; // 먹이면 받는 일하는 시간(초)
  icon: string; // UI 아이콘 키 (icons/ui/{icon}.png)
}

export interface SaveState {
  version: number;
  gold: number;
  total_earned: number;
  almanac: Record<string, AlmanacEntry>; // 아이템별 도감 기록 (v2, 구 items/discovered 통합)
  upgrades: Record<UpgradeId, number>;
  spots: Record<string, SpotState>;
  placed_decorations: PlacedDecor[]; // 배치된 데코 (v2, 구 decor)
  decor_inventory: Record<string, number>; // 보관함: 데코별 미배치 보유 수
  pending_offline: OfflineReport | null; // 아직 「받기」 하지 않은 오프라인 보상 (v3)
  claimed_rewards: Record<string, number>; // 수령한 도감 보상(마일스톤·세트) id → 수령 시각(ms) (v5)
  // v6·v7 — 저장 키 이름은 기획 문서의 이름을 그대로 쓴다
  inventory: Record<string, number>; // 가방 재고: 아이템 id → 수량
  bagCapacity: number; // 가방 최대 수량 (「큰 가방」 레벨로 다시 계산해 저장)
  shopState: Record<ShopType, ShopRecord>; // 상점별 판매 기록 (v7, 구 npcShopState)
  eventNotice: EventNoticeState; // 오늘의 상점 이벤트 알림 확인 여부 (v7)
  // v8 — 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
  helpers: Record<HelperSpecies, HelperState>; // 동물별 일하는 시간 (스팟이 아니라 동물에 붙는다)
  spot_helpers: Record<string, HelperSpecies>; // 스팟 → 일하는 동물 배정표 (나중에 동물을 골라 배치할 수 있게 미리 분리)
  feed_storage: Record<string, number>; // 먹이 보관함: 아이템 id 또는 보부상 사료 id → 수량 (가방과 따로)
  legend_pity: Record<string, number>; // 전설 천장 (2026-12-07): 스팟 id → 도감에 없는 전설을 못 얻고 굴린 횟수 (없으면 0)
  created_at: number;
  last_saved_at: number;
}

/**
 * 오프라인 보상 요약 — 계산 시점에 세이브의 pending_offline 에 보관되고, 「받기」 할 때 지급된다.
 * 여러 번 자리를 비웠다가 받지 않고 돌아오면 합산된다.
 * v6: 아이템은 「받기」 할 때 가방으로 들어가고(넘치면 평소 단가 50%로 판매). gold 는 v7 부터 항상 0
 *     (스시 식당 자동 판매 수익이 있던 자리 — 구 세이브 호환을 위해 필드는 남긴다)
 */
export interface OfflineReport {
  elapsed_sec: number; // 실제 경과 (합산)
  capped_sec: number; // 상한 적용 후 (합산)
  effective_sec: number; // 효율 적용 후 (합산)
  cap_hours: number; // 계산 당시 상한(시간)
  gold: number; // 받기 때 지급할 골드 (v7 부터 0)
  items: Record<string, number>; // 아이템별 개수 (받기 때 가방으로)
  item_gold: Record<string, number>; // 아이템별 예상 판매가 합 (계산 당시 배율 적용, 표시용)
  cycles: number;
  spot_count: number; // 오프라인 동안 일한 자동 스팟 수
  computed_at: number; // 마지막 계산 시각(ms)
}
