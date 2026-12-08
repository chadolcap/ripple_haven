import { FEED_BALANCE, HELPER_ENERGY_BALANCE } from '../config/balance';
import { FEED_MAP } from '../data/feeds';
import { Game } from '../game/game';
import {
  FeedHelper,
  GetFeedOptions,
  GetFeedStorageItemCount,
  GetSpotHelper,
  IsHelperAsleep,
  MoveToBag,
  MoveToFeedStorage,
} from '../game/helperSystem';
import { GetBagCount, SellAllAtShop } from '../game/inventorySystem';
import { ComputeOfflineProgress } from '../game/offline';
import { CreateDefaultSave, MigrateSave } from '../game/saveSchema';
import { Expect, Test, type TestCase } from './testKit';

/**
 * 동물 도우미 일하는 시간 · 먹이 · 먹이 보관함 (2026-12-04)
 * 실행: npm test
 */

export const TESTS: TestCase[] = [];
const T = (name: string, run: () => void) => Test(TESTS, name, run);

const NOW = 1_700_000_000_000;
const H = 3600;

/** 오차 tol 안에서 같은지 */
function Near(actual: number, expected: number, tol: number, msg: string): void {
  Expect(Math.abs(actual - expected) <= tol, `${msg}: 기대 ${expected}, 실제 ${actual}`);
}

/** 자동 슬롯이 넉넉한 새 세이브 */
function NewGame(): Game {
  const save = CreateDefaultSave(NOW);
  save.upgrades.auto = 6;
  return new Game(save);
}

/** 큰 간격으로 시간을 흘린다 (Catchup 은 작은 간격으로 나눠 진행) */
function Run(game: Game, sec: number): void {
  game.Catchup(sec, NOW);
}

// ── 동물 단위 일하는 시간 ──

T('자동을 켜면 그 동물이 처음 3시간을 받고, 동물마다 따로 줄어든다', () => {
  const game = NewGame();
  game.ToggleAuto('dock', NOW); // 토끼
  const save = game.save;
  Expect(GetSpotHelper(save, 'dock') === 'rabbit', '나무 부두 = 토끼');
  Near(save.helpers.rabbit.work_left_sec, HELPER_ENERGY_BALANCE.start_sec, 1e-6, '토끼 처음 3시간');
  // 처음 시간의 절반만 일한다 (수치가 바뀌어도 잠들지 않게). 너무 오래 돌리면 가방이 차서 자동이 쉬므로 10분까지만
  const worked = Math.min(HELPER_ENERGY_BALANCE.start_sec / 2, 10 * 60);
  Run(game, worked);
  Near(save.helpers.rabbit.work_left_sec, HELPER_ENERGY_BALANCE.start_sec - worked, 0.5, '토끼만 줄어듦');
  Expect(!save.helpers.squirrel.started && save.helpers.squirrel.work_left_sec === 0, '다람쥐는 아직 일하지 않음');
});

T('3시간을 다 쓰면 잠들어 자동이 멈추고, 껐다 켜도 다시 채워지지 않는다', () => {
  const game = NewGame();
  game.ToggleAuto('dock', NOW);
  const save = game.save;
  save.helpers.rabbit.work_left_sec = 30;
  Run(game, 40);
  Expect(IsHelperAsleep(save, 'rabbit'), '잠듦');
  Expect(game.DrainEvents().some((e) => e.type === 'helper_sleep' && e.helper === 'rabbit'), '잠듦 이벤트');
  // 진행 중이던 회차는 끝나도 자동 수령·새 회차가 없다
  const st = save.spots.dock;
  Run(game, 60);
  Expect(st.phase !== 'WORKING', `잠든 뒤 새 회차 없음 (${st.phase})`);
  const before = GetBagCount(save);
  Run(game, 60);
  Expect(GetBagCount(save) === before, '잠든 동안 자동 수령 없음');
  game.ToggleAuto('dock', NOW); // 끄기
  game.ToggleAuto('dock', NOW); // 다시 켜기
  Expect(IsHelperAsleep(save, 'rabbit'), '껐다 켜도 잠든 그대로');
});

T('배정표를 바꾸면 그 스팟의 일하는 시간을 새 동물이 쓴다', () => {
  const game = NewGame();
  const save = game.save;
  save.spot_helpers.dock = 'fox';
  save.spot_helpers.beach = 'rabbit';
  game.ToggleAuto('dock', NOW);
  Run(game, 100);
  Expect(save.helpers.fox.started && save.helpers.fox.work_left_sec < HELPER_ENERGY_BALANCE.start_sec, '여우가 일함');
  Expect(!save.helpers.rabbit.started, '토끼는 쉼');
});

// ── 먹이 주기 ──

T('먹이 순서: 일반 3시간 < 희귀 6시간 < 에픽 12시간 < 보부상 사료 24시간, 1개씩 줄어든다', () => {
  const cases: [string, number][] = [
    ['minnow', HELPER_ENERGY_BALANCE.feed_sec.common ?? 0],
    ['trout', HELPER_ENERGY_BALANCE.feed_sec.rare ?? 0],
    ['golden_carp', HELPER_ENERGY_BALANCE.feed_sec.epic ?? 0],
    ['turtle_feed', FEED_BALANCE.turtle_feed.work_sec],
  ];
  for (const [id, sec] of cases) {
    const save = CreateDefaultSave(NOW);
    save.helpers.rabbit = { work_left_sec: 0, started: true, fed_count: 0 };
    const from = FEED_MAP[id] ? 'storage' : 'bag';
    if (from === 'storage') {
      save.feed_storage[id] = 2;
    } else {
      save.inventory[id] = 2;
    }
    const r = FeedHelper(save, 'rabbit', from, id);
    Expect(r.ok && r.work_sec === sec, `${id} → ${r.work_sec}`);
    Near(save.helpers.rabbit.work_left_sec, sec, 1e-6, `${id} 일하는 시간`);
    Expect((from === 'storage' ? save.feed_storage[id] : save.inventory[id]) === 1, `${id} 1개 줄어듦`);
    Expect(save.helpers.rabbit.fed_count === 1, '먹은 횟수 기록');
  }
});

T('깨어 있을 때 · 먹을 수 없는 아이템 · 보유 0개는 먹이 주기 실패', () => {
  const save = CreateDefaultSave(NOW);
  save.inventory.minnow = 1;
  save.inventory.pebble = 1;
  save.helpers.rabbit = { work_left_sec: 100, started: true, fed_count: 0 };
  Expect(FeedHelper(save, 'rabbit', 'bag', 'minnow').reason === 'awake', '깨어 있음');
  save.helpers.rabbit.work_left_sec = 0;
  Expect(FeedHelper(save, 'rabbit', 'bag', 'pebble').reason === 'not_edible', '조약돌은 못 먹음');
  Expect(FeedHelper(save, 'rabbit', 'bag', 'whale_shark').reason === 'not_edible', '전설은 못 먹음');
  Expect(FeedHelper(save, 'rabbit', 'storage', 'minnow').reason === 'none', '보관함에 없음');
  Expect(FeedHelper(save, 'rabbit', 'bag', 'turtle_feed').reason === 'not_edible', '사료는 가방에서 주지 않음');
  Expect(save.inventory.minnow === 1 && IsHelperAsleep(save, 'rabbit'), '실패하면 아무것도 바뀌지 않음');
});

T('먹이를 주면 깨어나 자동이 다시 이어진다', () => {
  const game = NewGame();
  game.ToggleAuto('dock', NOW);
  const save = game.save;
  save.helpers.rabbit.work_left_sec = 1;
  Run(game, 30);
  Expect(IsHelperAsleep(save, 'rabbit'), '잠듦');
  save.inventory.minnow = 1;
  Expect(game.FeedHelper('rabbit', 'bag', 'minnow').ok, '먹이');
  Run(game, 60);
  Expect(!IsHelperAsleep(save, 'rabbit') && save.helpers.rabbit.work_left_sec < (HELPER_ENERGY_BALANCE.feed_sec.common ?? 0), '깨어나 다시 일함');
});

// ── 먹이 보관함 · 옮기기 ──

T('가방 → 보관함은 용량 30까지만, 먹을 수 없는 것·전설은 거부, 전체 개수는 그대로', () => {
  const save = CreateDefaultSave(NOW);
  save.bagCapacity = 100;
  save.inventory.minnow = 40;
  save.inventory.pebble = 5;
  save.inventory.whale_shark = 1;
  const moved = MoveToFeedStorage(save, 'minnow', 999);
  Expect(moved === HELPER_ENERGY_BALANCE.storage_capacity, `옮긴 수 ${moved}`);
  Expect(save.inventory.minnow + save.feed_storage.minnow === 40, '전체 개수 그대로');
  Expect(MoveToFeedStorage(save, 'minnow', 1) === 0, '가득 차면 더 못 넣음');
  delete save.feed_storage.minnow;
  Expect(MoveToFeedStorage(save, 'pebble', 1) === 0 && MoveToFeedStorage(save, 'whale_shark', 1) === 0, '못 먹는 것 거부');
  save.feed_storage.turtle_feed = 5;
  Expect(GetFeedStorageItemCount(save) === 0, '사료는 용량에 넣지 않음');
});

T('보관함 → 가방은 가방 빈칸만큼, 사료는 가방으로 보낼 수 없다', () => {
  const save = CreateDefaultSave(NOW);
  save.bagCapacity = 10;
  save.inventory.pebble = 8; // 빈칸 2
  save.feed_storage.minnow = 5;
  save.feed_storage.turtle_feed = 1;
  Expect(MoveToBag(save, 'minnow', 999, NOW) === 2, '빈칸 2개만');
  Expect(save.inventory.minnow === 2 && save.feed_storage.minnow === 3, '나머지는 보관함에');
  save.inventory = {};
  Expect(MoveToBag(save, 'turtle_feed', 1, NOW) === 0, '사료 거부');
});

T('상점 「모두 판매」는 보관함의 먹이를 팔지 않는다', () => {
  const save = CreateDefaultSave(NOW);
  save.inventory.minnow = 3;
  save.feed_storage.minnow = 4;
  SellAllAtShop(save, 'fish', 1, NOW);
  Expect(!save.inventory.minnow && save.feed_storage.minnow === 4, '보관함 4개 그대로');
});

T('먹이 주기 창: 보관함 먼저, 그다음 가방 — 각각 일하는 시간 순서', () => {
  const save = CreateDefaultSave(NOW);
  save.feed_storage = { turtle_feed: 1, trout: 1, minnow: 2 };
  save.inventory = { golden_carp: 1, crucian: 1, pebble: 3 };
  const list = GetFeedOptions(save).map((o) => `${o.from}:${o.id}`);
  Expect(list.join(',') === 'storage:minnow,storage:trout,storage:turtle_feed,bag:crucian,bag:golden_carp', list.join(','));
});

// ── 오프라인 ──

T('오프라인 10시간 + 남은 2시간 → 2시간치만 인정하고 잠든 채 돌아온다', () => {
  const save = CreateDefaultSave(NOW);
  save.upgrades.auto = 1; // 0 레벨은 자동 수령이 없어 오프라인 계산 대상이 아니다
  save.spots.dock.auto = true;
  save.helpers.rabbit = { work_left_sec: 2 * H, started: true, fed_count: 0 };
  save.last_saved_at = NOW;
  const full = CreateDefaultSave(NOW);
  full.upgrades.auto = 1;
  full.spots.dock.auto = true;
  full.helpers.rabbit = { work_left_sec: 24 * H, started: true, fed_count: 0 };
  full.last_saved_at = NOW;
  const later = NOW + 10 * H * 1000;
  ComputeOfflineProgress(save, later);
  ComputeOfflineProgress(full, later);
  const count = (s: typeof save) => Object.values(s.pending_offline?.items ?? {}).reduce((a, b) => a + b, 0);
  Expect(IsHelperAsleep(save, 'rabbit') && save.spots.dock.phase === 'IDLE', '잠들어 쉬는 상태로 복귀');
  const ratio = count(save) / Math.max(1, count(full));
  Expect(ratio > 0.18 && ratio < 0.32, `2시간 / 8시간(상한) ≈ 0.25 → ${ratio.toFixed(2)}`);
  Near(full.helpers.rabbit.work_left_sec, 16 * H, 1, '인정한 8시간(상한)만 줄어듦');
});

// ── 보부상 사료 ──

T('사료 구매: 골드가 모자라면 실패, 사면 먹이 보관함에 들어간다', () => {
  const game = NewGame();
  game.save.gold = 100;
  Expect(!game.BuyFeed('turtle_feed'), '골드 부족');
  game.save.gold = 5000;
  Expect(game.BuyFeed('turtle_feed') && game.save.feed_storage.turtle_feed === 1, '보관함 1개');
  Expect(game.save.gold === 5000 - FEED_MAP.turtle_feed.cost, '골드 차감');
});

// ── 세이브 ──

T('v7 세이브를 불러오면 배정표·보관함이 채워지고, 일하던 동물은 3시간을 받는다', () => {
  const v7 = JSON.parse(JSON.stringify(CreateDefaultSave(NOW))) as Record<string, unknown>;
  v7.version = 7;
  delete v7.helpers;
  delete v7.spot_helpers;
  delete v7.feed_storage;
  (v7.spots as Record<string, { auto: boolean }>).dock.auto = true;
  const save = MigrateSave(v7, NOW)!;
  Expect(save.spot_helpers.dock === 'rabbit' && save.spot_helpers.flower_bush === 'squirrel', '기본 배정표');
  Expect(save.helpers.rabbit.started && save.helpers.rabbit.work_left_sec === HELPER_ENERGY_BALANCE.start_sec, '일하던 토끼 3시간');
  Expect(!save.helpers.fox.started, '일하지 않던 여우는 아직');
  Expect(Object.keys(save.feed_storage).length === 0, '빈 보관함');
});

T('v8 데이터 검증: 겹치는 배정표는 기본값, 보관함은 먹을 수 있는 것만 용량까지', () => {
  const raw = JSON.parse(JSON.stringify(CreateDefaultSave(NOW))) as Record<string, unknown>;
  raw.spot_helpers = { dock: 'fox', beach: 'fox' };
  raw.feed_storage = { minnow: 50, pebble: 3, turtle_feed: 2, nothing: 1 };
  raw.helpers = { rabbit: { work_left_sec: -5, started: true, fed_count: 'x' } };
  const save = MigrateSave(raw, NOW)!;
  Expect(save.spot_helpers.dock === 'rabbit' && save.spot_helpers.beach === 'fox', '겹치면 기본 배정');
  Expect(save.feed_storage.minnow === HELPER_ENERGY_BALANCE.storage_capacity && !save.feed_storage.pebble && save.feed_storage.turtle_feed === 2 && !save.feed_storage.nothing, JSON.stringify(save.feed_storage));
  Expect(save.helpers.rabbit.work_left_sec === 0 && save.helpers.rabbit.fed_count === 0, '음수·문자열 정리');
});
