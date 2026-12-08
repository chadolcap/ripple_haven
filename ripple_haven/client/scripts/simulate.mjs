// 밸런스 시뮬레이터 — 실제 게임 로직(Game)으로 플레이를 흉내 내 성장 곡선 리포트를 만든다.
// 사용: npm run simulate              (기본: 적극 플레이 30분 후 방치, 8시간)
// 12차: 수령물은 가방으로 → 적극 플레이 중에는 가방이 절반쯤 차거나 팔아서 다음 구매를 할 수 있으면 생선가게·잡화점에 평소 단가로 판다.
//       방치 중에는 판매하지 않는다 (가방이 넘친 만큼만 할인 판매 — BAG_BALANCE.overflow_sell_ratio). 이벤트 타임 배율은 넣지 않는다 (보수적인 곡선)
//       npm run simulate -- --active=480 --hours=8 --seed=7
// 2026-12-04: 동물 도우미는 일하는 시간(처음 3시간)을 다 쓰면 잠든다. 적극 플레이 중에는 잠들면 바로,
//       방치 중에는 --visit 분마다 들러 잠든 도우미에게 가장 짧은 먹이(보관함 → 가방, 일반부터)를 준다.
//       --visit=0 이면 방치 중에 들르지 않는다 (먹이를 주지 않는 최악의 경우)
// 테스트 패키지 없이 이미 설치된 Vite 로 TS 모듈을 Node 에서 불러온다.
import { createServer } from 'vite';

const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
    const [k, v] = a.slice(2).split('=');
    return [k, v ?? '1'];
  }),
);
const HOURS = Number(args.hours ?? 8);
const ACTIVE_MIN = Number(args.active ?? 30); // 이 시간(분) 동안은 직접 탭, 이후에는 자동 도우미만
const SEED = Number(args.seed ?? 1);
const STEP = 0.25; // 시뮬레이션 간격(초)
const VISIT_MIN = Number(args.visit ?? 60); // 방치 중 들르는 간격(분). 0 = 들르지 않음
const REACTION_SEC = 1.5; // 완료·대기 스팟을 다시 탭하기까지 걸리는 평균 반응 시간
const CHECKPOINTS_MIN = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440];

// 재현 가능한 난수 (mulberry32)
let rng_state = SEED >>> 0;
Math.random = () => {
  rng_state = (rng_state + 0x6d2b79f5) >>> 0;
  let t = rng_state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const server = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const L = (p) => server.ssrLoadModule(p);
  const { Game } = await L('/src/game/game.ts');
  const { CreateDefaultSave } = await L('/src/game/saveSchema.ts');
  const { SPOT_DEFS } = await L('/src/data/spots.ts');
  const { UPGRADE_DEFS, UpgradeKinds } = await L('/src/data/upgrades.ts');
  const { DECOR_DEFS } = await L('/src/data/decor.ts');
  const { ITEM_DEFS } = await L('/src/data/items.ts');
  const { GetUpgradeCost, GetAutoSlots, IsUpgradeAvailable } = await L('/src/game/upgradeSystem.ts');
  const { CheckPlacement } = await L('/src/game/decorSystem.ts');
  const { CalcDurationMul, CalcValueMul } = await L('/src/game/upgradeSystem.ts');
  const { UPGRADE_BALANCE } = await L('/src/config/balance.ts');
  const { GetAlmanacProgress } = await L('/src/game/almanacSystem.ts');
  const { GetFinalStats } = await L('/src/game/bonusSystem.ts');
  const { MAP_ROWS } = await L('/src/data/mapLayout.ts');
  const { GetBagCount, GetShopValue } = await L('/src/game/inventorySystem.ts');
  const { HELPER_ORDER, IsHelperAsleep, GetFeedOptions } = await L('/src/game/helperSystem.ts');

  const T0 = 1_700_000_000_000;
  const game = new Game(CreateDefaultSave(T0));
  const save = game.save;
  let now = T0;
  let sim_sec = 0;
  const next_tap_at = {}; // 스팟별 다음 탭 가능 시각 (반응 시간)
  const milestones = []; // [분, 내용]
  const Mark = (text) => milestones.push([sim_sec / 60, text]);

  // 꾸미기 놓을 자리 찾기 (맵 전체를 훑어 첫 번째 가능한 칸)
  function FindSpot(decor_id) {
    const rows = MAP_ROWS.length;
    const cols = Math.max(...MAP_ROWS.map((r) => r.length));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (CheckPlacement(save, decor_id, c, r, 0, null).ok) {
          return { c, r };
        }
      }
    }
    return null;
  }

  /** 살 수 있는 것 목록 (가장 싼 것부터 산다) */
  function Purchases() {
    const list = [];
    for (const d of UPGRADE_DEFS) {
      const lv = save.upgrades[d.id] ?? 0;
      // 2026-12-08 도구·흥정 분리: 듣는 스팟 종류가 하나도 열리지 않았으면 게임에서도 살 수 없다 (벌목장 전의 도끼 손질 등)
      const kinds = UpgradeKinds(d.id);
      if (!IsUpgradeAvailable(save, d.id)) {
        continue;
      }
      if (lv < d.max_level) {
        // 나뉜 도구·흥정은 「짝을 함께 올리는」 플레이어로 본다: 정렬값 = 값 × 열린 짝 수 (낚싯대·채집망(·도끼) / 생선가게·잡화점).
        //   그냥 가장 싼 것부터 사면 업그레이드 수가 늘어난 만큼 해금 전에 쓰는 골드가 두 배가 되어, 분리 전 곡선과 비교할 수 없다
        const cost = GetUpgradeCost(d, lv);
        const group = kinds.length === 0 ? 1 : UPGRADE_DEFS.filter((u) => {
          const k = UpgradeKinds(u.id);
          const same_group = ['rod', 'net', 'axe'].includes(u.id) === ['rod', 'net', 'axe'].includes(d.id);
          return k.length > 0 && same_group && SPOT_DEFS.some((s) => k.includes(s.kind) && save.spots[s.id].unlocked);
        }).length;
        list.push({ kind: 'up', id: d.id, cost, sort: cost * group, label: `${d.name} Lv.${lv + 1}` });
      }
    }
    for (const def of SPOT_DEFS) {
      if (!save.spots[def.id].unlocked) {
        list.push({ kind: 'unlock', id: def.id, cost: def.unlock_cost, label: `${def.name} 해금` });
      }
    }
    for (const d of DECOR_DEFS) {
      if (d.peddler) {
        continue; // 거북이 보부상 장식은 보너스가 없고 가끔만 팔아 진행 목표에서 뺀다
      }
      const owned = save.placed_decorations.filter((p) => p.decor_id === d.id).length;
      if (owned === 0) {
        list.push({ kind: 'decor', id: d.id, cost: d.cost, label: `${d.name} 배치` });
      }
    }
    return list.sort((a, b) => (a.sort ?? a.cost) - (b.sort ?? b.cost));
  }

  function TryBuy() {
    for (let guard = 0; guard < 20; guard++) {
      const p = Purchases()[0];
      if (!p || save.gold < p.cost) {
        return;
      }
      let ok = false;
      if (p.kind === 'up') {
        ok = game.BuyUpgrade(p.id);
      } else if (p.kind === 'unlock') {
        ok = game.UnlockSpot(p.id);
      } else {
        const pos = FindSpot(p.id);
        ok = !!pos && game.BuyDecor(p.id) && game.PlaceDecor(p.id, pos.c, pos.r, 0, now) !== null;
      }
      if (!ok) {
        return;
      }
      // 동물 도우미는 자동 슬롯이 최대가 되는 레벨도 기록한다 (스팟 7곳을 모두 자동으로 돌리는 시점)
      const slot_max = p.id === 'auto' && p.label.endsWith(`Lv.${UPGRADE_BALANCE.auto.max_slots}`);
      if (p.kind !== 'up' || slot_max || p.label.endsWith('Lv.1') || /Lv\.(5|10|15|20|25|30|40)$/.test(p.label)) {
        Mark(`${p.label} (${p.cost.toLocaleString()} G)`);
      }
    }
  }

  /**
   * 효율 점검 — 다음 레벨 업그레이드가 수익을 몇 % 올리고, 지금 분당 수익으로 몇 분 만에 비용을 회수하는지.
   * 회수 시간이 업그레이드끼리 크게 벌어지면(효율 역전) 한쪽만 사게 되므로 비용 곡선을 조정한다.
   */
  const efficiency_rows = [];
  function CheckEfficiency(minute, per_min) {
    const row = { 분: minute };
    for (const d of UPGRADE_DEFS.filter((u) => UpgradeKinds(u.id).length > 0)) {
      const lv = save.upgrades[d.id];
      if (lv >= d.max_level) {
        row[d.name] = '최대';
        continue;
      }
      // 도구: 소요 시간 단축 → 같은 시간에 더 많이 / 흥정: 판매가 상승
      const gain = ['rod', 'net', 'axe'].includes(d.id)
        ? CalcDurationMul(lv) / CalcDurationMul(lv + 1) - 1
        : CalcValueMul(lv + 1) / CalcValueMul(lv) - 1;
      const cost = GetUpgradeCost(d, lv);
      row[d.name] = gain > 1e-9 ? `+${(gain * 100).toFixed(1)}% / ${(cost / Math.max(1, per_min * gain)).toFixed(0)}분` : '효과 없음';
    }
    efficiency_rows.push(row);
  }

  // 잠든 도우미에게 먹이 — 가장 짧은 먹이부터 (희귀·에픽은 아껴 둔다)
  let feed_count = 0;
  let sleep_sec = 0; // 도우미가 잠들어 있던 시간 합 (마리 × 초)
  let last_visit_sec = 0;
  function FeedSleeping() {
    for (const h of HELPER_ORDER) {
      if (!IsHelperAsleep(save, h)) {
        continue;
      }
      const option = GetFeedOptions(save)[0];
      if (option && game.FeedHelper(h, option.from, option.id).ok) {
        feed_count++;
      }
    }
  }

  let sold_gold = 0; // 상점에서 직접 판 골드 (넘친 할인 판매와 구분)
  const rows = [];
  let last_cp_earned = 0;
  let last_cp_min = 0;
  let cp_idx = 0;
  let last_found = 0;
  const total_steps = Math.round((HOURS * 3600) / STEP);
  for (let i = 0; i < total_steps; i++) {
    sim_sec += STEP;
    now = T0 + sim_sec * 1000;
    const active = sim_sec < ACTIVE_MIN * 60;
    if (active) {
      for (const def of SPOT_DEFS) {
        const st = save.spots[def.id];
        if (!st.unlocked || st.phase === 'WORKING') {
          continue;
        }
        next_tap_at[def.id] ??= sim_sec + REACTION_SEC * (0.5 + Math.random());
        if (sim_sec >= next_tap_at[def.id]) {
          game.TapSpot(def.id, now);
          delete next_tap_at[def.id];
        }
      }
    }
    game.Update(now, STEP);
    for (const h of HELPER_ORDER) {
      if (IsHelperAsleep(save, h)) {
        sleep_sec += STEP;
      }
    }
    if (active || (VISIT_MIN > 0 && sim_sec - last_visit_sec >= VISIT_MIN * 60)) {
      if (!active) {
        last_visit_sec = sim_sec;
      }
      FeedSleeping();
    }
    if (i % 4 === 0) {
      game.ClaimAlmanacReward(null, now);
      if (active) {
        // 가방이 절반쯤 찼거나, 팔면 다음 구매(가장 싼 것)를 살 수 있을 때 판다
        const bag_value = GetShopValue(save, 'fish', 1) + GetShopValue(save, 'general', 1);
        const next_cost = Purchases()[0]?.cost ?? Infinity;
        if (GetBagCount(save) >= save.bagCapacity * 0.5 || (bag_value > 0 && save.gold < next_cost && save.gold + bag_value >= next_cost)) {
          sold_gold += game.SellToShop('fish', null, 1, now).gold + game.SellToShop('general', null, 1, now).gold;
        }
      }
      TryBuy();
    }
    game.DrainEvents();
    const found = GetAlmanacProgress(save).found;
    if (found !== last_found) {
      if ([7, 14, 21, 24, 26, 27].includes(found)) {
        Mark(`도감 ${found}/${ITEM_DEFS.length}`);
      }
      last_found = found;
    }
    while (cp_idx < CHECKPOINTS_MIN.length && sim_sec >= CHECKPOINTS_MIN[cp_idx] * 60) {
      const m = CHECKPOINTS_MIN[cp_idx];
      const per_min = (save.total_earned - last_cp_earned) / Math.max(1e-9, m - last_cp_min);
      const fs = GetFinalStats(save, 'fishing');
      rows.push({
        분: m,
        보유골드: Math.round(save.gold),
        누적수익: Math.round(save.total_earned),
        '분당수익(구간)': Math.round(per_min),
        도구: `${save.upgrades.rod}/${save.upgrades.net}/${save.upgrades.axe}`, // 낚싯대/채집망/도끼
        흥정: `${save.upgrades.haggle_fish}/${save.upgrades.haggle_general}`, // 생선가게/잡화점
        도우미: save.upgrades.auto,
        정비: save.upgrades.rest,
        '스팟': SPOT_DEFS.filter((d) => save.spots[d.id].unlocked).length,
        '자동': GetAutoSlots(save),
        '꾸미기': save.placed_decorations.length,
        '도감': `${found}/${ITEM_DEFS.length}`,
        '시간배율': fs.duration_mul.toFixed(2),
        '가치배율': fs.value_mul.toFixed(2),
        가방: `${GetBagCount(save)}/${save.bagCapacity}`,
        '판매·넘침': `${Math.round(sold_gold)}·${Math.round(save.shopState.fish.total_sales + save.shopState.general.total_sales - sold_gold)}`,
        '먹이·잠(분)': `${feed_count}·${Math.round(sleep_sec / 60)}`,
      });
      if ([5, 15, 30, 60, 120, 240, 480, 1440].includes(m)) {
        CheckEfficiency(m, per_min);
      }
      last_cp_earned = save.total_earned;
      last_cp_min = m;
      cp_idx++;
    }
  }

  console.log(`\n=== 밸런스 시뮬레이션 (적극 플레이 ${ACTIVE_MIN}분 → 이후 방치${VISIT_MIN > 0 ? `·${VISIT_MIN}분마다 들러 먹이` : '·들르지 않음'}, 총 ${HOURS}시간, seed ${SEED}) ===\n`);
  console.table(rows);
  console.log('\n효율 점검 (다음 레벨: 수익 증가율 / 투자 회수 시간)');
  console.table(efficiency_rows);
  console.log('\n주요 시점');
  for (const [m, text] of milestones) {
    const t = m < 60 ? `${m.toFixed(1)}분` : `${(m / 60).toFixed(2)}시간`;
    console.log(`  ${t.padStart(8)}  ${text}`);
  }
  const left = Purchases();
  // 아직 못 얻은 도감 아이템 · 자동으로 돌던 스팟 · 전설 천장 횟수 (도감 완성이 늦어지는 이유 확인용)
  const missing_items = ITEM_DEFS.filter((it) => !save.almanac[it.id]?.discovered).map((it) => `${it.name}(${it.rarity})`);
  const auto_spots = SPOT_DEFS.filter((d) => save.spots[d.id]?.auto).map((d) => d.name);
  console.log(`
도감에 없는 아이템: ${missing_items.join(', ') || '없음'} · 자동 스팟: ${auto_spots.join(', ')} · 전설 천장: ${JSON.stringify(save.legend_pity)}`);
  console.log(`\n남은 구매 목표 ${left.length}개 · 가장 싼 것: ${left[0] ? `${left[0].label} ${left[0].cost.toLocaleString()} G` : '없음'}`);
} finally {
  await server.close();
}
