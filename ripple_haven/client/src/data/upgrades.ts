import { HAGGLE_EFFECT, TOOL_EFFECT, UPGRADE_BALANCE } from '../config/balance';
import type { SpotKind, UpgradeDef, UpgradeId } from '../core/types';

/**
 * 업그레이드 정의
 * 비용 = floor(base_cost * cost_growth ^ 현재레벨) — 비용·효과 숫자는 config/balance.ts 의 UPGRADE_BALANCE
 */
export const UPGRADE_DEFS: UpgradeDef[] = [
  // 2026-12-08: 「도구 손질」 → 낚싯대·채집망·도끼, 「흥정 솜씨」 → 생선가게·잡화점 흥정으로 분리 (각자 자기 스팟·상점에만 적용)
  {
    id: 'rod',
    name: '낚싯대 손질',
    icon: '🎣',
    desc: '낚싯대를 손질해 낚시 시간이 줄고, 희귀한 물고기가 조금 더 잘 걸려요.',
    base_cost: UPGRADE_BALANCE.rod.base_cost,
    cost_growth: UPGRADE_BALANCE.rod.cost_growth,
    cost_accel: UPGRADE_BALANCE.rod.cost_accel,
    max_level: UPGRADE_BALANCE.rod.max_level,
  },
  {
    id: 'net',
    name: '채집망 손질',
    icon: '🦋',
    desc: '채집망을 손질해 채집 시간이 줄고, 희귀한 채집물이 조금 더 잘 나와요.',
    base_cost: UPGRADE_BALANCE.net.base_cost,
    cost_growth: UPGRADE_BALANCE.net.cost_growth,
    cost_accel: UPGRADE_BALANCE.net.cost_accel,
    max_level: UPGRADE_BALANCE.net.max_level,
  },
  {
    id: 'axe',
    name: '도끼 손질',
    icon: '🪓',
    desc: '도끼를 손질해 벌목 시간이 줄고, 희귀한 목재가 조금 더 잘 나와요.',
    base_cost: UPGRADE_BALANCE.axe.base_cost,
    cost_growth: UPGRADE_BALANCE.axe.cost_growth,
    cost_accel: UPGRADE_BALANCE.axe.cost_accel,
    max_level: UPGRADE_BALANCE.axe.max_level,
  },
  {
    id: 'haggle_fish',
    name: '생선가게 흥정',
    icon: '🐟',
    desc: '생선가게에서 흥정해 물고기를 더 비싸게 팔아요.',
    base_cost: UPGRADE_BALANCE.haggle_fish.base_cost,
    cost_growth: UPGRADE_BALANCE.haggle_fish.cost_growth,
    cost_accel: UPGRADE_BALANCE.haggle_fish.cost_accel,
    max_level: UPGRADE_BALANCE.haggle_fish.max_level,
  },
  {
    id: 'haggle_general',
    name: '잡화점 흥정',
    icon: '🛍️',
    desc: '잡화점에서 흥정해 채집물·목재를 더 비싸게 팔아요.',
    base_cost: UPGRADE_BALANCE.haggle_general.base_cost,
    cost_growth: UPGRADE_BALANCE.haggle_general.cost_growth,
    cost_accel: UPGRADE_BALANCE.haggle_general.cost_accel,
    max_level: UPGRADE_BALANCE.haggle_general.max_level,
  },
  {
    id: 'auto',
    name: '동물 도우미',
    icon: '🐾',
    desc: `자동 슬롯이 늘고(최대 ${UPGRADE_BALANCE.auto.max_slots}개), 도우미의 자동 수령 주기가 빨라져요.`,
    base_cost: UPGRADE_BALANCE.auto.base_cost,
    cost_growth: UPGRADE_BALANCE.auto.cost_growth,
    max_level: UPGRADE_BALANCE.auto.max_level,
  },
  {
    id: 'rest',
    name: '쉼터 정비',
    icon: '🛌',
    desc: '도우미들이 쉴 곳이 좋아져, 자리를 비운 동안 더 오래 일해요.',
    base_cost: UPGRADE_BALANCE.rest.base_cost,
    cost_growth: UPGRADE_BALANCE.rest.cost_growth,
    max_level: UPGRADE_BALANCE.rest.max_level,
  },
  {
    id: 'bag',
    name: '큰 가방',
    icon: '🎒',
    desc: '가방이 커져 상점에 팔러 가기 전까지(이벤트 시간까지) 더 많이 담아 둘 수 있어요.',
    base_cost: UPGRADE_BALANCE.bag.base_cost,
    cost_growth: UPGRADE_BALANCE.bag.cost_growth,
    max_level: UPGRADE_BALANCE.bag.max_level,
  },
];

/** 업그레이드 효과 수치 (config/balance.ts) */
export const UPGRADE_EFFECTS = {
  tool: TOOL_EFFECT, // 낚싯대·채집망·도끼 공통
  value: HAGGLE_EFFECT, // 생선가게·잡화점 흥정 공통
  auto: UPGRADE_BALANCE.auto,
  rest: UPGRADE_BALANCE.rest,
  bag: UPGRADE_BALANCE.bag,
} as const;

/** 스팟 종류 → 그 스팟의 시간·희귀에 듣는 도구 업그레이드 */
export const TOOL_UPGRADE_BY_KIND: Record<SpotKind, UpgradeId> = {
  fishing: 'rod',
  gathering: 'net',
  chopping: 'axe',
};

/** 스팟 종류 → 그 스팟 획득물의 판매가에 듣는 흥정 업그레이드 (생선가게 = 어종, 잡화점 = 채집물·목재) */
export const HAGGLE_UPGRADE_BY_KIND: Record<SpotKind, UpgradeId> = {
  fishing: 'haggle_fish',
  gathering: 'haggle_general',
  chopping: 'haggle_general',
};

/** 도구·흥정 업그레이드가 듣는 스팟 종류 (미리보기·시뮬레이터용). 그 밖의 업그레이드는 빈 목록 */
export function UpgradeKinds(id: UpgradeId): SpotKind[] {
  const kinds = Object.keys(TOOL_UPGRADE_BY_KIND) as SpotKind[];
  return kinds.filter((k) => TOOL_UPGRADE_BY_KIND[k] === id || HAGGLE_UPGRADE_BY_KIND[k] === id);
}
