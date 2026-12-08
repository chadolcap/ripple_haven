import { PITY_BALANCE } from '../config/balance';
import { GAME_CONFIG } from '../config/gameConfig';
import type { OfflineReport, SaveState } from '../core/types';
import { SPOT_DEFS } from '../data/spots';
import { RecordAcquire } from './almanacSystem';
import { GetFinalStats, GetSpotLuck } from './bonusSystem';
import { ConsumeWork, GetHelperState, GetSpotHelper, IsHelperAsleep, StartHelperWork } from './helperSystem';
import { AddToBag, GetBasePrice } from './inventorySystem';
import { RollSpotLoot } from './lootSystem';
import { GetSpotDuration, StartSpot } from './spotSystem';
import { GetAutoDelaySec } from './upgradeSystem';

/**
 * 오프라인 경과 보상
 *   1) ComputeOfflineProgress : 경과 시간 검증 → 스팟 진행 → 보상 계산 → save.pending_offline 에 보관(합산)
 *   2) ClaimOfflineReward     : 「받기」 시 보관된 보상을 지급 (도감 기록 + 가방 + 골드). 한 번만 지급된다
 * 계산과 지급을 나눠, 받기 전에 창을 닫아도 보상이 사라지거나 두 번 지급되지 않는다.
 *
 * 12차: 도우미가 모은 아이템은 「받기」 때 가방으로 들어간다 (넘치면 평소 단가 50%로 판매).
 *       판매는 플레이어가 생선가게·잡화점에서 직접 한다 (이벤트 타임에 맞춰 팔 수 있게 자동 판매하지 않는다)
 * 2026-12-04: 동물 도우미의 일하는 시간도 오프라인 동안 줄어든다.
 *       스팟마다 인정 시간 = min(오프라인 상한, 그 스팟 동물의 남은 일하는 시간). 다 쓰면 잠든 채로 돌아온다
 */

function AddCount(map: Record<string, number>, id: string, count: number): void {
  if (count > 0) {
    map[id] = (map[id] ?? 0) + count;
  }
}

/** 오프라인 보상 인정 상한(시간) = 기본 + 업그레이드 「쉼터 정비」 + 데코 보너스 */
export function GetOfflineCapHours(save: SaveState): number {
  return GetFinalStats(save, 'fishing').offline_hours;
}

/**
 * - short      : 기준(min_seconds) 미만 → 호출 측에서 Catchup(away_sec) 으로 보충
 * - clock_back : 마지막 저장 시각이 미래 (기기 시계가 뒤로 감) → 보상 없음, 기준 시각을 지금으로 맞춤
 * - no_helpers : 자동 도우미가 없어 보상 없음 (수동 진행 중이던 스팟은 진행 처리됨)
 * - empty      : 도우미는 있었지만 한 사이클도 끝나지 않음
 * - reward     : 보상 발생 → save.pending_offline 에 합산
 */
export type OfflineStatus = 'short' | 'clock_back' | 'no_helpers' | 'empty' | 'reward';

export interface OfflineResult {
  status: OfflineStatus;
  away_sec: number; // 검증된 경과 시간(초). short 일 때 보충용
  added: OfflineReport | null; // 이번에 새로 계산된 보상
}

/** 두 보상을 합친다 (받지 않은 채 여러 번 자리를 비운 경우) */
export function MergeOfflineReports(a: OfflineReport | null, b: OfflineReport): OfflineReport {
  if (!a) {
    return b;
  }
  const items = { ...a.items };
  const item_gold = { ...a.item_gold };
  for (const [id, count] of Object.entries(b.items)) {
    AddCount(items, id, count);
    item_gold[id] = (item_gold[id] ?? 0) + (b.item_gold[id] ?? 0);
  }
  return {
    elapsed_sec: a.elapsed_sec + b.elapsed_sec,
    capped_sec: a.capped_sec + b.capped_sec,
    effective_sec: a.effective_sec + b.effective_sec,
    cap_hours: b.cap_hours,
    gold: a.gold + b.gold,
    items,
    item_gold,
    cycles: a.cycles + b.cycles,
    spot_count: Math.max(a.spot_count, b.spot_count),
    computed_at: b.computed_at,
  };
}

export function ComputeOfflineProgress(save: SaveState, now: number): OfflineResult {
  const cfg = GAME_CONFIG.offline;
  const raw_sec = (now - save.last_saved_at) / 1000;
  if (!Number.isFinite(raw_sec)) {
    save.last_saved_at = now;
    return { status: 'clock_back', away_sec: 0, added: null };
  }
  if (raw_sec < -GAME_CONFIG.save.clock_skew_tolerance_sec) {
    // 기기 시계를 과거로 돌린 경우: 보상 없이 기준 시각만 지금으로 맞춘다
    save.last_saved_at = now;
    return { status: 'clock_back', away_sec: 0, added: null };
  }
  const elapsed_sec = Math.max(0, raw_sec);
  if (elapsed_sec < cfg.min_seconds) {
    return { status: 'short', away_sec: elapsed_sec, added: null };
  }
  const cap_hours = GetOfflineCapHours(save);
  const capped_sec = Math.min(elapsed_sec, cap_hours * 3600);
  const effective_sec = capped_sec * cfg.efficiency;
  const report: OfflineReport = {
    elapsed_sec,
    capped_sec,
    effective_sec,
    cap_hours,
    gold: 0,
    items: {},
    item_gold: {},
    cycles: 0,
    spot_count: 0,
    computed_at: now,
  };

  const delay_sec = GetAutoDelaySec(save);
  for (const def of SPOT_DEFS) {
    const st = save.spots[def.id];
    if (!st || !st.unlocked) {
      continue;
    }
    const helper = GetSpotHelper(save, def.id);
    if (st.auto) {
      StartHelperWork(save, helper);
    }
    const asleep = st.auto && IsHelperAsleep(save, helper);
    // 수동으로 시작해 둔 스팟: 자리를 비운 동안 진행되어 완료되면 수령 대기 상태로 (자동 반복은 없음)
    if (!st.auto || asleep || !Number.isFinite(delay_sec)) {
      if (st.phase === 'WORKING') {
        st.elapsed += capped_sec;
        if (st.elapsed >= st.duration) {
          st.phase = 'COLLECTED';
          st.elapsed = st.duration;
          st.ready_at = now;
          st.wait = 0;
          st.pending_item_id = RollSpotLoot(save, def, GetSpotLuck(save, def.kind));
        }
      }
      continue;
    }
    report.spot_count++;
    const luck = GetSpotLuck(save, def.kind);
    const Add = (item_id: string, count: number) => {
      AddCount(report.items, item_id, count);
      report.item_gold[item_id] = (report.item_gold[item_id] ?? 0) + GetBasePrice(save, item_id) * count;
    };

    // 자리를 비우기 직전 수령 대기 중이던 획득물
    if (st.phase === 'COLLECTED' && st.pending_item_id) {
      Add(st.pending_item_id, 1);
    }

    // 그 동물이 일할 수 있는 만큼만 인정하고, 인정한 시간만큼 일하는 시간을 줄인다
    const work_sec = Math.min(capped_sec, GetHelperState(save, helper).work_left_sec);
    const fell_asleep = ConsumeWork(save, helper, work_sec);
    const spot_effective_sec = work_sec * cfg.efficiency;
    const cycle_sec = GetSpotDuration(def, save) + delay_sec;
    const cycles = cycle_sec > 0 ? Math.floor(spot_effective_sec / cycle_sec) : 0;
    if (cycles > 0) {
      const rolls = Math.min(cycles, cfg.simulate_cap);
      const scale = cycles / rolls;
      const counts: Record<string, number> = {};
      for (let i = 0; i < rolls; i++) {
        AddCount(counts, RollSpotLoot(save, def, luck), 1); // 전설 천장 포함
      }
      for (const [item_id, count] of Object.entries(counts)) {
        Add(item_id, Math.round(count * scale));
      }
      // 굴리지 않고 비율로 환산한 회차도 전설 천장 횟수에 더한다 (도감에 없는 전설이 남은 스팟만)
      // 천장에 닿았으면 한 번 더 굴려 그 전설을 확정해 준다
      if (cycles > rolls && save.legend_pity[def.id] !== undefined) {
        save.legend_pity[def.id] = Math.min(PITY_BALANCE.legendary_rolls - 1, save.legend_pity[def.id] + cycles - rolls);
        if (save.legend_pity[def.id] >= PITY_BALANCE.legendary_rolls - 1 && cycles - rolls >= 1) {
          Add(RollSpotLoot(save, def, luck), 1);
        }
      }
      report.cycles += cycles;
    }

    // 복귀 시점부터 새 회차 시작 (잠들었으면 쉬는 상태로 두고, 먹이를 주면 다시 시작한다)
    if (fell_asleep) {
      st.phase = 'IDLE';
      st.pending_item_id = null;
      st.elapsed = 0;
      st.wait = 0;
      st.ready_at = 0;
    } else {
      StartSpot(st, def, save, now);
    }
  }

  if (report.spot_count === 0) {
    return { status: 'no_helpers', away_sec: elapsed_sec, added: null };
  }
  if (Object.keys(report.items).length === 0) {
    return { status: 'empty', away_sec: elapsed_sec, added: null };
  }
  save.pending_offline = MergeOfflineReports(save.pending_offline, report);
  return { status: 'reward', away_sec: elapsed_sec, added: report };
}

export interface OfflineClaim {
  gold: number; // 지급한 골드 합계 (넘친 아이템 판매 + v6 에서 받지 않은 식당 수익)
  legacy_gold: number; // 그중 v6 스시 식당 수익 (v7 새 보상에서는 0)
  overflow_gold: number; // 그중 가방이 가득 차 판 골드
  stored: number; // 가방에 들어간 아이템 수
  overflow: number; // 가방이 가득 차 판 아이템 수
  items: Record<string, number>;
  new_items: string[]; // 이번 수령으로 처음 발견한 아이템
  milestones: string[]; // 이번 수령으로 달성한 도감 마일스톤
}

/** 보관된 오프라인 보상 지급. 먼저 비우고 지급하므로 연타해도 한 번만 지급된다 */
export function ClaimOfflineReward(save: SaveState, now: number): OfflineClaim | null {
  const p = save.pending_offline;
  if (!p) {
    return null;
  }
  save.pending_offline = null;
  const claim: OfflineClaim = { gold: 0, legacy_gold: 0, overflow_gold: 0, stored: 0, overflow: 0, items: p.items, new_items: [], milestones: [] };
  // 비싼 것부터 가방에 넣는다 → 가방이 모자라면 싼 것이 넘쳐 할인 판매된다
  const order = Object.entries(p.items).sort((a, b) => GetBasePrice(save, b[0]) - GetBasePrice(save, a[0]));
  for (const [item_id, count] of order) {
    const r = RecordAcquire(save, item_id, count, now);
    if (r.is_new) {
      claim.new_items.push(item_id);
    }
    claim.milestones.push(...r.new_milestones.map((m) => m.id));
    const add = AddToBag(save, item_id, count, now); // 넘친 판매 골드는 AddToBag 안에서 지급
    claim.stored += add.stored;
    claim.overflow += add.overflow;
    claim.overflow_gold += add.overflow_gold;
  }
  const legacy_gold = Math.max(0, Math.floor(p.gold));
  save.gold += legacy_gold;
  save.total_earned += legacy_gold;
  claim.legacy_gold = legacy_gold;
  claim.gold = legacy_gold + claim.overflow_gold;
  return claim;
}
