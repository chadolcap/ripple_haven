import { DECOR_BALANCE, DECOR_EXTRA_BALANCE, REMOVED_DECOR_REFUND } from '../config/balance';
import { MoverSortKey, type FootprintBox } from '../core/iso';
import { GetTile, IsWalkable, IsWaterTile } from '../core/world';
import { DECOR_MAP } from '../data/decor';
import { MAP_PROPS, MAP_ROWS } from '../data/mapLayout';
import { SPOT_MAP } from '../data/spots';
import { GetBonuses, GetFinalStats } from '../game/bonusSystem';
import { CheckPlacement } from '../game/decorSystem';
import { Game } from '../game/game';
import { Peddler } from '../game/peddler';
import { GetOfflineCapHours } from '../game/offline';
import { CreateDefaultSave, MigrateSave } from '../game/saveSchema';
import { Expect, ExpectClose, Test, type TestCase } from './testKit';

/**
 * 8차 회귀 테스트 — 깊이 정렬 보정 · 데코 패시브 즉시 반영 · 배치 상태 저장/복원
 * 실행: npm test
 */

export const TESTS: TestCase[] = [];
const T = (name: string, run: () => void) => Test(TESTS, name, run);

const NOW = 1_700_000_000_000;

// ── 깊이 정렬 ──

/** col 방향으로 긴 2×1 (6~8 × 10~11, 해먹 크기 — 예전 2칸 벤치 기준으로 만든 상자), 중심 깊이 17.5 */
const BENCH: FootprintBox = { x0: 6, y0: 10, x1: 8, y1: 11, depth: 17.5 };
/** 2×2 미끼 부스 (2~4 × 6~8), 중심 깊이 10 */
const BOOTH: FootprintBox = { x0: 2, y0: 6, x1: 4, y1: 8, depth: 10 };

T('긴 데코 바로 앞에 선 캐릭터는 데코보다 나중에 그린다', () => {
  const depth = 6.2 + 11.1; // 17.3 < 17.5 — 중심 비교만 하면 뒤로 간다
  Expect(MoverSortKey(6.2, 11.1, depth, [BENCH]) > BENCH.depth, '앞쪽 보정');
});

T('긴 데코 바로 뒤에 선 캐릭터는 데코보다 먼저 그린다', () => {
  const depth = 7.8 + 9.9; // 17.7 > 17.5 — 중심 비교만 하면 앞으로 온다
  Expect(MoverSortKey(7.8, 9.9, depth, [BENCH]) < BENCH.depth, '뒤쪽 보정');
});

T('오른쪽 앞면(+x) 너머의 캐릭터는 앞', () => {
  Expect(MoverSortKey(8.1, 10.2, 18.3, [BENCH]) > BENCH.depth, '+x 앞');
});

T('비껴 선 캐릭터(앞·뒤 조건 동시)와 멀리 있는 캐릭터는 보정하지 않는다', () => {
  ExpectClose(MoverSortKey(8.5, 9.5, 18, [BENCH]), 18, '오른쪽 옆');
  ExpectClose(MoverSortKey(20, 20, 40, [BENCH]), 40, '먼 앞');
  ExpectClose(MoverSortKey(1, 1, 2, [BENCH]), 2, '먼 뒤');
});

T('footprint 안을 지나가는 중이면 원래 깊이', () => {
  ExpectClose(MoverSortKey(7, 10.5, 17.56, [BENCH]), 17.56, '안쪽');
});

T('2×2 데코 주변 4방향', () => {
  Expect(MoverSortKey(3, 8.2, 11.2, [BOOTH]) > BOOTH.depth, '왼쪽 앞');
  Expect(MoverSortKey(4.2, 7, 11.2, [BOOTH]) > BOOTH.depth, '오른쪽 앞');
  Expect(MoverSortKey(3, 5.8, 8.8, [BOOTH]) < BOOTH.depth, '오른쪽 뒤');
  Expect(MoverSortKey(1.8, 7, 8.8, [BOOTH]) < BOOTH.depth, '왼쪽 뒤');
});

T('두 데코 사이에 끼면 뒤 데코보다 앞, 앞 데코보다 뒤', () => {
  const front_box: FootprintBox = { x0: 6, y0: 12, x1: 8, y1: 13, depth: 19.5 };
  const key = MoverSortKey(7, 11.5, 18.5, [BENCH, front_box]);
  Expect(key > BENCH.depth && key < front_box.depth, `키 ${key}`);
});

// ── 데코 패시브 즉시 반영 ──

function RichGame(): Game {
  const save = CreateDefaultSave(NOW);
  save.gold = 100000;
  save.spots.lumber.unlocked = true; // 벌목 꾸미기(통나무 벤치 등)는 벌목장을 열어야 살 수 있다 (2026-12-09)
  return new Game(save);
}

T('배치하면 보너스가 즉시 더해지고, 회수하면 즉시 빠진다', () => {
  const game = RichGame();
  Expect(game.BuyDecor('bench'), '구매');
  const uid = game.PlaceDecor('bench', 6, 10, 0, NOW);
  Expect(uid !== null, '배치 성공');
  // 통나무 벤치 = 벌목 가치 (꾸미기 정리 2026-12-03)
  ExpectClose(GetBonuses(game.save, 'chopping').value, DECOR_BALANCE.bench.bonus_value, '배치 후 가치');
  Expect(game.RetrieveDecor(uid!), '회수');
  ExpectClose(GetBonuses(game.save, 'chopping').value, 0, '회수 후 가치');
  Expect(game.save.decor_inventory.bench === 1, '보관함으로 돌아옴');
});

T('이동·회전해도 보너스는 한 번만 센다', () => {
  const game = RichGame();
  game.BuyDecor('lantern');
  const uid = game.PlaceDecor('lantern', 8, 5, 0, NOW)!;
  Expect(game.MoveDecor(uid, 8, 5, 1), '회전');
  ExpectClose(GetBonuses(game.save, 'gathering').speed, DECOR_BALANCE.lantern.bonus_value, '속도');
});

T('해먹은 전체 가치 보너스이고, 오프라인 상한은 바꾸지 않는다 (꾸미기 정리 2026-12-03)', () => {
  const game = RichGame();
  const before = GetOfflineCapHours(game.save);
  game.BuyDecor('hammock');
  Expect(game.PlaceDecor('hammock', 9, 4, 0, NOW) !== null, '배치');
  for (const kind of ['fishing', 'gathering', 'chopping'] as const) {
    ExpectClose(GetBonuses(game.save, kind).value, DECOR_BALANCE.hammock.bonus_value, `${kind} 가치`);
  }
  ExpectClose(GetOfflineCapHours(game.save), before, '상한 그대로');
  ExpectClose(GetFinalStats(game.save, 'fishing').offline_hours, before, '최종 수치와 일치');
});

T('주인공 석상은 전체 속도·가치·희귀를 한꺼번에 올리고, 회수하면 모두 빠진다', () => {
  const game = RichGame();
  game.BuyDecor('fish_statue');
  const uid = game.PlaceDecor('fish_statue', 8, 5, 0, NOW);
  Expect(uid !== null, '배치');
  for (const kind of ['fishing', 'gathering', 'chopping'] as const) {
    const b = GetBonuses(game.save, kind);
    ExpectClose(b.speed, DECOR_BALANCE.fish_statue.bonus_value, `${kind} 속도`);
    ExpectClose(b.value, DECOR_EXTRA_BALANCE.fish_statue.value!, `${kind} 가치`);
    ExpectClose(b.luck, DECOR_EXTRA_BALANCE.fish_statue.luck!, `${kind} 희귀`);
  }
  Expect(game.RetrieveDecor(uid!), '회수');
  const b = GetBonuses(game.save, 'fishing');
  ExpectClose(b.speed + b.value + b.luck, 0, '회수 후 0');
});

T('꾸미기에서 빠진 민트 텐트는 불러올 때 구매가만큼 환불한다', () => {
  const save = CreateDefaultSave(NOW);
  const raw = JSON.parse(JSON.stringify(save));
  raw.gold = 100;
  raw.decor_inventory = { tent_mint: 2 };
  raw.placed_decorations = [{ uid: 'm', decor_id: 'tent_mint', col: 8, row: 5, rotation: 0 }];
  const restored = MigrateSave(raw, NOW)!;
  ExpectClose(restored.gold, 100 + REMOVED_DECOR_REFUND.tent_mint * 3, '환불 골드');
  Expect(restored.placed_decorations.length === 0 && !('tent_mint' in restored.decor_inventory), '목록에서 사라짐');
  ExpectClose(MigrateSave(JSON.parse(JSON.stringify(restored)), NOW)!.gold, restored.gold, '다시 불러와도 한 번만');
});

T('같은 대상 안에서는 속도 < 가치 < 희귀 순으로 비싸다', () => {
  const groups = [['tent_blue', 'flower_bed', 'signpost'], ['tent_orange', 'fish_trap', 'sandcastle'], ['tent_yellow', 'bench', 'mailbox'], ['lantern', 'hammock', 'bait_booth']];
  for (const [speed, value, luck] of groups) {
    Expect(DECOR_MAP[speed].bonus_type === 'speed' && DECOR_MAP[value].bonus_type === 'value' && DECOR_MAP[luck].bonus_type === 'luck', `종류 ${speed}/${value}/${luck}`);
    Expect(DECOR_MAP[speed].cost < DECOR_MAP[value].cost && DECOR_MAP[value].cost < DECOR_MAP[luck].cost, `가격 순서 ${speed}/${value}/${luck}`);
  }
  Expect(DECOR_MAP.fish_statue.cost > DECOR_MAP.bait_booth.cost, '석상이 가장 비싸다');
});

T('대상이 다른 보너스는 섞이지 않는다 (모래성 = 낚시 희귀만, 미끼 부스 = 전체 희귀)', () => {
  const game = RichGame();
  game.BuyDecor('sandcastle');
  const castle = game.PlaceDecor('sandcastle', 8, 5, 0, NOW);
  Expect(castle !== null, '모래성 배치');
  ExpectClose(GetBonuses(game.save, 'fishing').luck, DECOR_BALANCE.sandcastle.bonus_value, '모래성 낚시 희귀');
  ExpectClose(GetBonuses(game.save, 'gathering').luck, 0, '모래성 채집 희귀 없음');
  game.RetrieveDecor(castle!);
  game.BuyDecor('bait_booth');
  // (2,6) 은 12차부터 생선가게 자리라 캠프장 옆 빈 2×2 칸 (10,6) 에 놓는다
  Expect(game.PlaceDecor('bait_booth', 10, 6, 0, NOW) !== null, '배치');
  ExpectClose(GetBonuses(game.save, 'fishing').luck, DECOR_BALANCE.bait_booth.bonus_value, '낚시 희귀');
  ExpectClose(GetBonuses(game.save, 'gathering').luck, DECOR_BALANCE.bait_booth.bonus_value, '채집 희귀 (전체 대상)');
});

// ── 저장 · 복원 ──

T('배치 상태와 보관함 수량이 저장 → 복원 후 그대로', () => {
  const game = RichGame();
  game.BuyDecor('bench');
  game.BuyDecor('bench');
  game.BuyDecor('lantern');
  game.BuyDecor('lantern');
  const uid = game.PlaceDecor('bench', 6, 10, 0, NOW);
  const lamp = game.PlaceDecor('lantern', 8, 5, 3, NOW);
  Expect(uid !== null && lamp !== null, '배치 성공');
  const restored = MigrateSave(JSON.parse(JSON.stringify(game.save)), NOW)!;
  const p = restored.placed_decorations.find((d) => d.uid === uid);
  const q = restored.placed_decorations.find((d) => d.uid === lamp);
  Expect(!!p && p.col === 6 && p.row === 10 && p.rotation === 0, `벤치 ${JSON.stringify(p)}`);
  Expect(!!q && q.col === 8 && q.row === 5 && q.rotation === 3, `랜턴 회전 ${JSON.stringify(q)}`);
  Expect(restored.decor_inventory.bench === 1 && restored.decor_inventory.lantern === 1, `보관함 ${JSON.stringify(restored.decor_inventory)}`);
  ExpectClose(GetBonuses(restored, 'fishing').value, GetBonuses(game.save, 'fishing').value, '복원 후 보너스');
});

T('겹쳐 저장된 데코는 복원할 때 보관함으로 돌려보낸다', () => {
  const save = CreateDefaultSave(NOW);
  save.placed_decorations = [
    { uid: 'a', decor_id: 'lantern', col: 8, row: 5, rotation: 0 },
    { uid: 'b', decor_id: 'flower_bed', col: 8, row: 5, rotation: 0 },
  ];
  const restored = MigrateSave(JSON.parse(JSON.stringify(save)), NOW)!;
  Expect(restored.placed_decorations.length === 1, `배치 수 ${restored.placed_decorations.length}`);
  Expect(restored.decor_inventory.flower_bed === 1, '보관함 반환');
});

// ── 맵 정리 (호수 제거 · 개울 어귀 · 미끼 부스 1×1 · 텐트 제거) ──

T('위쪽 호수가 없고, 해안 절벽 스팟은 고지대 물가에 있다', () => {
  Expect(MAP_ROWS.every((row) => !row.includes('p')), '호수(p) 타일 없음');
  const pond = SPOT_MAP.pond;
  Expect(pond.name === '해안 절벽', `이름 ${pond.name}`);
  Expect(GetTile(pond.stand_tile.col, pond.stand_tile.row) === 'h', '서는 칸은 절벽 위 고지대');
  Expect(IsWaterTile(GetTile(pond.tile.col, pond.tile.row)), '찌가 떨어지는 칸은 물');
  Expect(IsWalkable(pond.stand_tile.col, pond.stand_tile.row), '서는 칸은 땅');
  Expect(!MAP_PROPS.some((p) => p.col === pond.stand_tile.col && p.row === pond.stand_tile.row), '서는 칸에 소품 없음');
});

T('미끼 부스는 1×1 칸이고, 처음부터 있던 텐트·폭포 소품은 없다', () => {
  Expect(DECOR_MAP.bait_booth.footprint.w === 1 && DECOR_MAP.bait_booth.footprint.h === 1, '미끼 부스 1×1');
  Expect(!MAP_PROPS.some((p) => p.sprite.startsWith('tent_') || p.sprite === 'waterfall'), '텐트·폭포 없음');
  const save = CreateDefaultSave(NOW);
  Expect(CheckPlacement(save, 'bait_booth', 9, 5, 0).ok, '예전 텐트 자리 (9,5) 에 놓을 수 있다');
});

// ── 거북이 보부상 · 장식 전용 꾸미기 (2026-12-03) ──

T('보부상 장식 6종은 보너스가 없고 정한 가격·크기를 따른다', () => {
  const expect_def: Record<string, { cost: number; w: number; h: number }> = {
    fence: { cost: 50, w: 1, h: 1 },
    fence_corner: { cost: 50, w: 1, h: 1 },
    bush_small: { cost: 80, w: 1, h: 1 },
    flower_tree: { cost: 300, w: 1, h: 1 },
    apple_tree: { cost: 500, w: 1, h: 1 },
    campfire: { cost: 400, w: 1, h: 1 },
  };
  for (const [id, e] of Object.entries(expect_def)) {
    const def = DECOR_MAP[id];
    Expect(!!def && def.peddler === true, `${id} 보부상 장식`);
    Expect(def.cost === e.cost && def.footprint.w === e.w && def.footprint.h === e.h, `${id} 가격·크기`);
    Expect(def.bonus_value === 0 && !def.extra_bonuses, `${id} 보너스 없음`);
  }
  // 섬에 모두 놓아도 보너스 합계는 그대로
  const game = new Game(CreateDefaultSave(NOW));
  const AllBonuses = () => JSON.stringify((['fishing', 'gathering', 'chopping'] as const).map((k) => GetBonuses(game.save, k)));
  const before = AllBonuses();
  game.save.gold = 10_000;
  const spots: [string, number, number][] = [['fence', 6, 8], ['bush_small', 7, 6], ['flower_tree', 9, 5], ['apple_tree', 11, 5]];
  for (const [id, col, row] of spots) {
    Expect(game.BuyDecor(id), `${id} 구매`);
    Expect(game.PlaceDecor(id, col, row, 0, NOW) !== null, `${id} 배치 (${col},${row})`);
  }
  Expect(game.save.gold === 10_000 - 930, '골드 차감 930');
  Expect(AllBonuses() === before, '보너스 변화 없음');
});

T('거북이 보부상은 찾아와 머문 뒤 떠나고, 머무는 동안에만 상점이 열린다', () => {
  const p = new Peddler();
  Expect(!p.IsVisible() && !p.IsOpen(), '처음에는 섬에 없음');
  p.CallNow();
  let arrived = false;
  let leaving = false;
  for (let i = 0; i < 4000 && !arrived; i++) {
    arrived = p.Update(0.1, false) === 'arrived';
    if (!arrived) {
      Expect(!p.IsOpen(), '오는 중에는 닫힘');
    }
  }
  Expect(arrived && p.IsOpen(), '도착하면 열림');
  Expect(!IsWaterTile(GetTile(Math.floor(p.x), Math.floor(p.y))), '머무는 자리는 땅');
  // 상점 창을 보고 있으면 머무는 시간이 다 돼도 잠시 기다린다
  for (let i = 0; i < 1200; i++) {
    p.Update(0.1, true);
  }
  Expect(p.IsOpen(), '창을 보는 동안은 떠나지 않음 (stay 120초 < 120초 + 유예)');
  for (let i = 0; i < 4000 && !leaving; i++) {
    leaving = p.Update(0.1, false) === 'leaving';
  }
  Expect(leaving && !p.IsOpen(), '떠나기 시작하면 닫힘');
  for (let i = 0; i < 4000 && p.IsVisible(); i++) {
    p.Update(0.1, false);
  }
  Expect(!p.IsVisible() && p.GetAwayRemain() >= 180, '바다로 돌아가 다음 방문을 기다림');
});
