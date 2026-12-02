import type { PlacedDecor, SaveState } from '../core/types';
import { ALMANAC_MILESTONES, ALMANAC_SETS } from '../data/almanac';
import { ITEM_DEFS } from '../data/items';
import {
  ClaimAllRewards,
  ClaimReward,
  CountClaimable,
  GetRewardState,
  RecordAcquire,
} from '../game/almanacSystem';
import {
  CalcFinalStats,
  CapBonuses,
  EmptyBonusTotals,
  GetBonuses,
  GetFinalStats,
  ListBonusSources,
  SumBonusSources,
  type BonusCaps,
} from '../game/bonusSystem';
import { CreateDefaultSave, MigrateSave } from '../game/saveSchema';
import { CalcDurationMul, CalcToolLuck, CalcValueMul } from '../game/upgradeSystem';
import { Expect, ExpectClose, Test as KitTest, type TestCase } from './testKit';

/**
 * 보너스 계산 · 도감 보상 단위 테스트
 * 실행: npm test  (scripts/runTests.mjs 가 Vite 로 이 파일을 불러와 TESTS 를 차례로 실행)
 * 검사 함수는 testKit.ts 공용
 */

export const TESTS: TestCase[] = [];

function Test(name: string, run: () => void): void {
  KitTest(TESTS, name, run);
}

const NOW = 1_700_000_000_000;

function Decor(uid: string, decor_id: string): PlacedDecor {
  return { uid, decor_id, col: 0, row: 0, rotation: 0 };
}

/** 아이템들을 발견 상태로 만든다 (보상 판정용) */
function Discover(save: SaveState, ids: string[]): void {
  for (const id of ids) {
    RecordAcquire(save, id, 1, NOW);
  }
}

// ── 1) 출처 목록: 중복·누락 방지 ──

Test('같은 배치 uid 는 한 번만 센다', () => {
  const sources = ListBonusSources([Decor('a', 'lantern'), Decor('a', 'lantern')], []);
  Expect(sources.length === 1, `출처 수 ${sources.length}`);
});

Test('같은 데코를 따로 두 개 놓으면 둘 다 센다', () => {
  const sources = ListBonusSources([Decor('a', 'lantern'), Decor('b', 'lantern')], []);
  Expect(sources.length === 2, `출처 수 ${sources.length}`);
});

Test('정의에 없는 데코·보상 id 는 무시', () => {
  const sources = ListBonusSources([Decor('x', 'no_such_decor')], ['no_such_reward']);
  Expect(sources.length === 0, `출처 수 ${sources.length}`);
});

Test('같은 도감 보상 id 가 두 번 와도 한 번만', () => {
  const m = ALMANAC_MILESTONES[0];
  const sources = ListBonusSources([], [m.id, m.id]);
  Expect(sources.length === 1, `출처 수 ${sources.length}`);
});

// ── 2) 합산: 대상 필터 ──

Test('낚시 전용 보너스는 채집 합계에 들어가지 않는다', () => {
  const fish = ALMANAC_MILESTONES.find((m) => m.bonus_target === 'fishing')!;
  const sources = ListBonusSources([], [fish.id]);
  ExpectClose(SumBonusSources(sources, 'fishing')[fish.bonus_type], fish.bonus_value, '낚시 합계');
  ExpectClose(SumBonusSources(sources, 'gathering')[fish.bonus_type], 0, '채집 합계');
});

Test("대상 'all' 보너스는 낚시·채집 모두에 들어간다", () => {
  const all = ALMANAC_MILESTONES.find((m) => m.bonus_target === 'all')!;
  const sources = ListBonusSources([], [all.id]);
  ExpectClose(SumBonusSources(sources, 'fishing')[all.bonus_type], all.bonus_value, '낚시');
  ExpectClose(SumBonusSources(sources, 'gathering')[all.bonus_type], all.bonus_value, '채집');
});

Test('숫자가 아니거나 음수인 값은 버린다', () => {
  const totals = SumBonusSources([
    { source: 'decor', id: 'a', type: 'value', value: Number.NaN, target: 'all' },
    { source: 'decor', id: 'b', type: 'value', value: -0.5, target: 'all' },
    { source: 'decor', id: 'c', type: 'value', value: 0.1, target: 'all' },
  ], 'fishing');
  ExpectClose(totals.value, 0.1, '가치 합계');
});

// ── 3) 상한 ──

Test('상한을 넘으면 상한값으로 자른다', () => {
  const caps: BonusCaps = { max_speed: 0.4, max_value: 1.5, max_luck: 1.5, max_offline_hours: 8 };
  const capped = CapBonuses({ speed: 0.9, value: 0.2, luck: 3, offline: 20 }, caps);
  ExpectClose(capped.speed, 0.4, 'speed');
  ExpectClose(capped.value, 0.2, 'value');
  ExpectClose(capped.luck, 1.5, 'luck');
  ExpectClose(capped.offline, 8, 'offline');
});

// ── 4) 최종 수치 ──

Test('보너스·업그레이드가 없으면 배율 1, 희귀 0, 상한 기본값', () => {
  const fs = CalcFinalStats({ tool: 0, value: 0, rest: 0 }, EmptyBonusTotals(), undefined, 8);
  ExpectClose(fs.duration_mul, 1, 'duration_mul');
  ExpectClose(fs.value_mul, 1, 'value_mul');
  ExpectClose(fs.luck, 0, 'luck');
  ExpectClose(fs.offline_hours, 8, 'offline_hours');
});

Test('최종 수치 = 업그레이드 × 보너스 (각각 정확히 한 번)', () => {
  const raw = { speed: 0.1, value: 0.2, luck: 0.3, offline: 2 };
  const fs = CalcFinalStats({ tool: 3, value: 4, rest: 0 }, raw, undefined, 8);
  ExpectClose(fs.duration_mul, CalcDurationMul(3) * 0.9, 'duration_mul');
  ExpectClose(fs.value_mul, CalcValueMul(4) * 1.2, 'value_mul');
  ExpectClose(fs.luck, CalcToolLuck(3) + 0.3, 'luck');
  ExpectClose(fs.offline_hours, 10, 'offline_hours');
});

// ── 5) 수령 흐름 ──

Test('달성만 하고 받지 않으면 보너스가 적용되지 않는다', () => {
  const save = CreateDefaultSave(NOW);
  const target = ALMANAC_MILESTONES.find((m) => m.id === 'all_25')!;
  Discover(save, ITEM_DEFS.slice(0, Math.ceil(ITEM_DEFS.length * target.ratio)).map((i) => i.id));
  Expect(GetRewardState(save, target.id) === 'claimable', '수령 가능 상태여야 함');
  ExpectClose(GetBonuses(save, 'fishing').value, 0, '받기 전 가치 보너스');
});

Test('받으면 즉시 한 번 적용되고, 다시 받아도 중복되지 않는다', () => {
  const save = CreateDefaultSave(NOW);
  const target = ALMANAC_MILESTONES.find((m) => m.id === 'all_25')!;
  Discover(save, ITEM_DEFS.slice(0, Math.ceil(ITEM_DEFS.length * target.ratio)).map((i) => i.id));
  const before = GetFinalStats(save, 'fishing').value_mul;
  Expect(ClaimReward(save, target.id, NOW) !== null, '첫 수령 성공');
  Expect(ClaimReward(save, target.id, NOW) === null, '두 번째 수령은 실패');
  ExpectClose(GetBonuses(save, 'fishing').value, target.bonus_value, '가치 보너스');
  ExpectClose(GetFinalStats(save, 'fishing').value_mul, before * (1 + target.bonus_value), '최종 가치 배율');
});

Test('미달성 보상은 받을 수 없다', () => {
  const save = CreateDefaultSave(NOW);
  Expect(ClaimReward(save, 'all_100', NOW) === null, '미달성 수령 실패');
  Expect(Object.keys(save.claimed_rewards).length === 0, '기록이 남으면 안 됨');
});

Test('세트 아이템을 모두 발견하면 세트 보상이 「수령 가능」 알림으로 나온다', () => {
  const save = CreateDefaultSave(NOW);
  const set = ALMANAC_SETS[0];
  Discover(save, set.items.slice(0, -1));
  Expect(GetRewardState(save, set.id) === 'locked', '마지막 하나 전에는 잠김');
  const last = RecordAcquire(save, set.items[set.items.length - 1], 1, NOW);
  Expect(last.new_milestones.some((r) => r.id === set.id), '새 달성 목록에 세트 포함');
  Expect(GetRewardState(save, set.id) === 'claimable', '수령 가능');
});

Test('모두 받기 후 수령 가능 수는 0', () => {
  const save = CreateDefaultSave(NOW);
  Discover(save, ITEM_DEFS.map((i) => i.id));
  const n = CountClaimable(save);
  Expect(n === ALMANAC_MILESTONES.length + ALMANAC_SETS.length, `전체 달성 시 수령 가능 수 ${n}`);
  Expect(ClaimAllRewards(save, NOW).length === n, '모두 받기 개수');
  Expect(CountClaimable(save) === 0, '남은 수령 가능 0');
});

// ── 6) 세이브 마이그레이션 ──

Test('v4 세이브: 이미 달성한 마일스톤은 수령한 것으로, 세트는 수령 가능으로', () => {
  const old = CreateDefaultSave(NOW) as Partial<SaveState>;
  Discover(old as SaveState, ITEM_DEFS.map((i) => i.id));
  delete old.claimed_rewards;
  old.version = 4;
  const save = MigrateSave(JSON.parse(JSON.stringify(old)), NOW)!;
  for (const m of ALMANAC_MILESTONES) {
    Expect(GetRewardState(save, m.id) === 'claimed', `${m.id} 이관`);
  }
  for (const s of ALMANAC_SETS) {
    Expect(GetRewardState(save, s.id) === 'claimable', `${s.id} 수령 가능`);
  }
});

Test('v5 세이브: 정의에 없는 보상 id·비정상 값은 버린다', () => {
  const raw = { ...CreateDefaultSave(NOW), claimed_rewards: { nope: NOW, all_25: 'x', all_50: -1 } };
  const save = MigrateSave(JSON.parse(JSON.stringify(raw)), NOW)!;
  Expect(Object.keys(save.claimed_rewards).length === 0, `남은 기록 ${JSON.stringify(save.claimed_rewards)}`);
});
