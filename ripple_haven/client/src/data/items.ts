import type { ItemDef, Rarity } from '../core/types';

/** 등급 표시 정보 */
export const RARITY_INFO: Record<Rarity, { label: string; color: string; order: number }> = {
  common: { label: '일반', color: '#7f9a62', order: 0 },
  rare: { label: '희귀', color: '#3d8fd6', order: 1 },
  epic: { label: '에픽', color: '#a25bd6', order: 2 },
  legendary: { label: '전설', color: '#ec9a17', order: 3 },
};

/** 등급별 기본 출현 가중치 (드롭 테이블에서 weight 를 생략한 아이템에 쓰인다) */
const W = { common: 40, rare: 7, epic: 1.2, legendary: 0.2 } as const;

/**
 * 도감 아이템 목록
 * - base_value   : 기본 판매가(골드). 업그레이드·데코·도감 보너스 배율이 곱해진다
 * - unlock_weight: 기본 출현 가중치. 스팟 드롭 테이블(data/spots.ts)에서 weight 로 덮어쓸 수 있다
 * - color        : 도감 카드 강조색
 */
export const ITEM_DEFS: ItemDef[] = [
  // ── 어종 ──
  { id: 'minnow', name: '피라미', category: 'fish', rarity: 'common', base_value: 4, unlock_weight: W.common, icon: '🐟', color: '#9fc7d8', description: '개울 어디서나 반짝이는 작은 물고기.' },
  { id: 'crucian', name: '붕어', category: 'fish', rarity: 'common', base_value: 6, unlock_weight: W.common, icon: '🐟', color: '#c9b27a', description: '연못 바닥을 천천히 노니는 동글동글한 붕어.' },
  { id: 'shrimp', name: '민물새우', category: 'fish', rarity: 'common', base_value: 5, unlock_weight: W.common, icon: '🦐', color: '#f2a58e', description: '돌 틈에 숨어 사는 투명한 새우.' },
  { id: 'mackerel', name: '고등어', category: 'fish', rarity: 'common', base_value: 7, unlock_weight: W.common, icon: '🐟', color: '#7fa6c9', description: '등에 파란 물결무늬가 있는 바다 물고기.' },
  { id: 'flatfish', name: '가자미', category: 'fish', rarity: 'common', base_value: 8, unlock_weight: W.common, icon: '🐟', color: '#c7ae8c', description: '모래 바닥에 납작 엎드려 숨는 물고기.' },
  { id: 'crab', name: '꽃게', category: 'fish', rarity: 'common', base_value: 9, unlock_weight: W.common, icon: '🦀', color: '#ef8a6a', description: '모래사장을 옆으로 총총 걷는 꽃게.' },
  { id: 'trout', name: '송어', category: 'fish', rarity: 'rare', base_value: 26, unlock_weight: W.rare, icon: '🐠', color: '#e6a3b5', description: '차가운 폭포 물을 좋아하는 점박이 송어.' },
  { id: 'salmon', name: '연어', category: 'fish', rarity: 'rare', base_value: 34, unlock_weight: W.rare, icon: '🐠', color: '#f2a07a', description: '먼 바다에서 돌아온 힘센 연어.' },
  { id: 'pufferfish', name: '복어', category: 'fish', rarity: 'rare', base_value: 30, unlock_weight: W.rare, icon: '🐡', color: '#f3d36b', description: '놀라면 동그랗게 부풀어 오른다.' },
  { id: 'squid', name: '한치', category: 'fish', rarity: 'rare', base_value: 38, unlock_weight: W.rare, icon: '🦑', color: '#e7b9d9', description: '밤바다 불빛을 따라 모여드는 투명한 오징어.' },
  { id: 'golden_carp', name: '황금잉어', category: 'fish', rarity: 'epic', base_value: 160, unlock_weight: W.epic, icon: '🐠', color: '#f5c542', description: '폭포 연못의 전설로 전해지는 금빛 잉어.' },
  { id: 'octopus', name: '꼬마문어', category: 'fish', rarity: 'epic', base_value: 190, unlock_weight: W.epic, icon: '🐙', color: '#e38aa8', description: '부두 기둥에 매달려 노는 장난꾸러기.' },
  { id: 'whale_shark', name: '고래상어', category: 'fish', rarity: 'legendary', base_value: 900, unlock_weight: W.legendary, icon: '🦈', color: '#7d9fc4', description: '아주 가끔 섬 근처를 지나가는 온순한 거인.' },

  // ── 채집물 ──
  { id: 'wildflower', name: '들꽃', category: 'gather', rarity: 'common', base_value: 3, unlock_weight: W.common, icon: '🌼', color: '#f7d65c', description: '바람에 살랑이는 노란 들꽃.' },
  { id: 'pebble', name: '조약돌', category: 'gather', rarity: 'common', base_value: 3, unlock_weight: W.common, icon: '🪨', color: '#b9b2a6', description: '파도에 깎여 매끈해진 돌멩이.' },
  { id: 'shell', name: '조개껍데기', category: 'gather', rarity: 'common', base_value: 5, unlock_weight: W.common, icon: '🐚', color: '#f6c3b4', description: '귀에 대면 파도 소리가 들린다.' },
  { id: 'acorn', name: '도토리', category: 'gather', rarity: 'common', base_value: 4, unlock_weight: W.common, icon: '🌰', color: '#c99566', description: '다람쥐들이 가장 좋아하는 간식.' },
  { id: 'mushroom', name: '숲 버섯', category: 'gather', rarity: 'common', base_value: 6, unlock_weight: W.common, icon: '🍄', color: '#e9897a', description: '나무 그늘 아래 옹기종기 자라는 버섯.' },
  { id: 'snail', name: '달팽이', category: 'gather', rarity: 'common', base_value: 5, unlock_weight: W.common, icon: '🐌', color: '#d8c08a', description: '비 갠 아침 잎사귀 위를 느릿느릿 산책한다.' },
  { id: 'clover', name: '네잎클로버', category: 'gather', rarity: 'rare', base_value: 24, unlock_weight: W.rare, icon: '🍀', color: '#8fd16a', description: '찾으면 하루 종일 기분이 좋아진다.' },
  { id: 'ladybug', name: '무당벌레', category: 'gather', rarity: 'rare', base_value: 22, unlock_weight: W.rare, icon: '🐞', color: '#ef6b5b', description: '빨간 등에 까만 점 일곱 개.' },
  { id: 'butterfly', name: '나비', category: 'gather', rarity: 'rare', base_value: 30, unlock_weight: W.rare, icon: '🦋', color: '#9fb8f0', description: '꽃 덤불 사이를 팔랑이는 보랏빛 나비.' },
  { id: 'starfish', name: '불가사리', category: 'gather', rarity: 'rare', base_value: 28, unlock_weight: W.rare, icon: '⭐', color: '#f7b955', description: '썰물 때 모래 위에 남겨진 별.' },
  { id: 'feather', name: '갈매기 깃털', category: 'gather', rarity: 'rare', base_value: 26, unlock_weight: W.rare, icon: '🪶', color: '#c7d7e2', description: '바닷바람에 실려 바위 틈에 걸린 하얀 깃털.' },
  { id: 'stag_beetle', name: '사슴벌레', category: 'gather', rarity: 'epic', base_value: 150, unlock_weight: W.epic, icon: '🪲', color: '#9a7a5a', description: '멋진 큰턱을 가진 숲의 기사.' },
  { id: 'crystal_pebble', name: '수정 조약돌', category: 'gather', rarity: 'epic', base_value: 170, unlock_weight: W.epic, icon: '💎', color: '#9fd8ef', description: '햇빛을 받으면 무지개빛으로 빛난다.' },
  { id: 'rainbow_mushroom', name: '무지개 버섯', category: 'gather', rarity: 'legendary', base_value: 800, unlock_weight: W.legendary, icon: '🌈', color: '#f0a8d0', description: '비 온 뒤 숲 깊은 곳에서만 자라는 신비한 버섯.' },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEM_DEFS.map((item) => [item.id, item]));
