import type { UpgradeDef } from '../core/types';

/**
 * 업그레이드 정의
 * 비용 = floor(base_cost * cost_growth ^ 현재레벨)
 */
export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'tool',
    name: '도구 손질',
    icon: '🎣',
    desc: '낚싯대와 채집망을 손질해 낚시·채집 시간이 줄어요.',
    base_cost: 15,
    cost_growth: 1.45,
    max_level: 30,
  },
  {
    id: 'value',
    name: '감정 솜씨',
    icon: '💰',
    desc: '획득물을 더 비싸게 팔 수 있어요.',
    base_cost: 25,
    cost_growth: 1.5,
    max_level: 40,
  },
  {
    id: 'auto',
    name: '동물 도우미',
    icon: '🐾',
    desc: '자동 슬롯이 늘고, 도우미의 자동 수령 주기가 빨라져요.',
    base_cost: 40,
    cost_growth: 2.1,
    max_level: 10,
  },
];

/** 업그레이드 효과 수치 */
export const UPGRADE_EFFECTS = {
  tool: {
    duration_mul_per_level: 0.92, // 레벨마다 소요 시간 ×0.92
    min_duration_mul: 0.25,
  },
  value: {
    value_add_per_level: 0.2, // 레벨마다 가치 +20%
  },
  auto: {
    base_delay_sec: 3, // Lv1 기준 완료 → 자동 수령까지 대기
    delay_mul_per_level: 0.85,
    min_delay_sec: 0.5,
    slots_per_level: 1,
    max_slots: 6,
  },
} as const;
