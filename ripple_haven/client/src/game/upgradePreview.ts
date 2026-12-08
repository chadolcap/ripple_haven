import { UPGRADE_BALANCE } from '../config/balance';
import type { SaveState, SpotKind, UpgradeId } from '../core/types';
import { SPOT_DEFS } from '../data/spots';
import { UpgradeKinds } from '../data/upgrades';
import { GetFinalStats } from './bonusSystem';
import { GetOfflineCapHours } from './offline';
import { GetSpotDuration } from './spotSystem';
import { CalcAutoDelaySec, CalcAutoSlots, CalcBagCapacity, UPGRADE_MAP } from './upgradeSystem';

/**
 * 업그레이드 레벨업 미리보기 — 배율 대신 플레이어가 화면에서 보는 숫자로 「무엇이 얼마나 좋아지는지」 보여 준다.
 * 세이브의 레벨만 한 단계 올린 복사본으로 실제 계산 함수를 돌리므로 꾸미기·도감 보너스까지 반영된 값이다.
 */
export interface UpgradePreview {
  change: string; // "낚시 스팟 시간 −5% (해안 절벽 14.0초 → 13.3초) · 희귀 +2%p"
  gain: string; // "+5% 빨라짐" (요약 배지)
}

function WithLevel(save: SaveState, id: UpgradeId, level: number): SaveState {
  return { ...save, upgrades: { ...save.upgrades, [id]: level } };
}

const Pct = (v: number) => `${Math.round(v * 100)}%`;

const KIND_LABEL: Record<SpotKind, string> = { fishing: '낚시', gathering: '채집', chopping: '벌목' };

/** from_level → from_level + 1 의 변화. 최대 레벨이면 null */
export function PreviewUpgrade(save: SaveState, id: UpgradeId, from_level: number): UpgradePreview | null {
  const def = UPGRADE_MAP[id];
  if (!def || from_level >= def.max_level) {
    return null;
  }
  const a = WithLevel(save, id, from_level);
  const b = WithLevel(save, id, from_level + 1);
  switch (id) {
    case 'rod':
    case 'net':
    case 'axe': {
      // 2026-12-08 도구 분리: 이 도구가 듣는 종류(낚시·채집·벌목)의 스팟 전체에 적용됨을 앞에 밝히고,
      // 그 종류에서 열린 첫 스팟(없으면 그 종류의 첫 스팟)을 괄호 속 예시로 든다
      const kind = UpgradeKinds(id)[0];
      const of_kind = SPOT_DEFS.filter((d) => d.kind === kind);
      const spot = of_kind.find((d) => save.spots[d.id]?.unlocked) ?? of_kind[0];
      const t0 = GetSpotDuration(spot, a);
      const t1 = GetSpotDuration(spot, b);
      const luck = GetFinalStats(b, kind).luck - GetFinalStats(a, kind).luck;
      const label = `${KIND_LABEL[kind]} 스팟`;
      const cut = t1 < t0 - 1e-9 ? `${label} 시간 −${Pct(1 - t1 / t0)} (${spot.name} ${t0.toFixed(1)}초 → ${t1.toFixed(1)}초)` : label;
      return {
        change: `${cut} · 희귀 +${Pct(luck)}p`,
        gain: t1 < t0 - 1e-9 ? `+${Pct(t0 / t1 - 1)} 빨라짐` : '희귀 확률 상승',
      };
    }
    case 'haggle_fish':
    case 'haggle_general': {
      // 생선가게 = 어종, 잡화점 = 채집물·목재 (판매가 배율은 같은 흥정 레벨을 쓰므로 첫 종류로 계산)
      const kind = UpgradeKinds(id)[0];
      const v0 = GetFinalStats(a, kind).value_mul;
      const v1 = GetFinalStats(b, kind).value_mul;
      const what = id === 'haggle_fish' ? '어종' : '채집물·목재';
      return {
        change: `${what} 판매가 ×${v0.toFixed(2)} → ×${v1.toFixed(2)}`,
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
        gain: s1 > s0 ? `도우미 +${s1 - s0}` : s0 >= UPGRADE_BALANCE.auto.max_slots ? `수령 빨라짐 (슬롯은 최대 ${s0}개)` : '수령 빨라짐',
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
