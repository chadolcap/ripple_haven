import { GAME_CONFIG } from '../config/gameConfig';
import type { BonusTarget, BonusType, SaveState, SpotKind } from '../core/types';
import { BONUS_INFO, BONUS_TARGET_LABEL, DECOR_MAP } from '../data/decor';
import { GetReachedMilestones } from './almanacSystem';
import { GetValueMul } from './upgradeSystem';

/**
 * 패시브 보너스 합산 (배치된 데코 + 도감 마일스톤)
 *   speed → 소요 시간 ×(1 - speed)   value → 판매가 ×(1 + value)   luck → 희귀 이상 가중치 ×(1 + luck)
 * 스팟 종류(낚시/채집)별로 대상이 맞는 보너스만 더하고 GAME_CONFIG.bonus 상한을 적용한다.
 */
export interface BonusTotals {
  speed: number;
  value: number;
  luck: number;
}

function Applies(target: BonusTarget, kind: SpotKind): boolean {
  return target === 'all' || target === kind;
}

/** 상한 적용 전 합계 */
export function SumBonuses(save: SaveState, kind: SpotKind): BonusTotals {
  const out: BonusTotals = { speed: 0, value: 0, luck: 0 };
  for (const placed of save.placed_decorations) {
    const def = DECOR_MAP[placed.decor_id];
    if (def && Applies(def.bonus_target, kind)) {
      out[def.bonus_type] += def.bonus_value;
    }
  }
  for (const m of GetReachedMilestones(save)) {
    if (Applies(m.bonus_target, kind)) {
      out[m.bonus_type] += m.bonus_value;
    }
  }
  return out;
}

/** 상한 적용 후 실제 보너스 */
export function GetBonuses(save: SaveState, kind: SpotKind): BonusTotals {
  const raw = SumBonuses(save, kind);
  const cap = GAME_CONFIG.bonus;
  return {
    speed: Math.min(cap.max_speed, raw.speed),
    value: Math.min(cap.max_value, raw.value),
    luck: Math.min(cap.max_luck, raw.luck),
  };
}

/** 소요 시간 배율 (데코·도감 속도 보너스) */
export function GetBonusDurationMul(save: SaveState, kind: SpotKind): number {
  return 1 - GetBonuses(save, kind).speed;
}

/** 최종 판매 가치 배율 = 업그레이드 × (1 + 보너스) */
export function GetSpotValueMul(save: SaveState, kind: SpotKind): number {
  return GetValueMul(save) * (1 + GetBonuses(save, kind).value);
}

export function GetSpotLuck(save: SaveState, kind: SpotKind): number {
  return GetBonuses(save, kind).luck;
}

/** 표시용: "낚시 희귀 +15%" */
export function DescribeBonus(type: BonusType, value: number, target: BonusTarget): string {
  const prefix = target === 'all' ? '' : `${BONUS_TARGET_LABEL[target]} `;
  return `${prefix}${BONUS_INFO[type].label} +${Math.round(value * 100)}%`;
}
