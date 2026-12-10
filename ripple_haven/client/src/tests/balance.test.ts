import {
  ALMANAC_REWARD_VALUE,
  DECOR_BALANCE,
  ITEM_VALUE,
  LOOT_POOLS,
  PITY_BALANCE,
  RARITY_WEIGHT,
  SPOT_BALANCE,
  TOOL_EFFECT,
  UPGRADE_BALANCE,
} from '../config/balance';
import { SPOT_CONFIG } from '../config/spotConfig';
import { ALMANAC_MILESTONES, ALMANAC_SETS } from '../data/almanac';
import { DECOR_DEFS } from '../data/decor';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';
import { SPOT_MAP } from '../data/spots';
import { UPGRADE_DEFS } from '../data/upgrades';
import { RollSpotLoot } from '../game/lootSystem';
import { CreateDefaultSave, MigrateSave } from '../game/saveSchema';
import { GetSpotLuck } from '../game/bonusSystem';
import { GetDecorLockSpot } from '../game/decorSystem';
import { GetSpotDuration } from '../game/spotSystem';
import { CalcDurationMul, GetUpgradeCost, GetUpgradeLockSpot, UpgradeLockText } from '../game/upgradeSystem';
import { Game } from '../game/game';
import { GetBasePrice } from '../game/inventorySystem';
import type { UpgradeId } from '../core/types';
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

T('도구 손질(낚싯대·채집망·도끼)은 최대 레벨까지 매 레벨 실제로 빨라진다 (하한에 일찍 닿지 않음)', () => {
  for (const id of ['rod', 'net', 'axe'] as const) {
    const max = UPGRADE_BALANCE[id].max_level;
    for (let lv = 1; lv <= max; lv++) {
      Expect(CalcDurationMul(lv) < CalcDurationMul(lv - 1) - 1e-9, `${id} Lv.${lv} 에서 더 빨라지지 않음 (하한 ${TOOL_EFFECT.min_duration_mul})`);
    }
  }
});

T('도구는 자기 스팟 종류에만 듣는다: 낚싯대 = 낚시, 채집망 = 채집, 도끼 = 벌목 (2026-12-08 분리)', () => {
  const cases: [UpgradeId, string, string[]][] = [
    ['rod', 'dock', ['flower_bush', 'lumber']],
    ['net', 'flower_bush', ['dock', 'lumber']],
    ['axe', 'lumber', ['dock', 'flower_bush']],
  ];
  for (const [up, hit, others] of cases) {
    const save = CreateDefaultSave(0);
    const before = Object.fromEntries([hit, ...others].map((id) => [id, { dur: GetSpotDuration(SPOT_MAP[id], save), luck: GetSpotLuck(save, SPOT_MAP[id].kind) }]));
    save.upgrades[up] = 5;
    Expect(GetSpotDuration(SPOT_MAP[hit], save) < before[hit].dur, `${up}: ${hit} 시간 단축`);
    Expect(GetSpotLuck(save, SPOT_MAP[hit].kind) > before[hit].luck, `${up}: ${hit} 희귀 상승`);
    for (const id of others) {
      Expect(GetSpotDuration(SPOT_MAP[id], save) === before[id].dur, `${up}: ${id} 시간은 그대로`);
      Expect(GetSpotLuck(save, SPOT_MAP[id].kind) === before[id].luck, `${up}: ${id} 희귀는 그대로`);
    }
  }
});

T('흥정은 자기 상점 품목에만 듣는다: 생선가게 = 어종, 잡화점 = 채집물·목재 (2026-12-08 분리)', () => {
  const fish = ITEM_DEFS.find((i) => i.spot_type === 'fishing')!;
  const gather = ITEM_DEFS.find((i) => i.spot_type === 'gathering')!;
  const wood = ITEM_DEFS.find((i) => i.spot_type === 'chopping')!;
  const save = CreateDefaultSave(0);
  const p0 = [fish, gather, wood].map((i) => GetBasePrice(save, i.id));
  save.upgrades.haggle_fish = 4;
  Expect(GetBasePrice(save, fish.id) > p0[0], '생선가게 흥정: 어종 판매가 상승');
  Expect(GetBasePrice(save, gather.id) === p0[1] && GetBasePrice(save, wood.id) === p0[2], '생선가게 흥정: 채집물·목재는 그대로');
  save.upgrades.haggle_fish = 0;
  save.upgrades.haggle_general = 4;
  Expect(GetBasePrice(save, fish.id) === p0[0], '잡화점 흥정: 어종은 그대로');
  Expect(GetBasePrice(save, gather.id) > p0[1] && GetBasePrice(save, wood.id) > p0[2], '잡화점 흥정: 채집물·목재 판매가 상승');
});

T('손질·흥정은 적용되는 스팟을 하나라도 열어야 산다 (벌목장 전 도끼 손질 불가)', () => {
  const game = new Game(CreateDefaultSave(0));
  game.save.gold = 1_000_000;
  Expect(GetUpgradeLockSpot(game.save, 'axe') === '벌목장', '도끼: 벌목장이 잠겨 있으면 잠김');
  Expect(!game.BuyUpgrade('axe') && game.save.upgrades.axe === 0, '도끼: 벌목장 전에는 구매 실패');
  for (const id of ['rod', 'net', 'haggle_fish', 'haggle_general', 'auto'] as const) {
    Expect(GetUpgradeLockSpot(game.save, id) === null, `${id}: 처음부터 살 수 있음`);
  }
  game.save.spots.lumber.unlocked = true;
  Expect(game.BuyUpgrade('axe') && game.save.upgrades.axe === 1, '도끼: 벌목장을 열면 구매 가능');
  Expect(UpgradeLockText('벌목장') === '「벌목장」을 열면 살 수 있어요' && UpgradeLockText('나무 부두') === '「나무 부두」를 열면 살 수 있어요', '을/를');
});

T('작업 보너스 꾸미기도 그 종류의 스팟을 열어야 산다 (벌목장 전 노랑 텐트 불가)', () => {
  const game = new Game(CreateDefaultSave(0));
  game.save.gold = 1_000_000;
  const chopping = DECOR_DEFS.filter((d) => d.bonus_target === 'chopping');
  Expect(chopping.length > 0 && chopping.every((d) => GetDecorLockSpot(game.save, d) === '벌목장'), '벌목 꾸미기: 벌목장이 잠겨 있으면 잠김');
  Expect(!game.BuyDecor('tent_yellow') && !game.save.decor_inventory.tent_yellow, '노랑 텐트: 벌목장 전에는 구매 실패');
  for (const d of DECOR_DEFS.filter((x) => x.bonus_target !== 'chopping')) {
    Expect(GetDecorLockSpot(game.save, d) === null, `${d.id}: 처음부터 살 수 있음`);
  }
  game.save.spots.lumber.unlocked = true;
  Expect(game.BuyDecor('tent_yellow') && game.save.decor_inventory.tent_yellow === 1, '노랑 텐트: 벌목장을 열면 구매 가능');
});

T('v8 세이브의 도구 손질·흥정 솜씨 레벨은 나뉜 업그레이드에 그대로 이어진다', () => {
  const raw = JSON.parse(JSON.stringify(CreateDefaultSave(0)));
  raw.version = 8;
  for (const id of ['rod', 'net', 'axe', 'haggle_fish', 'haggle_general']) {
    delete raw.upgrades[id];
  }
  raw.upgrades.tool = 7;
  raw.upgrades.value = 12;
  const save = MigrateSave(raw, 0)!;
  Expect(save.upgrades.rod === 7 && save.upgrades.net === 7 && save.upgrades.axe === 7, '도구 7 → 낚싯대·채집망·도끼 7');
  Expect(save.upgrades.haggle_fish === 12 && save.upgrades.haggle_general === 12, '흥정 12 → 생선가게·잡화점 12');
  Expect(!('tool' in save.upgrades) && !('value' in save.upgrades), '예전 id 는 남기지 않는다');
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

// ── 전설 천장 (2026-12-07) ──

T('전설 천장: 도감에 없는 전설은 정해진 횟수 안에 반드시 나오고, 얻으면 횟수가 0 으로 돌아간다', () => {
  const save = CreateDefaultSave(0);
  const def = SPOT_MAP.pond; // 고래상어 (가장 낮은 확률)
  const never = () => 0; // 늘 첫 칸(일반)만 뽑히는 난수
  let got = -1;
  for (let i = 1; i <= PITY_BALANCE.legendary_rolls; i++) {
    if (ITEM_MAP[RollSpotLoot(save, def, 0, never)].rarity === 'legendary') {
      got = i;
      break;
    }
  }
  Expect(got === PITY_BALANCE.legendary_rolls, `천장 횟수째에 전설 확정 (실제 ${got})`);
  Expect(save.legend_pity.pond === undefined, '전설을 얻으면 횟수 초기화');
});

T('전설 천장: 이미 도감에 있는 전설은 세지 않는다 · 세이브에 횟수가 남는다', () => {
  const save = CreateDefaultSave(0);
  const def = SPOT_MAP.pond;
  save.almanac.whale_shark = { discovered: true, count: 1, first_acquired_at: 1, last_acquired_at: 1, seen: true };
  for (let i = 0; i < PITY_BALANCE.legendary_rolls + 10; i++) {
    Expect(ITEM_MAP[RollSpotLoot(save, def, 0, () => 0)].rarity !== 'legendary', '도감에 있으면 확정 없음');
  }
  Expect(save.legend_pity.pond === undefined, '세지 않음');
  const fresh = CreateDefaultSave(0);
  for (let i = 0; i < 5; i++) {
    RollSpotLoot(fresh, SPOT_MAP.beach, 0, () => 0);
  }
  const loaded = MigrateSave(JSON.parse(JSON.stringify(fresh)), 0);
  Expect(loaded?.legend_pity.beach === 5, `저장 후 불러와도 횟수 유지 (실제 ${loaded?.legend_pity.beach})`);
});
