/**
 * UI 아이콘 목록 — 키 = 파일명 (public/assets/icons/ui/{키}.png)
 * 값은 PNG 생성 도구(tools/sprite-export.html)가 임시 아이콘을 만들 때 쓰는 원본 이모지.
 * 이미지를 교체할 때는 PNG 파일만 바꾸면 된다.
 *
 * ※ 아이템·업그레이드·도우미 아이콘은 각 데이터의 icon(이모지) 필드에서 생성된다.
 *    icons/items/{아이템id}.png, icons/ui/upgrade_{id}.png, icons/ui/helper_{동물}.png
 */
export const UI_ICON_EMOJI: Record<string, string> = {
  coin: '🪙',
  book: '📖',
  compass: '🧭',
  settings: '⚙️',
  sound_on: '🔊',
  sound_off: '🔇',
  music: '🎵',
  upgrade: '⬆️',
  bag: '🎒',
  codex: '📖',
  decor: '🪑',
  spot_fishing: '🎣',
  spot_gathering: '🧺',
  spot_chopping: '🪓',
  lock: '🔒',
  unknown: '❔',
  boost: '⏩',
  fish: '🐟',
  leaf: '🌿',
  moon: '🌙',
  sparkle: '✨',
  new: '📖',
  unlock: '🔓',
  tip: '💡',
  save: '💾',
  sprout: '🌱',
  warning: '⚠️',
  // 도감 / 꾸미기
  trophy: '🏆',
  bonus_speed: '⚡',
  bonus_value: '💰',
  bonus_luck: '🍀',
  rotate: '🔄',
  move: '✋',
  retrieve: '📦',
  check: '✅',
  cancel: '❌',
  storage: '🧰',
  shop: '🛒',
  bonus_offline: '💤',
  // 가방 · 생선가게 · 잡화점 · 이벤트 타임 (12차)
  fish_shop: '🐟',
  general_store: '🧺',
  raccoon: '🦝',
  cat_owner: '🐱',
  event_time: '⏰',
  event_on: '🎉',
  // 거북이 보부상 (2026-12-03) — 실제 PNG 는 보부상 그림으로 직접 만든 custom 아이콘 (이모지는 대체용)
  turtle: '🐢',
  // 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
  helper: '🐾', // 하단 「도우미」 메뉴
  feed: '🥣', // 먹이 주기 · 먹이 보관함
  turtle_feed: '🍙', // 거북이 특제 사료
  sleep: '💤', // 잠든 도우미
  // 백업 / 복원
  copy: '📋',
  download: '📥',
  restore: '♻️',
};
