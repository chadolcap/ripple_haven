import type { LootEntry, Rarity } from '../core/types';

/**
 * 밸런스 설정 — 성장 속도·비용·확률 등 「게임 진행 속도」를 정하는 모든 수치를 이 파일에 모은다.
 *
 * - 데이터 파일(data/*, config/spotConfig.ts, config/gameConfig.ts)은 이름·설명·배치 같은 내용만 두고
 *   숫자는 여기서 가져간다. 수치를 바꿀 때는 이 파일만 고치면 된다.
 * - 바꾼 뒤에는 `npm run simulate` 로 성장 곡선을 확인한다 (조정 근거·목표 표: docs/BALANCE.md)
 * - 개발용 배속·골드 지급은 config/debugConfig.ts (프로덕션 빌드에서는 꺼짐)
 */

// ── 스팟 ──

export interface SpotBalance {
  duration: number; // 1회 기본 소요 시간(초) — 업그레이드·꾸미기·도감 보너스가 곱해진다
  unlock_cost: number; // 해금 비용(골드). 0 = 처음부터 열림
}

/**
 * 처음에는 나무 부두(dock)·꽃 덤불 2곳만 열고, 해금 비용을 단계적으로 올려 「새 스팟 = 새 도감 아이템」 목표를 만든다.
 * 늦게 열리는 스팟일수록 오래 걸리지만 희귀 이상 비중이 높아 1회 가치가 크다.
 */
export const SPOT_BALANCE: Record<string, SpotBalance> = {
  pond: { duration: 14, unlock_cost: 600 }, // 해안 절벽 — 시작 낚시터를 나무 부두로 바꾸며 부두와 역할 교환 (꽃 덤불과 가까운 곳에서 시작)
  flower_bush: { duration: 6, unlock_cost: 0 },
  rocky_shore: { duration: 11, unlock_cost: 150 },
  dock: { duration: 8, unlock_cost: 0 }, // 나무 부두 — 시작 낚시터 (구 해안 절벽 역할)
  lumber: { duration: 16, unlock_cost: 2000 }, // 벌목 터 — 부두와 침엽수 숲 사이의 중반 목표
  pine_forest: { duration: 18, unlock_cost: 5000 },
  beach: { duration: 24, unlock_cost: 20000 },
};

/** 수동 조작 */
export const TAP_BALANCE = {
  boost_ratio: 0.15, // 진행 중 탭 1회당 전체 소요 시간 대비 단축 비율
  instant_finish_ratio: 0.2, // 남은 시간이 전체의 이 비율 이하일 때 탭하면 즉시 완료
};

// ── 업그레이드 ──

/** 비용 = floor(base_cost × cost_growth ^ 현재 레벨) */
export const UPGRADE_BALANCE = {
  tool: {
    base_cost: 20,
    cost_growth: 1.62,
    max_level: 20,
    duration_mul_per_level: 0.95, // 레벨마다 소요 시간 ×0.95
    min_duration_mul: 0.36, // 0.95^20 ≈ 0.358 — 최대 레벨에서 정확히 하한에 닿도록 맞춤
    luck_per_level: 0.02, // 레벨마다 희귀 이상 가중치 +2% (데코·도감 희귀 보너스에 더해짐)
  },
  value: {
    base_cost: 30,
    cost_growth: 1.42,
    max_level: 50,
    value_add_per_level: 0.15, // 레벨마다 판매가 +15% (선형 → 레벨이 오를수록 상대 이득이 줄어 자연스럽게 감속)
  },
  auto: {
    base_cost: 60,
    cost_growth: 2.9,
    max_level: 8,
    base_delay_sec: 3, // Lv1 기준 완료 → 자동 수령까지 대기
    delay_mul_per_level: 0.85,
    min_delay_sec: 0.8,
    slots_per_level: 1,
    max_slots: 6, // Lv6 에 슬롯 6개, Lv7~8 은 수령 대기만 줄어든다
  },
  rest: {
    base_cost: 800,
    cost_growth: 2.6,
    max_level: 8,
    offline_hours_per_level: 1, // 레벨마다 오프라인 상한 +1시간
  },
  bag: {
    base_cost: 80,
    cost_growth: 2.1,
    max_level: 10,
    capacity_per_level: 15, // 레벨마다 가방 +15칸 (기본 용량은 BAG_BALANCE)
  },
} as const;

// ── 가방 · 생선가게 · 잡화점 (12차) ──

export const BAG_BALANCE = {
  base_capacity: 40, // 처음 가방 용량 (아이템 총 수량 기준)
  overflow_sell_ratio: 0.5, // 가방이 가득 찼을 때 넘친 아이템을 평소 단가(이벤트 배율 제외)의 이 비율로 즉시 판매
};

// ── 아이템 · 드롭 ──

/** 등급별 기본 출현 가중치 (드롭 풀에서 weight 를 생략한 아이템에 쓰인다) */
export const RARITY_WEIGHT: Record<Rarity, number> = {
  common: 40,
  rare: 7,
  epic: 1.2,
  legendary: 0.2,
};

/** 아이템 기본 판매가(골드) — 업그레이드·꾸미기·도감 가치 배율이 곱해진다 */
export const ITEM_VALUE: Record<string, number> = {
  // 어종
  minnow: 4, crucian: 6, shrimp: 5, mackerel: 7, flatfish: 8, crab: 9,
  trout: 26, salmon: 34, pufferfish: 30, squid: 38,
  golden_carp: 160, octopus: 190,
  whale_shark: 900,
  // 채집물
  wildflower: 3, pebble: 3, shell: 5, acorn: 4, mushroom: 6, snail: 5,
  clover: 24, ladybug: 22, butterfly: 30, starfish: 28, feather: 26,
  stag_beetle: 150, crystal_pebble: 170,
  rainbow_mushroom: 800,
  // 목재 (벌목)
  twig: 5, pinecone: 6, log: 8,
  resin: 30, bird_nest: 34,
  amber: 190,
  golden_ring: 900,
};

/**
 * 드롭 풀 — 스팟은 config/spotConfig.ts 의 loot_pool_id 로 연결된다.
 * weight 를 생략하면 RARITY_WEIGHT(아이템 등급)를 쓴다. 희귀 이상은 luck 보너스만큼 가중치가 올라간다.
 */
export const LOOT_POOLS: Record<string, LootEntry[]> = {
  // ── 낚시 ──
  pool_pond: [
    { item_id: 'minnow', weight: 50 },
    { item_id: 'crucian', weight: 30 },
    { item_id: 'shrimp', weight: 20 },
    { item_id: 'trout', weight: 8 },
    { item_id: 'golden_carp', weight: 0.6 },
  ],
  pool_dock: [
    { item_id: 'mackerel', weight: 45 },
    { item_id: 'flatfish', weight: 30 },
    { item_id: 'salmon', weight: 7 },
    { item_id: 'pufferfish', weight: 6 },
    { item_id: 'squid' },
    { item_id: 'octopus', weight: 0.8 },
    { item_id: 'whale_shark', weight: 0.03 },
  ],
  pool_beach: [
    { item_id: 'mackerel', weight: 25 },
    { item_id: 'flatfish', weight: 30 },
    { item_id: 'crab', weight: 30 },
    { item_id: 'pufferfish', weight: 12 },
    { item_id: 'squid', weight: 5 },
    { item_id: 'salmon', weight: 8 },
    { item_id: 'octopus', weight: 1.5 },
    { item_id: 'whale_shark', weight: 0.08 },
  ],
  // ── 채집 ──
  pool_flower: [
    { item_id: 'wildflower', weight: 60 },
    { item_id: 'snail' },
    { item_id: 'ladybug', weight: 8 },
    { item_id: 'clover', weight: 6 },
    { item_id: 'butterfly', weight: 5 },
    { item_id: 'stag_beetle', weight: 0.4 },
  ],
  pool_rocky: [
    { item_id: 'pebble', weight: 45 },
    { item_id: 'shell', weight: 40 },
    { item_id: 'starfish', weight: 8 },
    { item_id: 'feather', weight: 6 },
    { item_id: 'crystal_pebble', weight: 0.6 },
  ],
  pool_forest: [
    { item_id: 'acorn', weight: 40 },
    { item_id: 'mushroom', weight: 40 },
    { item_id: 'snail', weight: 20 },
    { item_id: 'ladybug', weight: 6 },
    { item_id: 'stag_beetle', weight: 1.5 },
    { item_id: 'rainbow_mushroom', weight: 0.045 },
  ],
  // ── 벌목 ──
  pool_lumber: [
    { item_id: 'twig', weight: 45 },
    { item_id: 'log', weight: 35 },
    { item_id: 'pinecone', weight: 25 },
    { item_id: 'resin', weight: 7 },
    { item_id: 'bird_nest', weight: 5 },
    { item_id: 'amber', weight: 0.7 },
    { item_id: 'golden_ring', weight: 0.05 },
  ],
};

// ── 꾸미기 ──

/**
 * 데코 구매가와 패시브 보너스 값 (보너스 종류·대상은 data/decor.ts)
 * - 가격은 「살 수 있게 되는 진행 시점」에 맞춘다: 채집·낚시(처음부터) → 벌목(벌목장 해금 2,000 G 이후) → 전체 대상
 * - 같은 대상 안에서는 속도 < 가치 < 희귀 순으로 비싸다 (희귀는 도감 완성 = 장기 목표를 앞당기는 값)
 */
export const DECOR_BALANCE: Record<string, { cost: number; bonus_value: number }> = {
  // 채집·낚시 (초반 ~ 30분)
  tent_blue: { cost: 150, bonus_value: 0.05 }, // 채집 속도
  tent_orange: { cost: 300, bonus_value: 0.05 }, // 낚시 속도
  flower_bed: { cost: 600, bonus_value: 0.08 }, // 채집 가치
  fish_trap: { cost: 900, bonus_value: 0.08 }, // 낚시 가치
  signpost: { cost: 1400, bonus_value: 0.12 }, // 채집 희귀
  sandcastle: { cost: 1800, bonus_value: 0.12 }, // 낚시 희귀
  // 벌목 (벌목장 해금 뒤 ~ 1.5시간)
  tent_yellow: { cost: 3000, bonus_value: 0.06 }, // 벌목 속도
  bench: { cost: 4500, bonus_value: 0.1 }, // 벌목 가치
  mailbox: { cost: 7000, bonus_value: 0.15 }, // 벌목 희귀
  // 전체 대상 (중반 ~ 후반)
  lantern: { cost: 2500, bonus_value: 0.04 }, // 전체 속도
  hammock: { cost: 10000, bonus_value: 0.08 }, // 전체 가치
  bait_booth: { cost: 18000, bonus_value: 0.12 }, // 전체 희귀
  fish_statue: { cost: 60000, bonus_value: 0.05 }, // 주인공 석상 — 전체 속도 (가치·희귀는 아래 DECOR_EXTRA_BALANCE)
  // 거북이 보부상 장식 (2026-12-03) — 기능 없는 순수 장식이라 저렴하게. 보너스 0
  fence: { cost: 50, bonus_value: 0 }, // 울타리 1×1
  bush_small: { cost: 80, bonus_value: 0 }, // 작은 수풀 1×1
  flower_tree: { cost: 300, bonus_value: 0 }, // 꽃나무 1×1
  apple_tree: { cost: 500, bonus_value: 0 }, // 사과나무 1×1
};

/** 보너스가 여러 개인 데코의 추가 보너스 값 */
export const DECOR_EXTRA_BALANCE: Record<string, { value?: number; luck?: number; speed?: number }> = {
  fish_statue: { value: 0.1, luck: 0.15 },
};

/** 꾸미기 목록에서 빠진 데코 — 갖고 있던 세이브는 불러올 때 이 금액을 개당 돌려준다 */
export const REMOVED_DECOR_REFUND: Record<string, number> = {
  tent_mint: 2500, // 꾸미기 정리 (2026-12-03) — 마지막 구매가
};

/** 보관함에서 판매할 때 돌려받는 비율 (회수는 무료) */
export const DECOR_SELL_REFUND_RATIO = 0.5;

// ── 도감 보상 ──

/** 마일스톤·테마 세트 보너스 값 (조건·종류·대상은 data/almanac.ts) */
export const ALMANAC_REWARD_VALUE: Record<string, number> = {
  all_25: 0.05,
  all_50: 0.1,
  fish_all: 0.15,
  gather_all: 0.15,
  wood_all: 0.15,
  all_75: 0.05,
  all_100: 0.25,
  set_beach: 0.05,
  set_rock: 0.05,
  set_forest: 0.1,
  set_meadow: 0.1,
  set_river: 0.05,
  set_sea: 0.1,
  set_woodcutter: 0.1,
};

// ── 보너스 상한 · 오프라인 · 경제 ──

/** 데코 + 도감 보너스 합산 상한 (스팟 종류별) */
export const BONUS_CAPS = {
  max_speed: 0.4, // 소요 시간 최대 40% 감소
  max_value: 1.5, // 판매 가치 최대 +150%
  max_luck: 1.5, // 희귀 이상 가중치 최대 +150%
  max_offline_hours: 8, // 데코로 늘릴 수 있는 오프라인 상한 최대 +8시간
};

export const OFFLINE_BALANCE = {
  max_hours: 8, // 오프라인 보상 기본 최대 인정 시간 (쉼터 정비·해먹으로 늘어남)
  efficiency: 0.8, // 오프라인 효율 (1.0 = 접속 중과 같음)
};

export const ECONOMY_BALANCE = {
  start_gold: 0,
};

// ── 동물 도우미 일하는 시간 · 먹이 (2026-12-04) ──

/**
 * 도우미(동물)마다 일하는 시간이 있고, 다 쓰면 잠든다. 잠든 동물에게 먹이 1개를 주면 깨어나 다시 일한다.
 * 일하는 시간 순서: 일반 아이템 < 희귀 < 에픽 < 보부상 특제 사료 (전설은 먹이로 쓰지 않는다)
 */
export const HELPER_ENERGY_BALANCE = {
  // ※ 테스트용 짧은 시간 (2026-12-04) — 원래 값: start 3시간 · 일반 3시간 · 희귀 6시간 · 에픽 12시간
  start_sec: 10 * 60, // 처음 일을 시작할 때 받는 일하는 시간
  feed_sec: { common: 10 * 60, rare: 20 * 60, epic: 30 * 60 } as Partial<Record<Rarity, number>>, // 아이템 먹이 1개당
  storage_capacity: 30, // 먹이 보관함에 넣어 둘 수 있는 아이템 먹이 수 (보부상 사료는 따로)
};

/** 거북이 보부상이 파는 먹이 (data/feeds.ts) */
export const FEED_BALANCE: Record<string, { cost: number; work_sec: number }> = {
  turtle_feed: { cost: 2000, work_sec: 60 * 60 }, // 거북이 특제 사료 (※ 테스트용 — 원래 값 24시간)
};
