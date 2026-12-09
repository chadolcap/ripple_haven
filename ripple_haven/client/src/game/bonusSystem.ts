import { GAME_CONFIG } from '../config/gameConfig';
import type { BonusTarget, BonusType, DecorDef, PlacedDecor, SaveState, SpotKind } from '../core/types';
import { BONUS_INFO, BONUS_TARGET_LABEL, DECOR_MAP } from '../data/decor';
import { HAGGLE_UPGRADE_BY_KIND, TOOL_UPGRADE_BY_KIND } from '../data/upgrades';
import { ALMANAC_REWARD_MAP } from './almanacSystem';
import { CalcDurationMul, CalcRestHours, CalcToolLuck, CalcValueMul, GetUpgradeLevel } from './upgradeSystem';

/**
 * 보너스 통합 계산 — 업그레이드 + 배치된 데코 + 수령한 도감 보상(마일스톤·세트)
 *   speed → 소요 시간 ×(1 - speed)   value → 판매가 ×(1 + value)   luck → 희귀 이상 가중치 ×(1 + luck)
 *   offline → 오프라인 상한 +시간
 *
 * 계산 단계 (모두 순수 함수 — 세이브를 바꾸지 않고, 같은 입력이면 같은 결과. src/tests 에서 검증)
 *   1) ListBonusSources : 데코·도감 보상 → 보너스 출처 목록 (같은 출처는 한 번만)
 *   2) SumBonusSources  : 스팟 종류(낚시/채집)에 맞는 출처만 종류별로 합산
 *   3) CapBonuses       : GAME_CONFIG.bonus 상한 적용
 *   4) CalcFinalStats   : 업그레이드 효과와 합쳐 최종 배율·확률·상한
 * 게임 코드는 아래쪽의 Get* (세이브를 받아 위 단계를 차례로 호출) 만 쓴다.
 */
export interface BonusTotals {
  speed: number;
  value: number;
  luck: number;
  offline: number; // 오프라인 상한 추가 시간 (스팟 종류와 무관)
}

export type BonusSourceKind = 'decor' | 'almanac';

/** 보너스 한 건의 출처 */
export interface BonusSource {
  source: BonusSourceKind;
  id: string; // 데코는 배치 uid, 도감은 보상 id — 중복 합산 방지 키
  type: BonusType;
  value: number;
  target: BonusTarget;
}

export interface BonusCaps {
  max_speed: number;
  max_value: number;
  max_luck: number;
  max_offline_hours: number;
}

export interface UpgradeLevels {
  tool: number; // 이 스팟 종류의 도구 레벨 (낚싯대·채집망·도끼)
  value: number; // 이 스팟 종류의 흥정 레벨 (생선가게·잡화점)
  rest: number;
}

/** 최종 수치 — 게임 로직과 「적용 중인 총 보너스」 표시가 모두 이 값을 쓴다 */
export interface FinalStats {
  duration_mul: number; // 소요 시간 배율 = 도구 손질 × (1 - 속도 보너스)
  value_mul: number; // 판매가 배율 = 흥정 솜씨 × (1 + 가치 보너스)
  luck: number; // 희귀 보정 = 희귀 보너스 + 도구 레벨 보정
  offline_hours: number; // 오프라인 상한 = 기본 + 쉼터 정비 + 오프라인 보너스
  upgrade: { duration_mul: number; value_mul: number; luck: number; offline_hours: number }; // 업그레이드 몫
  bonus: BonusTotals; // 데코·도감 몫 (상한 적용 후)
  raw: BonusTotals; // 데코·도감 몫 (상한 적용 전)
}

export function EmptyBonusTotals(): BonusTotals {
  return { speed: 0, value: 0, luck: 0, offline: 0 };
}

function Applies(target: BonusTarget, kind: SpotKind): boolean {
  return target === 'all' || target === kind;
}

// ── 1~4단계: 순수 함수 ──

/**
 * 1) 보너스 출처 목록
 * - 데코: 배치 1개당 1건 (같은 데코를 여러 개 놓으면 각각 더해진다). 같은 uid 가 두 번 있으면 한 번만
 * - 도감: 수령한 보상 id 당 1건. 정의에 없는 id·중복 id 는 무시
 */
export function ListBonusSources(placed: readonly PlacedDecor[], claimed_ids: readonly string[]): BonusSource[] {
  const out: BonusSource[] = [];
  const used = new Set<string>();
  for (const p of placed) {
    const def = DECOR_MAP[p.decor_id];
    const key = `decor:${p.uid}`;
    if (!def || used.has(key)) {
      continue;
    }
    used.add(key);
    out.push({ source: 'decor', id: p.uid, type: def.bonus_type, value: def.bonus_value, target: def.bonus_target });
    // 보너스가 여러 개인 데코(주인공 석상) — 같은 배치에서 나온 추가 보너스
    for (const extra of def.extra_bonuses ?? []) {
      out.push({ source: 'decor', id: p.uid, type: extra.type, value: extra.value, target: def.bonus_target });
    }
  }
  for (const id of claimed_ids) {
    const reward = ALMANAC_REWARD_MAP[id];
    const key = `almanac:${id}`;
    if (!reward || used.has(key)) {
      continue;
    }
    used.add(key);
    out.push({ source: 'almanac', id, type: reward.bonus_type, value: reward.bonus_value, target: reward.bonus_target });
  }
  return out;
}

/** 2) 스팟 종류에 맞는 출처만 합산 (상한 적용 전). 숫자가 아니거나 음수인 값은 버린다 */
export function SumBonusSources(sources: readonly BonusSource[], kind: SpotKind): BonusTotals {
  const out = EmptyBonusTotals();
  for (const s of sources) {
    if (Applies(s.target, kind) && Number.isFinite(s.value) && s.value > 0) {
      out[s.type] += s.value;
    }
  }
  return out;
}

/** 3) 상한 적용 */
export function CapBonuses(raw: BonusTotals, caps: BonusCaps = GAME_CONFIG.bonus): BonusTotals {
  return {
    speed: Math.min(caps.max_speed, raw.speed),
    value: Math.min(caps.max_value, raw.value),
    luck: Math.min(caps.max_luck, raw.luck),
    offline: Math.min(caps.max_offline_hours, raw.offline),
  };
}

/** 4) 업그레이드 효과와 합쳐 최종 수치 */
export function CalcFinalStats(
  levels: UpgradeLevels,
  raw: BonusTotals,
  caps: BonusCaps = GAME_CONFIG.bonus,
  base_offline_hours: number = GAME_CONFIG.offline.max_hours,
): FinalStats {
  const bonus = CapBonuses(raw, caps);
  const upgrade = {
    duration_mul: CalcDurationMul(levels.tool),
    value_mul: CalcValueMul(levels.value),
    luck: CalcToolLuck(levels.tool),
    offline_hours: base_offline_hours + CalcRestHours(levels.rest),
  };
  return {
    duration_mul: upgrade.duration_mul * (1 - bonus.speed),
    value_mul: upgrade.value_mul * (1 + bonus.value),
    luck: upgrade.luck + bonus.luck,
    offline_hours: upgrade.offline_hours + bonus.offline,
    upgrade,
    bonus,
    raw,
  };
}

// ── 세이브 기준 조회 (위 단계를 차례로 호출) ──

/** 수령한 도감 보상 id 목록 */
function ClaimedIds(save: SaveState): string[] {
  return Object.keys(save.claimed_rewards).filter((id) => (save.claimed_rewards[id] ?? 0) > 0);
}

export function GetBonusSources(save: SaveState): BonusSource[] {
  return ListBonusSources(save.placed_decorations, ClaimedIds(save));
}

/** 상한 적용 전 합계 */
export function SumBonuses(save: SaveState, kind: SpotKind): BonusTotals {
  return SumBonusSources(GetBonusSources(save), kind);
}

/** 출처별 합계 (표시용, 상한 적용 전) */
export function GetBonusBreakdown(save: SaveState, kind: SpotKind): Record<BonusSourceKind, BonusTotals> {
  const sources = GetBonusSources(save);
  return {
    decor: SumBonusSources(sources.filter((s) => s.source === 'decor'), kind),
    almanac: SumBonusSources(sources.filter((s) => s.source === 'almanac'), kind),
  };
}

/** 상한 적용 후 실제 보너스 */
export function GetBonuses(save: SaveState, kind: SpotKind): BonusTotals {
  return CapBonuses(SumBonuses(save, kind));
}

/** 업그레이드 + 데코·도감을 합친 최종 수치 */
export function GetFinalStats(save: SaveState, kind: SpotKind): FinalStats {
  const levels: UpgradeLevels = {
    tool: GetUpgradeLevel(save, TOOL_UPGRADE_BY_KIND[kind]), // 낚싯대·채집망·도끼 중 이 스팟 종류의 도구
    value: GetUpgradeLevel(save, HAGGLE_UPGRADE_BY_KIND[kind]), // 생선가게·잡화점 흥정 중 이 스팟 종류 획득물을 사는 상점
    rest: GetUpgradeLevel(save, 'rest'),
  };
  return CalcFinalStats(levels, SumBonuses(save, kind));
}

/** 데코·도감으로 늘어난 오프라인 상한(시간). offline 보너스는 대상이 'all' 이라 스팟 종류와 무관 */
export function GetBonusOfflineHours(save: SaveState): number {
  return GetBonuses(save, 'fishing').offline;
}

/** 소요 시간 배율 (데코·도감 속도 보너스) */
export function GetBonusDurationMul(save: SaveState, kind: SpotKind): number {
  return 1 - GetBonuses(save, kind).speed;
}

/** 최종 판매 가치 배율 = 업그레이드 × (1 + 보너스) */
export function GetSpotValueMul(save: SaveState, kind: SpotKind): number {
  return GetFinalStats(save, kind).value_mul;
}

/** 최종 희귀 보정 = 데코·도감 보너스(상한 적용) + 도구 레벨 보정 */
export function GetSpotLuck(save: SaveState, kind: SpotKind): number {
  return GetFinalStats(save, kind).luck;
}

/** 표시용 부호·퍼센트: speed 는 소요 시간이 줄어드는 값이라 「−5%」, 나머지는 「+8%」 */
export function FormatBonusPct(type: BonusType, value: number): string {
  const pct = Math.round(value * 100);
  if (pct === 0) {
    return '0%'; // 「시간 −0%」처럼 부호가 붙지 않게
  }
  return `${type === 'speed' ? '−' : '+'}${pct}%`;
}

/** 표시용: "낚시 희귀 +15%", "낚시 시간 −5%" */
export function DescribeBonus(type: BonusType, value: number, target: BonusTarget): string {
  if (type === 'offline') {
    return `오프라인 상한 +${value}시간`;
  }
  const prefix = target === 'all' ? '' : `${BONUS_TARGET_LABEL[target]} `;
  return `${prefix}${BONUS_INFO[type].label} ${FormatBonusPct(type, value)}`;
}

/** 표시용: 데코의 보너스 전체 — 여러 개면 "시간 −5% · 판매가 +10% · 희귀 +15%" */
export function DescribeDecorBonus(def: DecorDef): string {
  if (def.peddler) {
    return '장식 전용';
  }
  const list = [{ type: def.bonus_type, value: def.bonus_value }, ...(def.extra_bonuses ?? [])];
  return list.map((b, i) => (i === 0 ? DescribeBonus(b.type, b.value, def.bonus_target) : DescribeBonus(b.type, b.value, 'all'))).join(' · ');
}
