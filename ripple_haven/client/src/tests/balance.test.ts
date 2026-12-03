import {
  ALMANAC_REWARD_VALUE,
  DECOR_BALANCE,
  ITEM_VALUE,
  LOOT_POOLS,
  RARITY_WEIGHT,
  SPOT_BALANCE,
  UPGRADE_BALANCE,
} from '../config/balance';
import { SPOT_CONFIG } from '../config/spotConfig';
import { ALMANAC_MILESTONES, ALMANAC_SETS } from '../data/almanac';
import { DECOR_DEFS } from '../data/decor';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';
import { UPGRADE_DEFS } from '../data/upgrades';
import { CalcDurationMul, GetUpgradeCost } from '../game/upgradeSystem';
import { Expect, Test, type TestCase } from './testKit';

/**
 * 밸런스 설정 점검 — config/balance.ts 를 고친 뒤 빠진 값·뒤집힌 곡선이 없는지 확인한다.
 * (성장 속도 자체는 `npm run simulate` 로 본다)
 */
export const TESTS: TestCase[] = [];
const T = (name: string, run: () => void) => Test(TESTS, name, run);

T('모든 아이템·데코·도감 보상·스팟에 밸런스 값이 있다', () => {
  for (const item of ITEM_DEFS) {
    Expect(ITEM_VALUE[item.id] > 0, `아이템 가치 없음: ${item.id}`);
  }
  for (const d of DECOR_DEFS) {
    // 거북이 보부상 장식(peddler)은 보너스 없는 장식 전용이라 bonus_value 0 이 정상
    Expect(!!DECOR_BALANCE[d.id] && d.cost > 0 && (d.peddler ? d.bonus_value === 0 : d.bonus_value > 0), `데코 값 없음: ${d.id}`);
  }
  for (const r of [...ALMANAC_MILESTONES, ...ALMANAC_SETS]) {
    Expect(ALMANAC_REWARD_VALUE[r.id] > 0, `도감 보상 값 없음: ${r.id}`);
  }
  for (const id of Object.keys(SPOT_CONFIG)) {
    Expect(!!SPOT_BALANCE[id] && SPOT_BALANCE[id].duration > 0, `스팟 값 없음: ${id}`);
  }
});

T('드롭 풀은 존재하는 아이템만, 양수 가중치로 구성된다', () => {
  for (const [pool, entries] of Object.entries(LOOT_POOLS)) {
    for (const e of entries) {
      const item = ITEM_MAP[e.item_id];
      Expect(!!item, `${pool}: 없는 아이템 ${e.item_id}`);
      const w = e.weight ?? RARITY_WEIGHT[item.rarity];
      Expect(w > 0, `${pool}: ${e.item_id} 가중치 ${w}`);
    }
  }
});

T('모든 아이템이 어딘가의 드롭 풀에 있다 (도감 100% 가능)', () => {
  const in_pool = new Set(Object.values(LOOT_POOLS).flat().map((e) => e.item_id));
  for (const item of ITEM_DEFS) {
    Expect(in_pool.has(item.id), `어느 풀에도 없는 아이템: ${item.id}`);
  }
});

T('처음부터 열린 스팟이 있고, 나중 스팟일수록 해금 비용이 비싸다', () => {
  const list = Object.values(SPOT_BALANCE);
  Expect(list.some((s) => s.unlock_cost <= 0), '처음 열린 스팟 없음');
  const locked = list.filter((s) => s.unlock_cost > 0).sort((a, b) => a.unlock_cost - b.unlock_cost);
  for (let i = 1; i < locked.length; i++) {
    Expect(locked[i].duration >= locked[i - 1].duration, '비싼 스팟이 더 짧다 (해금 순서와 소요 시간이 뒤집힘)');
  }
});

T('업그레이드 비용은 레벨마다 오른다', () => {
  for (const d of UPGRADE_DEFS) {
    for (let lv = 1; lv < d.max_level; lv++) {
      Expect(GetUpgradeCost(d, lv) > GetUpgradeCost(d, lv - 1), `${d.id} Lv.${lv} 비용이 오르지 않음`);
    }
  }
});

T('도구 손질은 최대 레벨까지 매 레벨 실제로 빨라진다 (하한에 일찍 닿지 않음)', () => {
  const max = UPGRADE_BALANCE.tool.max_level;
  for (let lv = 1; lv <= max; lv++) {
    Expect(CalcDurationMul(lv) < CalcDurationMul(lv - 1) - 1e-9, `Lv.${lv} 에서 더 빨라지지 않음 (하한 ${UPGRADE_BALANCE.tool.min_duration_mul})`);
  }
});

T('전설 아이템은 한 번에 1% 미만 확률 (기본 보너스 없이)', () => {
  for (const [pool, entries] of Object.entries(LOOT_POOLS)) {
    const total = entries.reduce((sum, e) => sum + (e.weight ?? RARITY_WEIGHT[ITEM_MAP[e.item_id].rarity]), 0);
    for (const e of entries) {
      if (ITEM_MAP[e.item_id].rarity === 'legendary') {
        const p = (e.weight ?? RARITY_WEIGHT.legendary) / total;
        Expect(p < 0.01, `${pool}: ${e.item_id} 확률 ${(p * 100).toFixed(2)}%`);
      }
    }
  }
});
