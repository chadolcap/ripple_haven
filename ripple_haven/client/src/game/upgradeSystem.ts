import { BAG_BALANCE } from '../config/balance';
import type { SaveState, UpgradeDef, UpgradeId } from '../core/types';
import { UPGRADE_DEFS, UPGRADE_EFFECTS } from '../data/upgrades';

export const UPGRADE_MAP: Record<UpgradeId, UpgradeDef> = Object.fromEntries(
  UPGRADE_DEFS.map((def) => [def.id, def]),
) as Record<UpgradeId, UpgradeDef>;

export function GetUpgradeLevel(save: SaveState, id: UpgradeId): number {
  return save.upgrades[id] ?? 0;
}

export function GetUpgradeCost(def: UpgradeDef, level: number): number {
  return Math.floor(def.base_cost * Math.pow(def.cost_growth, level));
}

// ── 레벨 → 효과 계산 (모든 수치는 data/upgrades.ts 의 UPGRADE_EFFECTS) ──

export function CalcDurationMul(level: number): number {
  const fx = UPGRADE_EFFECTS.tool;
  return Math.max(fx.min_duration_mul, Math.pow(fx.duration_mul_per_level, level));
}

export function CalcValueMul(level: number): number {
  return 1 + UPGRADE_EFFECTS.value.value_add_per_level * level;
}

export function CalcAutoSlots(level: number): number {
  const fx = UPGRADE_EFFECTS.auto;
  return Math.min(fx.max_slots, level * fx.slots_per_level);
}

/** 완료 후 자동 수령까지 대기(초). 레벨 0이면 자동화 없음(Infinity) */
export function CalcAutoDelaySec(level: number): number {
  if (level <= 0) {
    return Infinity;
  }
  const fx = UPGRADE_EFFECTS.auto;
  return Math.max(fx.min_delay_sec, fx.base_delay_sec * Math.pow(fx.delay_mul_per_level, level - 1));
}

/** 도구 레벨에 따른 희귀 확률 보정 */
export function CalcToolLuck(level: number): number {
  return Math.max(0, level) * UPGRADE_EFFECTS.tool.luck_per_level;
}

export function GetToolLuck(save: SaveState): number {
  return CalcToolLuck(GetUpgradeLevel(save, 'tool'));
}

/** 오프라인 상한 추가 시간(업그레이드분) */
export function CalcRestHours(level: number): number {
  return Math.max(0, level) * UPGRADE_EFFECTS.rest.offline_hours_per_level;
}

/** 가방 용량 = 기본 + 「큰 가방」 레벨 × 칸 수 */
export function CalcBagCapacity(level: number): number {
  return BAG_BALANCE.base_capacity + Math.max(0, level) * UPGRADE_EFFECTS.bag.capacity_per_level;
}

export function GetDurationMul(save: SaveState): number {
  return CalcDurationMul(GetUpgradeLevel(save, 'tool'));
}

export function GetValueMul(save: SaveState): number {
  return CalcValueMul(GetUpgradeLevel(save, 'value'));
}

export function GetAutoSlots(save: SaveState): number {
  return CalcAutoSlots(GetUpgradeLevel(save, 'auto'));
}

export function GetAutoDelaySec(save: SaveState): number {
  return CalcAutoDelaySec(GetUpgradeLevel(save, 'auto'));
}

/** UI 표시용 효과 문구 */
export function DescribeUpgradeEffect(id: UpgradeId, level: number): string {
  switch (id) {
    case 'tool':
      return `시간 ×${CalcDurationMul(level).toFixed(2)} · 희귀 +${Math.round(CalcToolLuck(level) * 100)}%`;
    case 'value':
      return `가치 ×${CalcValueMul(level).toFixed(2)}`;
    case 'auto': {
      if (level <= 0) {
        return '자동화 없음';
      }
      return `슬롯 ${CalcAutoSlots(level)}개 · 수령 ${CalcAutoDelaySec(level).toFixed(1)}초`;
    }
    case 'rest':
      return `오프라인 상한 +${CalcRestHours(level)}시간`;
    case 'bag':
      return `가방 ${CalcBagCapacity(level)}칸`;
  }
}
