import { UPGRADE_BALANCE } from '../config/balance';
import type { UpgradeDef } from '../core/types';

/**
 * 업그레이드 정의
 * 비용 = floor(base_cost * cost_growth ^ 현재레벨) — 비용·효과 숫자는 config/balance.ts 의 UPGRADE_BALANCE
 */
export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'tool',
    name: '도구 손질',
    icon: '🎣',
    desc: '낚싯대와 채집망을 손질해 낚시·채집 시간이 줄고, 희귀한 것이 조금 더 잘 걸려요.',
    base_cost: UPGRADE_BALANCE.tool.base_cost,
    cost_growth: UPGRADE_BALANCE.tool.cost_growth,
    max_level: UPGRADE_BALANCE.tool.max_level,
  },
  {
    id: 'value',
    name: '흥정 솜씨',
    icon: '💰',
    desc: '획득물을 더 비싸게 팔 수 있어요.',
    base_cost: UPGRADE_BALANCE.value.base_cost,
    cost_growth: UPGRADE_BALANCE.value.cost_growth,
    max_level: UPGRADE_BALANCE.value.max_level,
  },
  {
    id: 'auto',
    name: '동물 도우미',
    icon: '🐾',
    desc: '자동 슬롯이 늘고, 도우미의 자동 수령 주기가 빨라져요.',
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
  tool: UPGRADE_BALANCE.tool,
  value: UPGRADE_BALANCE.value,
  auto: UPGRADE_BALANCE.auto,
  rest: UPGRADE_BALANCE.rest,
  bag: UPGRADE_BALANCE.bag,
} as const;
