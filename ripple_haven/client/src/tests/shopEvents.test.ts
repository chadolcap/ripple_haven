import { GAME_CONFIG } from '../config/gameConfig';
import { BAG_BALANCE } from '../config/balance';
import { GetTile, IsWalkable, IsWaterTile } from '../core/world';
import { ALMANAC_MILESTONES } from '../data/almanac';
import { ITEM_MAP } from '../data/items';
import { MAP_PROPS } from '../data/mapLayout';
import { DEFAULT_SHOP_EVENTS } from '../data/shopEvents';
import { SPOT_DEFS, SPOT_MAP } from '../data/spots';
import { CheckPlacement } from '../game/decorSystem';
import { Game } from '../game/game';
import { AddToBag, GetBagCount, GetBasePrice, GetSellPrice, GetShopValue, SellAllAtShop, SellItems } from '../game/inventorySystem';
import { GrantItem } from '../game/lootSystem';
import { ClaimOfflineReward, ComputeOfflineProgress } from '../game/offline';
import { CreateDefaultSave, MigrateSave } from '../game/saveSchema';
import { CalcBagCapacity } from '../game/upgradeSystem';
import {
  EventScheduleService,
  IsEventOnDate,
  LocalDefaultSource,
  NormalizeShopEvents,
  type EventScheduleSource,
  type ShopEventDef,
} from '../services/eventSchedule';
import { Expect, ExpectClose, Test, type TestCase } from './testKit';

/**
 * 12차 테스트 — 가방 · 생선가게 · 잡화점 · 이벤트 타임 스케줄 · 세이브 v7 · 오프라인 정산
 * 실행: npm test
 */

export const TESTS: TestCase[] = [];
const T = (name: string, run: () => void | Promise<void>) => Test(TESTS, name, run);

const NOW = 1_700_000_000_000;

/** 기기 현지 시각 2026-12-01(화) hh:mm */
function At(hh: number, mm: number, day: number = 1): number {
  return new Date(2026, 11, day, hh, mm, 0, 0).getTime();
}

function NewSave() {
  return CreateDefaultSave(NOW);
}

function DefaultService(): EventScheduleService {
  const svc = new EventScheduleService();
  svc.SetEvents(NormalizeShopEvents(DEFAULT_SHOP_EVENTS).events);
  return svc;
}

// ── 가방 ──

T('수령하면 골드 대신 가방에 들어가고, 도감은 처음 얻을 때 기록된다', () => {
  const save = NewSave();
  const r = GrantItem(save, 'minnow', 1, NOW);
  Expect(r.stored === 1 && r.gold === 0 && r.is_new, `stored ${r.stored}, gold ${r.gold}, new ${r.is_new}`);
  Expect(save.gold === 0 && save.inventory.minnow === 1, '골드 그대로 · 가방 1');
  Expect(save.almanac.minnow?.discovered === true, '도감 기록');
  Expect(!GrantItem(save, 'minnow', 1, NOW).is_new, '두 번째는 신규 아님');
});

T('가방이 가득 차면 넘친 것만 평소 단가의 일부로 바로 팔고, 그 품목 상점 기록에 남긴다', () => {
  const save = NewSave();
  AddToBag(save, 'minnow', save.bagCapacity - 1, NOW);
  const base = GetBasePrice(save, 'wildflower');
  const r = AddToBag(save, 'wildflower', 3, NOW);
  Expect(r.stored === 1 && r.overflow === 2, `stored ${r.stored} overflow ${r.overflow}`);
  const expect_gold = 2 * Math.max(1, Math.floor(base * BAG_BALANCE.overflow_sell_ratio));
  Expect(r.overflow_gold === expect_gold && save.gold === expect_gold, `골드 ${save.gold} / ${expect_gold}`);
  Expect(save.shopState.general.items_sold === 2 && save.shopState.fish.items_sold === 0, '채집물 → 잡화점 기록');
});

T('「큰 가방」 업그레이드로 용량이 늘고 세이브에 반영된다', () => {
  const save = NewSave();
  save.gold = 1_000_000;
  const game = new Game(save);
  Expect(save.bagCapacity === CalcBagCapacity(0), '기본 용량');
  Expect(game.BuyUpgrade('bag') && save.bagCapacity === CalcBagCapacity(1), `용량 ${save.bagCapacity}`);
});

// ── 상점 ──

T('생선가게는 어종만, 잡화점은 채집물만 산다', () => {
  const save = NewSave();
  AddToBag(save, 'trout', 2, NOW);
  AddToBag(save, 'clover', 3, NOW);
  const a = SellItems(save, 'fish', { trout: 2, clover: 3 }, 1, NOW);
  Expect(a.count === 2 && a.rejected === 3 && save.inventory.clover === 3, `생선가게 ${a.count}개 판매, ${a.rejected}개 거절`);
  const b = SellAllAtShop(save, 'general', 1, NOW);
  Expect(b.count === 3 && GetBagCount(save) === 0, '잡화점 전부');
  Expect(save.shopState.fish.items_sold === 2 && save.shopState.general.items_sold === 3, '상점별 기록');
});

T('판매는 가진 만큼만, 같은 요청을 두 번 보내도 두 번 지급하지 않는다', () => {
  const save = NewSave();
  AddToBag(save, 'salmon', 2, NOW);
  const price = GetSellPrice(save, 'salmon');
  Expect(SellItems(save, 'fish', { salmon: 5 }, 1, NOW).gold === price * 2, '1차');
  Expect(SellItems(save, 'fish', { salmon: 5 }, 1, NOW).gold === 0, '2차는 0');
  Expect(save.gold === price * 2, '골드 일치');
});

T('이벤트 배율이 단가에 곱해지고, 더 받은 몫은 이벤트 보너스로 기록된다 (넘침 판매에는 적용 안 됨)', () => {
  const save = NewSave();
  AddToBag(save, 'mackerel', 4, NOW);
  const base = GetBasePrice(save, 'mackerel');
  const price = GetSellPrice(save, 'mackerel', 1.5);
  Expect(price === Math.round(base * 1.5), `단가 ${price}`);
  Expect(GetShopValue(save, 'fish', 1.5) === price * 4, '예상 총액');
  const r = SellAllAtShop(save, 'fish', 1.5, NOW);
  Expect(r.gold === price * 4 && r.event_bonus === (price - base) * 4, `보너스 ${r.event_bonus}`);
  Expect(save.shopState.fish.event_sales === r.event_bonus, '이벤트 매출 기록');
});

// ── 이벤트 스케줄 ──

T('기본 일정: 생선가게 14:00~14:20 ×1.5, 잡화점 15:00~15:20 ×2', () => {
  const r = NormalizeShopEvents(DEFAULT_SHOP_EVENTS);
  Expect(r.rejected === 0 && r.events.length === 2, `${r.events.length}개, 거절 ${r.rejected}`);
  const fish = r.events.find((e) => e.shopType === 'fish')!;
  const general = r.events.find((e) => e.shopType === 'general')!;
  Expect(fish.startTime === '14:00' && fish.endTime === '14:20' && fish.priceMultiplier === 1.5, '생선가게');
  Expect(general.startTime === '15:00' && general.endTime === '15:20' && general.priceMultiplier === 2, '잡화점');
});

T('서버 응답 검증: 잘못된 시간·배율·상점·중복 id·끝≤시작은 버린다', () => {
  const r = NormalizeShopEvents([
    { id: 'ok', shopType: 'fish', startTime: '09:00', endTime: '09:30', priceMultiplier: 2 },
    { id: 'bad_time', shopType: 'fish', startTime: '9:00', endTime: '09:30', priceMultiplier: 2 },
    { id: 'bad_order', shopType: 'fish', startTime: '10:00', endTime: '10:00', priceMultiplier: 2 },
    { id: 'bad_mul', shopType: 'general', startTime: '10:00', endTime: '11:00', priceMultiplier: 1 },
    { id: 'bad_shop', shopType: 'sushi', startTime: '10:00', endTime: '11:00', priceMultiplier: 2 },
    { id: 'ok', shopType: 'general', startTime: '12:00', endTime: '12:10', priceMultiplier: 2 },
    'not an object',
  ]);
  Expect(r.events.length === 1 && r.events[0].id === 'ok' && r.rejected === 6, `통과 ${r.events.length}, 거절 ${r.rejected}`);
  Expect(NormalizeShopEvents({ nope: 1 }).events.length === 0, '배열이 아니면 빈 목록');
});

T('날짜 조건: 특정일 · 요일 · 기간 · 끄기', () => {
  const base: ShopEventDef = { id: 'x', shopType: 'fish', title: 't', startTime: '10:00', endTime: '11:00', priceMultiplier: 2 };
  const tue = At(12, 0, 1); // 2026-12-01 화요일
  Expect(IsEventOnDate(base, tue), '조건 없음 = 매일');
  Expect(IsEventOnDate({ ...base, date: '2026-12-01' }, tue) && !IsEventOnDate({ ...base, date: '2026-12-02' }, tue), '특정일');
  Expect(IsEventOnDate({ ...base, weekdays: [2] }, tue) && !IsEventOnDate({ ...base, weekdays: [0, 6] }, tue), '요일 (화=2)');
  Expect(IsEventOnDate({ ...base, startDate: '2026-11-30', endDate: '2026-12-01' }, tue), '기간 안');
  Expect(!IsEventOnDate({ ...base, startDate: '2026-12-02' }, tue) && !IsEventOnDate({ ...base, endDate: '2026-11-30' }, tue), '기간 밖');
  Expect(!IsEventOnDate({ ...base, enabled: false }, tue), '꺼진 일정');
});

T('진행 중 · 예정 · 종료와 남은 시간, 단가 배율', () => {
  const svc = DefaultService();
  const before = svc.GetStatus('fish', At(13, 50));
  Expect(!before.active && before.next?.def.startTime === '14:00' && before.multiplier === 1, '시작 전');
  ExpectClose(before.next!.remain_sec, 600, '시작까지 10분');
  const during = svc.GetStatus('fish', At(14, 5));
  Expect(!!during.active && during.multiplier === 1.5, '진행 중');
  ExpectClose(during.active!.remain_sec, 15 * 60, '끝까지 15분');
  const after = svc.GetStatus('fish', At(14, 20));
  Expect(!after.active && !after.next && after.multiplier === 1, '14:20 정각에 끝 (끝 시각 미포함)');
  Expect(svc.GetMultiplier('general', At(15, 10)) === 2 && svc.GetMultiplier('fish', At(15, 10)) === 1, '상점별로 따로');
  const today = svc.GetTodayEvents(At(14, 5));
  Expect(today.length === 2 && today[0].phase === 'active' && today[1].phase === 'upcoming', '오늘 목록 (시작 순)');
});

T('같은 상점 일정이 겹치면 배율이 큰 쪽을 쓴다', () => {
  const svc = new EventScheduleService();
  svc.SetEvents(NormalizeShopEvents([
    { id: 'a', shopType: 'general', startTime: '10:00', endTime: '11:00', priceMultiplier: 1.5 },
    { id: 'b', shopType: 'general', startTime: '10:30', endTime: '10:40', priceMultiplier: 3 },
  ]).events);
  Expect(svc.GetMultiplier('general', At(10, 35)) === 3 && svc.GetMultiplier('general', At(10, 45)) === 1.5, '겹침');
});

T('디버그: 강제 진행과 가상 시각', () => {
  const svc = DefaultService();
  const real = At(9, 0);
  svc.SetDebugForce('general', 2.5);
  const forced = svc.GetStatus('general', real);
  Expect(forced.forced && forced.multiplier === 2.5, '강제 진행');
  svc.SetDebugForce('general', null);
  Expect(svc.GetMultiplier('general', real) === 1, '해제');
  Expect(svc.SetDebugClock('14:10', real) && svc.GetMultiplier('fish', real) === 1.5, '가상 시각 14:10 → 생선가게 진행 중');
  Expect(!svc.SetDebugClock('25:00', real), '잘못된 시각');
  svc.SetDebugClock(null, real);
  Expect(svc.GetMultiplier('fish', real) === 1, '실제 시각으로');
});

T('일정 소스가 실패하거나 비어 있으면 기본 일정으로 대체한다', async () => {
  const broken: EventScheduleSource = { name: 'api', Load: () => Promise.reject(new Error('down')) };
  const svc = new EventScheduleService();
  const r = await svc.Load(broken, new LocalDefaultSource(DEFAULT_SHOP_EVENTS));
  Expect(r.from === 'local' && r.count === 2 && svc.GetEvents().length === 2, `대체 ${r.from} ${r.count}`);
  const empty: EventScheduleSource = { name: 'api', Load: () => Promise.resolve([]) };
  const r2 = await svc.Load(empty, new LocalDefaultSource(DEFAULT_SHOP_EVENTS));
  Expect(r2.from === 'local', '빈 응답도 대체');
});

// ── 세이브 v7 ──

T('v6 세이브 → v7: 판매 기록을 품목별로 나누고, 스시 접시는 골드로 정산, 알림 기록 기본값', () => {
  const v6 = {
    ...NewSave(),
    version: 6,
    gold: 100,
    shopState: undefined,
    eventNotice: undefined,
    npcShopState: { total_sales: 300, items_sold: 4, sold_by_item: { minnow: 3, wildflower: 1 }, last_sold_at: NOW },
    sushiShopState: {
      level: 2,
      counter: { menu_id: 'basic_nigiri', phase: 'ready', elapsed: 6, duration: 6 },
      auto_slots: [{ menu_id: 'basic_nigiri', enabled: true, cook: { menu_id: 'flower_inari', phase: 'cooking', elapsed: 1, duration: 5 } }],
    },
  };
  const save = MigrateSave(v6, NOW)!;
  Expect(save.version === GAME_CONFIG.save.version, '버전 (현재 버전으로 올라감)');
  Expect(save.gold === 100 + 18 + 11, `정산 골드 ${save.gold}`);
  Expect(!('sushiShopState' in save) || (save as unknown as Record<string, unknown>).sushiShopState === undefined, '스시 데이터 제거');
  Expect(save.shopState.fish.items_sold === 3 && save.shopState.general.items_sold === 1, '판매 수 나눔');
  Expect(save.shopState.fish.total_sales + save.shopState.general.total_sales === 300, '골드 합 유지');
  Expect(save.eventNotice.seen_date === '', '알림 기록 기본값');
});

T('v7 데이터 검증: 상점 기록·알림 날짜가 이상하면 바로잡는다', () => {
  const raw = {
    ...NewSave(),
    shopState: { fish: { total_sales: -3, items_sold: 2.7, sold_by_item: { minnow: 2, nope: 9 } }, general: 'x' },
    eventNotice: { seen_date: '어제' },
  };
  const save = MigrateSave(raw, NOW)!;
  Expect(save.shopState.fish.total_sales === 0 && save.shopState.fish.items_sold === 2 && !('nope' in save.shopState.fish.sold_by_item), '생선가게 기록');
  Expect(save.shopState.general.items_sold === 0, '잘못된 기록은 빈 기록');
  Expect(save.eventNotice.seen_date === '', '날짜 형식');
});

// ── 오프라인 ──

T('오프라인: 수확은 받을 때 가방으로, 골드는 넘친 판매만 (자동 판매 없음, 두 번 받지 않음)', () => {
  const save = NewSave();
  save.upgrades.auto = 1;
  save.spots.dock.auto = true; // 처음부터 열린 낚시터
  save.last_saved_at = NOW;
  const later = NOW + 3600 * 1000;
  const res = ComputeOfflineProgress(save, later);
  Expect(res.status === 'reward' && save.pending_offline?.gold === 0, `상태 ${res.status}`);
  const items = Object.values(save.pending_offline!.items).reduce((a, b) => a + b, 0);
  const claim = ClaimOfflineReward(save, later)!;
  Expect(claim.stored + claim.overflow === items, '모두 가방 또는 넘침 판매');
  Expect(save.gold === claim.overflow_gold && claim.gold === claim.overflow_gold, `골드 ${save.gold}`);
  Expect(ClaimOfflineReward(save, later) === null, '두 번 받지 않는다');
});

// ── 맵 ──

T('생선가게·잡화점 칸에는 꾸미기를 놓을 수 없고, 운영자도 들어가지 않는다', () => {
  const save = NewSave();
  // 2026-12-04: 두 상점 모두 1×1 칸 — 생선가게 (2,7), 잡화점은 한 칸 띄운 뒤쪽 (2,5)
  Expect(!CheckPlacement(save, 'lantern', 2, 7, 0).ok, '생선가게 (1×1)');
  Expect(!CheckPlacement(save, 'lantern', 2, 5, 0).ok, '잡화점 (1×1, 생선가게 뒤)');
  Expect(CheckPlacement(save, 'lantern', 2, 6, 0).ok, '두 상점 사이 (2,6) 은 꾸밀 수 있다');
  Expect(CheckPlacement(save, 'lantern', 3, 5, 0).ok && CheckPlacement(save, 'lantern', 3, 7, 0).ok, '두 상점 앞 손님 쪽 칸은 비어 있다');
  Expect(CheckPlacement(save, 'lantern', 7, 1, 0).ok && CheckPlacement(save, 'lantern', 8, 1, 0).ok, '예전 잡화점 자리 (7,1)~(8,1) 는 다시 꾸밀 수 있다');
  Expect(CheckPlacement(save, 'flower_bed', 8, 3, 0).ok, '더 예전 잡화점 자리 (7,3)~(8,3) 도 꾸밀 수 있다');
  Expect(!IsWalkable(2, 7) && !IsWalkable(2, 5), '이동 불가');
  Expect(IsWalkable(3, 7) && IsWalkable(3, 5) && IsWalkable(2, 6) && IsWalkable(7, 1) && IsWalkable(8, 3), '앞 칸·사이 칸·예전 자리는 이동 가능');
});

T('새 잡화점 자리 (2,5) 의 데코는 불러올 때 보관함으로 돌아간다', () => {
  const raw = { ...NewSave(), placed_decorations: [{ uid: 'ln', decor_id: 'lantern', col: 2, row: 5, rotation: 0 }] };
  const save = MigrateSave(raw, NOW)!;
  Expect(save.placed_decorations.length === 0 && save.decor_inventory.lantern === 1, '보관함으로');
});

// ── 벌목 (나무 베기) ──

T('벌목 스팟(소나무)은 곰 도우미가 일하고, 처음엔 잠겨 있으며 목재만 나온다', () => {
  const def = SPOT_MAP.lumber;
  Expect(def.kind === 'chopping' && def.helper === 'bear', `종류 ${def.kind} · 도우미 ${def.helper}`);
  Expect(!def.is_unlocked && def.unlock_cost > 0, '해금 필요');
  Expect(!NewSave().spots.lumber.unlocked, '새 세이브에서 잠김');
  Expect(IsWalkable(def.stand_tile.col, def.stand_tile.row), '서는 칸은 걸을 수 있다');
  Expect(!MAP_PROPS.some((p) => (p.col === def.tile.col && p.row === def.tile.row) || (p.col === def.stand_tile.col && p.row === def.stand_tile.row)), '나무·서는 칸에 맵 소품 없음 (나무는 renderer 가 그린다)');
  Expect(def.loot_table.every((l) => ITEM_MAP[l.item_id]?.category === 'wood' && ITEM_MAP[l.item_id]?.spot_type === 'chopping'), '드롭은 모두 목재');
  Expect(ALMANAC_MILESTONES.some((m) => m.category === 'wood' && m.bonus_target === 'chopping'), '목재 도감 완성 보상');
});

T('목재는 잡화점에서 팔고, 생선가게는 받지 않는다', () => {
  const save = NewSave();
  AddToBag(save, 'log', 3, NOW);
  const a = SellItems(save, 'fish', { log: 3 }, 1, NOW);
  Expect(a.count === 0 && a.rejected === 3, '생선가게 거절');
  const price = GetSellPrice(save, 'log');
  const b = SellItems(save, 'general', { log: 3 }, 1, NOW);
  Expect(b.count === 3 && b.gold === price * 3 && GetBagCount(save) === 0, `잡화점 판매 ${b.gold}G`);
});

T('예전 세이브를 불러오면 벌목 터가 잠긴 상태로 추가된다', () => {
  const raw = JSON.parse(JSON.stringify(NewSave()));
  delete raw.spots.lumber;
  const save = MigrateSave(raw, NOW)!;
  Expect(!!save.spots.lumber && !save.spots.lumber.unlocked && save.spots.lumber.phase === 'IDLE', '잠긴 벌목 터');
});

T('벌목은 「벌목장」 한 곳 — 나무 (13,3) 을 베고, 나무·서는 칸에는 꾸미기를 놓을 수 없다', () => {
  const yards = SPOT_DEFS.filter((d) => d.kind === 'chopping');
  Expect(yards.length === 1 && yards[0].id === 'lumber', `벌목 스팟 ${yards.length}곳`);
  const def = yards[0];
  Expect((def.trees ?? []).length >= 1 && def.trees![0].col === 13 && def.trees![0].row === 3, '나무 밑동 (13,3)');
  const save = NewSave();
  for (const t of [...(def.trees ?? []), def.stand_tile]) {
    Expect(!CheckPlacement(save, 'lantern', t.col, t.row, 0).ok, `(${t.col},${t.row}) 꾸미기 불가`);
    Expect(!MAP_PROPS.some((p) => p.col === t.col && p.row === t.row), `(${t.col},${t.row}) 에 맵 소품 없음`);
  }
  Expect(MAP_PROPS.filter((p) => p.sprite.startsWith('pine_')).length === 7, '해안선 소나무 7그루는 풍경으로');
});

T('잠시 있던 소나무 스팟(lumber_2~7)을 연 세이브는 벌목장이 열린 채로 불러온다', () => {
  const raw = JSON.parse(JSON.stringify(NewSave()));
  raw.spots.lumber_3 = { ...raw.spots.lumber, id: 'lumber_3', unlocked: true };
  const save = MigrateSave(raw, NOW)!;
  Expect(save.spots.lumber.unlocked, '벌목장 해금');
  Expect(!('lumber_3' in save.spots), '사라진 스팟 상태는 버린다');
});

// ── 꾸미기 공간 정리 ──

T('바닥 장식(꽃·버섯·수풀 등)은 제거되어 그 칸에 꾸미기를 놓을 수 있고, 모닥불 자리도 비었다', () => {
  const save = NewSave();
  // 2026-12-03 바닥 장식 정리 — 남은 소품은 소나무 · 모닥불 · 스팟 모습(꽃 덤불 · 주황 버섯)뿐
  // (바위 해안에는 바위 (1,9) · 불가사리 (2,9) · 조개 (4,11) 만 다시 배치)
  const removed = /^(flower_|mushroom_red|bush$|stump|bucket)/;
  Expect(!MAP_PROPS.some((p) => removed.test(p.sprite)), '꽃·버섯·수풀·그루터기·양동이 없음');
  Expect(MAP_PROPS.filter((p) => /^(rock|shell_|starfish)/.test(p.sprite)).length === 3, '바위 해안 소품 3개');
  Expect(CheckPlacement(save, 'lantern', 6, 8, 0).ok, '예전 꽃 칸 (6,8) 에 꾸미기 가능');
  Expect(CheckPlacement(save, 'lantern', 7, 6, 0).ok, '예전 그루터기 칸 (7,6) 에 꾸미기 가능');
  // 2026-12-08 모닥불은 맵에서 빠져 보부상 장식이 되었다 — 예전 모닥불 칸 (8,6) 에도 놓을 수 있다
  Expect(!MAP_PROPS.some((p) => p.sprite === 'campfire'), '맵에 모닥불 없음');
  Expect(CheckPlacement(save, 'lantern', 8, 6, 0).ok, '예전 모닥불 칸 (8,6) 에 꾸미기 가능');
});

T('채집 스팟은 섬 가장자리(물과 맞닿은 칸)로 옮겨 가운데를 비운다', () => {
  for (const id of ['flower_bush', 'pine_forest']) {
    const t = SPOT_MAP[id].tile;
    const near_water = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => IsWaterTile(GetTile(t.col + dc, t.row + dr)));
    Expect(near_water, `${id} (${t.col},${t.row}) 물가`);
  }
  const save = NewSave();
  Expect(CheckPlacement(save, 'lantern', 9, 8, 0).ok && CheckPlacement(save, 'lantern', 10, 3, 0).ok, '예전 채집 스팟 자리는 꾸밀 수 있다');
});
