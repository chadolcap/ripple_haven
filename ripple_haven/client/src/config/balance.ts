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
  // 2026-12-09: 획득이 너무 빨라 모든 스팟의 기본 소요 시간을 2배로 늘림 (같은 날 한 번 더 2배 — 처음 대비 4배)
  pond: { duration: 56, unlock_cost: 600 }, // 해안 절벽 — 시작 낚시터를 나무 부두로 바꾸며 부두와 역할 교환 (꽃 덤불과 가까운 곳에서 시작)
  flower_bush: { duration: 24, unlock_cost: 0 },
  rocky_shore: { duration: 44, unlock_cost: 150 },
  dock: { duration: 32, unlock_cost: 0 }, // 나무 부두 — 시작 낚시터 (구 해안 절벽 역할)
  lumber: { duration: 56, unlock_cost: 2000 }, // 벌목 터 — 부두와 침엽수 숲 사이의 중반 목표 (2026-12-07: 16 → 14초)
  pine_forest: { duration: 56, unlock_cost: 5000 }, // 2026-12-07: 18 → 14초 (늦게 여는 스팟의 분당 수익이 더 낮던 문제. 비싼 스팟이 더 짧아지지 않게 벌목장과 같게)
  beach: { duration: 64, unlock_cost: 20000 }, // 2026-12-07: 24 → 16초 (같은 이유)
};

/** 수동 조작 */
export const TAP_BALANCE = {
  boost_ratio: 0.15, // 진행 중 탭 1회당 전체 소요 시간 대비 단축 비율
  instant_finish_ratio: 0.2, // 남은 시간이 전체의 이 비율 이하일 때 탭하면 즉시 완료
};

// ── 업그레이드 ──

/**
 * 도구 손질 효과 (낚싯대·채집망·도끼 공통) — 각 도구는 자기 스팟 종류에만 적용된다
 * 2026-12-08: 하나였던 「도구 손질」을 낚시·채집·벌목 도구 3개로 분리
 */
export const TOOL_EFFECT = {
  duration_mul_per_level: 0.95, // 레벨마다 소요 시간 ×0.95
  min_duration_mul: 0.36, // 0.95^20 ≈ 0.358 — 최대 레벨에서 정확히 하한에 닿도록 맞춤
  luck_per_level: 0.02, // 레벨마다 희귀 이상 가중치 +2% (데코·도감 희귀 보너스에 더해짐)
} as const;

/**
 * 흥정 효과 (생선가게·잡화점 공통) — 생선가게 흥정은 어종, 잡화점 흥정은 채집물·목재 판매가에 적용된다
 * 2026-12-08: 하나였던 「흥정 솜씨」를 상점 2곳으로 분리
 */
export const HAGGLE_EFFECT = {
  value_add_per_level: 0.15, // 레벨마다 판매가 +15% (선형 → 레벨이 오를수록 상대 이득이 줄어 자연스럽게 감속)
} as const;

/**
 * 비용 = floor(base_cost × cost_growth ^ 현재 레벨 × (1 + cost_accel × 현재 레벨²))
 * cost_accel(고레벨 가속): 낮은 레벨에서는 거의 1배라 초반 값은 그대로, 레벨이 오를수록 비용이 더 가파르게 오른다
 */
export const UPGRADE_BALANCE = {
  // 도구 3종 (2026-12-08 분리) — 예전 도구 손질(20 G, ×1.62, 최대 20)은 모든 스팟에 적용되었다.
  //   낚싯대 + 채집망 두 개를 같은 레벨로 사면 예전 도구 손질과 값이 같도록 첫 값을 반(10 G)으로 나눴다 (증가율은 그대로).
  //   도끼는 벌목장(2,000 G) 한 곳뿐이라 따로 매기는 추가 투자 — 첫 값은 높고 증가율은 낮게 (최대까지 약 23만 G)
  // 2026-12-09: 손질·흥정에 고레벨 가속 추가 — 초반은 지금처럼 싸게, 높은 레벨일수록 더 비싸게
  //   손질 0.015 → Lv5 ×1.4 · Lv10 ×2.5 · Lv19 ×6.4 / 흥정 0.01 → Lv10 ×2 · Lv20 ×5 · Lv30 ×10 · Lv49 ×25
  rod: { base_cost: 10, cost_growth: 1.62, cost_accel: 0.015, max_level: 20 }, // 낚싯대 손질 — 낚시 스팟 3곳
  net: { base_cost: 10, cost_growth: 1.62, cost_accel: 0.015, max_level: 20 }, // 채집망 손질 — 채집 스팟 3곳
  axe: { base_cost: 10, cost_growth: 1.62, cost_accel: 0.015, max_level: 20 }, // 도끼 손질 — 벌목장 1곳
  // 흥정 2종 (2026-12-08 분리) — 예전 흥정 솜씨(30 G, ×1.42, 최대 50). 두 상점을 같은 레벨로 사면 예전과 같은 값 (첫 값 15 G씩)
  haggle_fish: { base_cost: 15, cost_growth: 1.42, cost_accel: 0.01, max_level: 50 }, // 생선가게 흥정 — 어종
  haggle_general: { base_cost: 15, cost_growth: 1.42, cost_accel: 0.01, max_level: 50 }, // 잡화점 흥정 — 채집물·목재
  auto: {
    base_cost: 60,
    cost_growth: 2.9,
    max_level: 8,
    base_delay_sec: 3, // Lv1 기준 완료 → 자동 수령까지 대기
    delay_mul_per_level: 0.85,
    min_delay_sec: 0.8,
    slots_per_level: 1,
    max_slots: 7, // Lv7 에 슬롯 7개 (스팟 7곳 = 도우미 7마리 모두 배치), Lv8 은 수령 대기만 줄어든다 (2026-12-07: 6 → 7)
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
  base_capacity: 60, // 처음 가방 용량 (아이템 총 수량 기준) — 2026-12-07: 40 → 60 (자동 슬롯 2개만 돌려도 금방 차서)
  overflow_sell_ratio: 0.25, // 가방이 가득 찼을 때 넘친 아이템을 평소 단가(이벤트 배율 제외)의 이 비율로 즉시 판매 (2026-12-08: 0.5 → 0.25 — 방치 이득은 작게, 가방을 비우러 들를 이유는 느슨하게 남긴다)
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
  // 2026-12-07: 늦게 여는 스팟의 일반 아이템을 올림 (일반은 희귀 22 G 보다 싸게 유지) — 고등어 7→10, 가자미 8→13, 꽃게 9→16
  minnow: 4, crucian: 6, shrimp: 5, mackerel: 10, flatfish: 13, crab: 16,
  trout: 26, salmon: 34, pufferfish: 30, squid: 38,
  golden_carp: 160, octopus: 190,
  whale_shark: 900,
  // 채집물
  // 2026-12-07: 조약돌 3→8, 조개 5→12, 도토리 4→15, 숲 버섯 6→16
  wildflower: 3, pebble: 8, shell: 12, acorn: 15, mushroom: 16, snail: 5,
  clover: 24, ladybug: 22, butterfly: 30, starfish: 28, feather: 26,
  stag_beetle: 150, crystal_pebble: 170,
  rainbow_mushroom: 800,
  // 목재 (벌목)
  twig: 13, pinecone: 15, log: 16, // 2026-12-07: 5·6·8 → 13·15·16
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
  fence_corner: { cost: 50, bonus_value: 0 }, // 모서리 울타리 1×1 (2026-12-07) — 울타리와 같은 값
  bush_small: { cost: 80, bonus_value: 0 }, // 작은 수풀 1×1
  flower_tree: { cost: 300, bonus_value: 0 }, // 귤나무 1×1 (2026-12-08: 꽃나무 → 귤나무, id 는 세이브 호환을 위해 유지)
  apple_tree: { cost: 500, bonus_value: 0 }, // 사과나무 1×1
  campfire: { cost: 400, bonus_value: 0 }, // 모닥불 1×1 (2026-12-08: 맵 고정 소품 → 보부상 장식)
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

/**
 * 전설 천장 (2026-12-07) — 전설은 확률이 매우 낮아(최대 약 3,200번에 1개) 도감 완성 시간이 크게 벌어진다.
 * 도감에 아직 없는 전설은 그 스팟에서 이 횟수만큼 못 얻으면 다음 획득물이 그 전설로 확정된다 (한 번 얻으면 천장 없음)
 */
export const PITY_BALANCE = {
  legendary_rolls: 1500,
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
  // 2026-12-07: 처음·일반 먹이를 오프라인 기본 상한(8시간)에 맞춤 (예전 3 · 3 · 6 · 12시간). 순서(일반 < 희귀 < 에픽 < 특제 사료)는 유지
  start_sec: 8 * 3600, // 처음 일을 시작할 때 받는 일하는 시간
  feed_sec: { common: 8 * 3600, rare: 12 * 3600, epic: 16 * 3600 } as Partial<Record<Rarity, number>>, // 아이템 먹이 1개당
  storage_capacity: 30, // 먹이 보관함에 넣어 둘 수 있는 아이템 먹이 수 (보부상 사료는 따로)
};

/** 거북이 보부상이 파는 먹이 (data/feeds.ts) */
export const FEED_BALANCE: Record<string, { cost: number; work_sec: number }> = {
  turtle_feed: { cost: 2000, work_sec: 24 * 3600 }, // 거북이 특제 사료
};
