import { BAG_BALANCE } from '../config/balance';
import type { SaveState, SpotKind, UpgradeDef, UpgradeId } from '../core/types';
import { SPOT_DEFS } from '../data/spots';
import { HAGGLE_UPGRADE_BY_KIND, TOOL_UPGRADE_BY_KIND, UPGRADE_DEFS, UPGRADE_EFFECTS, UpgradeKinds } from '../data/upgrades';

export const UPGRADE_MAP: Record<UpgradeId, UpgradeDef> = Object.fromEntries(
  UPGRADE_DEFS.map((def) => [def.id, def]),
) as Record<UpgradeId, UpgradeDef>;

export function GetUpgradeLevel(save: SaveState, id: UpgradeId): number {
  return save.upgrades[id] ?? 0;
}

/**
 * 이 업그레이드를 살 수 있는 상태인지 (2026-12-08)
 * - 도구(낚싯대·채집망·도끼)·흥정(생선가게·잡화점)은 적용되는 스팟 종류의 스팟을 하나라도 열어야 산다
 *   (예: 벌목장을 열기 전에는 도끼 손질을 살 수 없다)
 * - 그 밖의 업그레이드는 언제나 가능
 * 반환: 살 수 있으면 null, 아니면 먼저 열어야 할 스팟 이름 (그 종류에서 해금 비용이 가장 낮은 곳)
 */
export function GetUpgradeLockSpot(save: SaveState, id: UpgradeId): string | null {
  return GetKindLockSpot(save, UpgradeKinds(id));
}

/**
 * 주어진 스팟 종류의 스팟이 하나도 열리지 않았으면 먼저 열어야 할 스팟 이름, 아니면 null
 * - 업그레이드와 꾸미기(2026-12-09)가 같은 규칙을 쓴다. kinds 가 비어 있으면(전체 대상) 항상 null
 */
export function GetKindLockSpot(save: SaveState, kinds: SpotKind[]): string | null {
  if (kinds.length === 0) {
    return null;
  }
  const of_kind = SPOT_DEFS.filter((d) => kinds.includes(d.kind));
  if (of_kind.some((d) => save.spots[d.id]?.unlocked)) {
    return null;
  }
  const first = [...of_kind].sort((a, b) => a.unlock_cost - b.unlock_cost)[0];
  return first ? first.name : null;
}

/** 잠긴 업그레이드 안내 문구 — 스팟 이름 끝 글자의 받침에 따라 을/를 (예: 「벌목장」을, 「나무 부두」를) */
export function UpgradeLockText(spot_name: string): string {
  const code = spot_name.charCodeAt(spot_name.length - 1) - 0xac00;
  const has_final = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `「${spot_name}」${has_final ? '을' : '를'} 열면 살 수 있어요`;
}

export function IsUpgradeAvailable(save: SaveState, id: UpgradeId): boolean {
  return GetUpgradeLockSpot(save, id) === null;
}

export function GetUpgradeCost(def: UpgradeDef, level: number): number {
  const accel = 1 + (def.cost_accel ?? 0) * level * level; // 고레벨 가속 (낮은 레벨은 거의 1배)
  return Math.floor(def.base_cost * Math.pow(def.cost_growth, level) * accel);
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

/** 이 스팟 종류의 도구 레벨에 따른 희귀 보정 */
export function GetToolLuck(save: SaveState, kind: SpotKind): number {
  return CalcToolLuck(GetUpgradeLevel(save, TOOL_UPGRADE_BY_KIND[kind]));
}

/** 오프라인 상한 추가 시간(업그레이드분) */
export function CalcRestHours(level: number): number {
  return Math.max(0, level) * UPGRADE_EFFECTS.rest.offline_hours_per_level;
}

/** 가방 용량 = 기본 + 「큰 가방」 레벨 × 칸 수 */
export function CalcBagCapacity(level: number): number {
  return BAG_BALANCE.base_capacity + Math.max(0, level) * UPGRADE_EFFECTS.bag.capacity_per_level;
}

/** 이 스팟 종류의 도구 레벨에 따른 시간 배율 */
export function GetDurationMul(save: SaveState, kind: SpotKind): number {
  return CalcDurationMul(GetUpgradeLevel(save, TOOL_UPGRADE_BY_KIND[kind]));
}

/** 이 스팟 종류 획득물의 흥정 레벨에 따른 판매가 배율 */
export function GetValueMul(save: SaveState, kind: SpotKind): number {
  return CalcValueMul(GetUpgradeLevel(save, HAGGLE_UPGRADE_BY_KIND[kind]));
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
    case 'rod':
    case 'net':
    case 'axe':
      return `시간 ×${CalcDurationMul(level).toFixed(2)} · 희귀 +${Math.round(CalcToolLuck(level) * 100)}%`;
    case 'haggle_fish':
    case 'haggle_general':
      return `판매가 ×${CalcValueMul(level).toFixed(2)}`;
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
