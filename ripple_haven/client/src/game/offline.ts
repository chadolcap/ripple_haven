import { GAME_CONFIG } from '../config/gameConfig';
import type { OfflineReport, SaveState } from '../core/types';
import { SPOT_DEFS } from '../data/spots';
import { GetSpotLuck, GetSpotValueMul } from './bonusSystem';
import { GrantItem, RollLoot } from './lootSystem';
import { GetSpotDuration, StartSpot } from './spotSystem';
import { GetAutoDelaySec } from './upgradeSystem';

function AddCount(map: Record<string, number>, id: string, count: number): void {
  if (count > 0) {
    map[id] = (map[id] ?? 0) + count;
  }
}

/**
 * 오프라인 경과 보상 계산 + 지급
 * - 경과 = (now - last_saved_at), 최대 max_hours 까지만 인정, efficiency 적용
 * - 자동 도우미가 배정된 스팟만 오프라인 동안 일한다
 * - 1사이클 = 소요 시간 + 자동 수령 대기. 사이클 수만큼 확률 굴림(상한 초과분은 비율 환산)
 * @returns 경과 시간이 짧으면 null
 */
export function ApplyOfflineProgress(save: SaveState, now: number): OfflineReport | null {
  const cfg = GAME_CONFIG.offline;
  const elapsed_sec = Math.max(0, (now - save.last_saved_at) / 1000);
  if (elapsed_sec < cfg.min_seconds) {
    return null;
  }
  const capped_sec = Math.min(elapsed_sec, cfg.max_hours * 3600);
  const effective_sec = capped_sec * cfg.efficiency;
  const report: OfflineReport = {
    elapsed_sec,
    capped_sec,
    effective_sec,
    gold: 0,
    items: {},
    cycles: 0,
    spot_count: 0,
    milestones: [],
  };
  // 아이템별 판매 배율 (스팟 종류마다 데코 보너스가 다르므로 획득한 스팟 기준으로 기록)
  const item_value_mul: Record<string, number> = {};

  const delay_sec = GetAutoDelaySec(save);
  for (const def of SPOT_DEFS) {
    const st = save.spots[def.id];
    if (!st || !st.unlocked || !st.auto || !Number.isFinite(delay_sec)) {
      continue;
    }
    report.spot_count++;
    const value_mul = GetSpotValueMul(save, def.kind);
    const luck = GetSpotLuck(save, def.kind);
    const Track = (item_id: string) => {
      item_value_mul[item_id] = Math.max(item_value_mul[item_id] ?? 0, value_mul);
    };

    // 자리를 비우기 직전 수령 대기 중이던 획득물
    if (st.phase === 'COLLECTED' && st.pending_item_id) {
      AddCount(report.items, st.pending_item_id, 1);
      Track(st.pending_item_id);
    }

    const cycle_sec = GetSpotDuration(def, save) + delay_sec;
    const cycles = Math.floor(effective_sec / cycle_sec);
    if (cycles > 0) {
      const rolls = Math.min(cycles, cfg.simulate_cap);
      const scale = cycles / rolls;
      const counts: Record<string, number> = {};
      for (let i = 0; i < rolls; i++) {
        AddCount(counts, RollLoot(def.loot_table, luck), 1);
      }
      for (const [item_id, count] of Object.entries(counts)) {
        AddCount(report.items, item_id, Math.round(count * scale));
        Track(item_id);
      }
      report.cycles += cycles;
    }

    // 복귀 시점부터 새 회차 시작
    StartSpot(st, def, save, now);
  }

  for (const [item_id, count] of Object.entries(report.items)) {
    const result = GrantItem(save, item_id, count, item_value_mul[item_id] ?? 1, now);
    report.gold += result.gold;
    report.milestones.push(...result.new_milestones.map((m) => m.id));
  }
  return report;
}
