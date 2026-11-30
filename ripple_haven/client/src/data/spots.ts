import type { SpotDef } from '../core/types';

/**
 * 낚시 / 채집 스팟 정의
 * - tile: 마커·상호작용 위치 / stand_tile: 운영자·도우미가 서는 위치
 * - 좌표는 data/mapLayout.ts 의 MAP_ROWS 기준 (col = 문자 인덱스, row = 줄 번호)
 * - loot_table 의 weight 를 생략하면 아이템의 unlock_weight(data/items.ts)를 쓴다
 */
export const SPOT_DEFS: SpotDef[] = [
  {
    id: 'pond',
    name: '폭포 연못',
    kind: 'fishing',
    tile: { col: 4, row: 5 },
    stand_tile: { col: 4, row: 6 },
    base_duration: 6,
    unlock_cost: 0,
    helper: 'bear',
    loot_table: [
      { item_id: 'minnow', weight: 50 },
      { item_id: 'crucian', weight: 30 },
      { item_id: 'shrimp', weight: 20 },
      { item_id: 'trout', weight: 8 },
      { item_id: 'golden_carp', weight: 1.2 },
    ],
  },
  {
    id: 'dock',
    name: '나무 부두',
    kind: 'fishing',
    tile: { col: 15, row: 10 },
    stand_tile: { col: 15, row: 9 },
    base_duration: 9,
    unlock_cost: 0,
    helper: 'rabbit',
    loot_table: [
      { item_id: 'mackerel', weight: 45 },
      { item_id: 'flatfish', weight: 30 },
      { item_id: 'salmon', weight: 7 },
      { item_id: 'pufferfish', weight: 6 },
      { item_id: 'squid' },
      { item_id: 'octopus', weight: 1.5 },
      { item_id: 'whale_shark', weight: 0.15 },
    ],
  },
  {
    id: 'beach',
    name: '모래 해변',
    kind: 'fishing',
    tile: { col: 5, row: 13 },
    stand_tile: { col: 5, row: 12 },
    base_duration: 12,
    unlock_cost: 300,
    helper: 'fox',
    loot_table: [
      { item_id: 'mackerel', weight: 25 },
      { item_id: 'flatfish', weight: 30 },
      { item_id: 'crab', weight: 30 },
      { item_id: 'pufferfish', weight: 12 },
      { item_id: 'squid', weight: 5 },
      { item_id: 'salmon', weight: 8 },
      { item_id: 'octopus', weight: 3 },
      { item_id: 'whale_shark', weight: 0.5 },
    ],
  },
  {
    id: 'flower_bush',
    name: '꽃 덤불',
    kind: 'gathering',
    tile: { col: 9, row: 8 },
    stand_tile: { col: 8, row: 8 },
    base_duration: 4,
    unlock_cost: 0,
    helper: 'squirrel',
    loot_table: [
      { item_id: 'wildflower', weight: 60 },
      { item_id: 'snail' },
      { item_id: 'ladybug', weight: 8 },
      { item_id: 'clover', weight: 6 },
      { item_id: 'butterfly', weight: 5 },
      { item_id: 'stag_beetle', weight: 0.8 },
    ],
  },
  {
    id: 'rocky_shore',
    name: '바위 해안',
    kind: 'gathering',
    tile: { col: 2, row: 9 },
    stand_tile: { col: 3, row: 9 },
    base_duration: 7,
    unlock_cost: 0,
    helper: 'rabbit',
    loot_table: [
      { item_id: 'pebble', weight: 45 },
      { item_id: 'shell', weight: 40 },
      { item_id: 'starfish', weight: 8 },
      { item_id: 'feather', weight: 6 },
      { item_id: 'crystal_pebble', weight: 1.2 },
    ],
  },
  {
    id: 'pine_forest',
    name: '침엽수 숲',
    kind: 'gathering',
    tile: { col: 10, row: 3 },
    stand_tile: { col: 10, row: 4 },
    base_duration: 10,
    unlock_cost: 150,
    helper: 'deer',
    loot_table: [
      { item_id: 'acorn', weight: 40 },
      { item_id: 'mushroom', weight: 40 },
      { item_id: 'snail', weight: 20 },
      { item_id: 'ladybug', weight: 6 },
      { item_id: 'stag_beetle', weight: 3 },
      { item_id: 'rainbow_mushroom', weight: 0.3 },
    ],
  },
];

export const SPOT_MAP: Record<string, SpotDef> = Object.fromEntries(SPOT_DEFS.map((def) => [def.id, def]));
