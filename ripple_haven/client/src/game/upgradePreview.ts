import type { SaveState, UpgradeId } from '../core/types';
import { SPOT_DEFS } from '../data/spots';
import { GetFinalStats } from './bonusSystem';
import { GetOfflineCapHours } from './offline';
import { GetSpotDuration } from './spotSystem';
import { CalcAutoDelaySec, CalcAutoSlots, CalcBagCapacity, UPGRADE_MAP } from './upgradeSystem';

/**
 * 업그레이드 레벨업 미리보기 — 배율 대신 플레이어가 화면에서 보는 숫자로 「무엇이 얼마나 좋아지는지」 보여 준다.
 * 세이브의 레벨만 한 단계 올린 복사본으로 실제 계산 함수를 돌리므로 꾸미기·도감 보너스까지 반영된 값이다.
 */
export interface UpgradePreview {
  change: string; // "연못 6.2초 → 5.9초"
  gain: string; // "+5% 빨라짐" (요약 배지)
}

function WithLevel(save: SaveState, id: UpgradeId, level: number): SaveState {
  return { ...save, upgrades: { ...save.upgrades, [id]: level } };
}

const Pct = (v: number) => `${Math.round(v * 100)}%`;

/** from_level → from_level + 1 의 변화. 최대 레벨이면 null */
export function PreviewUpgrade(save: SaveState, id: UpgradeId, from_level: number): UpgradePreview | null {
  const def = UPGRADE_MAP[id];
  if (!def || from_level >= def.max_level) {
    return null;
  }
  const a = WithLevel(save, id, from_level);
  const b = WithLevel(save, id, from_level + 1);
  switch (id) {
    case 'tool': {
      // 열린 스팟 중 첫 번째를 예시로 (없으면 첫 스팟)
      const spot = SPOT_DEFS.find((d) => save.spots[d.id]?.unlocked) ?? SPOT_DEFS[0];
      const t0 = GetSpotDuration(spot, a);
      const t1 = GetSpotDuration(spot, b);
      const luck = GetFinalStats(b, spot.kind).luck - GetFinalStats(a, spot.kind).luck;
      return {
        change: `${spot.name} ${t0.toFixed(1)}초 → ${t1.toFixed(1)}초 · 희귀 +${Pct(luck)}p`,
        gain: t1 < t0 - 1e-9 ? `+${Pct(t0 / t1 - 1)} 빨라짐` : '희귀 확률 상승',
      };
    }
    case 'value': {
      const v0 = GetFinalStats(a, 'fishing').value_mul;
      const v1 = GetFinalStats(b, 'fishing').value_mul;
      return {
        change: `판매가 ×${v0.toFixed(2)} → ×${v1.toFixed(2)}`,
        gain: `수익 +${Pct(v1 / v0 - 1)}`,
      };
    }
    case 'auto': {
      const s0 = CalcAutoSlots(from_level);
      const s1 = CalcAutoSlots(from_level + 1);
      const d0 = CalcAutoDelaySec(from_level);
      const d1 = CalcAutoDelaySec(from_level + 1);
      const delay = Number.isFinite(d0) ? `수령 ${d0.toFixed(1)}초 → ${d1.toFixed(1)}초` : `자동 수령 ${d1.toFixed(1)}초`;
      return {
        change: s1 > s0 ? `자동 슬롯 ${s0} → ${s1}개 · ${delay}` : delay,
        gain: s1 > s0 ? `도우미 +${s1 - s0}` : '수령 빨라짐',
      };
    }
    case 'rest': {
      const h0 = GetOfflineCapHours(a);
      const h1 = GetOfflineCapHours(b);
      return {
        change: `오프라인 상한 ${h0}시간 → ${h1}시간`,
        gain: `+${h1 - h0}시간`,
      };
    }
    case 'bag': {
      const c0 = CalcBagCapacity(from_level);
      const c1 = CalcBagCapacity(from_level + 1);
      return {
        change: `가방 ${c0}칸 → ${c1}칸`,
        gain: `+${c1 - c0}칸`,
      };
    }
  }
}
