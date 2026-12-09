import type { Vec2 } from '../core/iso';
import type { HelperSpecies, UpgradeId } from '../core/types';
import { DECOR_MAP } from '../data/decor';
import { UI_ICON_EMOJI } from '../data/icons';
import { ITEM_DEFS, ITEM_MAP } from '../data/items';
import { UPGRADE_DEFS } from '../data/upgrades';
import { GAME_CONFIG } from '../config/gameConfig';

/**
 * PNG 에셋 로더 / 스프라이트 그리기
 *
 * public/assets/sprites.json 형식 (단위 = 보드 픽셀, 타일 1칸 = 64×32)
 *   "pine_light": { "file": "props/pine_light.png", "w": 46, "h": 80, "ax": 23, "ay": 72, "tip": [x, y] }
 *   - w, h  : 화면에 그릴 크기 (PNG 해상도와 무관 — 고해상도 PNG 로 교체해도 이 크기로 그려짐)
 *   - ax, ay: 이미지 왼쪽 위 기준 발 위치(기준점). 타일 위에 서는 지점
 *   - tip   : (선택) 낚싯대 끝 좌표, 발 위치 기준 / 그림 그대로의 좌표 (facing 에 따라 자동 변환)
 *   - facing: (선택) 그림이 바라보는 방향. 생략 = "right". 왼쪽을 보는 그림이면 "left" 로 적으면
 *             게임이 알아서 좌우를 맞춰 그린다 (PNG 를 반전할 필요 없음)
 *   - source: (선택) "custom" = 직접 만든 그림. PNG 생성 도구가 절대 덮어쓰지 않는다
 *             (코드 임시 그림을 외부 에셋으로 바꿨다면 이 값을 붙여 둔다)
 */
export interface SpriteInfo {
  file: string;
  w: number;
  h: number;
  ax: number;
  ay: number;
  tip?: [number, number];
  facing?: 'left' | 'right';
  source?: 'custom';
}

export const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;
export const SPRITE_MANIFEST_FILE = 'sprites.json';

/**
 * 에셋 URL — 뒤에 ?v=버전 을 붙인다.
 * PNG·JSON 은 파일명에 해시가 없어 브라우저가 오래 캐시하므로, 버전(GAME_CONFIG.version)이 바뀌면
 * 주소 자체가 달라져 새 파일을 다시 받게 한다.
 */
const asset_url_cache = new Map<string, string>();
export function AssetUrl(rel: string): string {
  let url = asset_url_cache.get(rel); // 그리기 함수가 매 프레임 부르므로 문자열을 다시 만들지 않게 보관
  if (url === undefined) {
    url = `${ASSET_BASE}${rel}?v=${encodeURIComponent(GAME_CONFIG.version)}`;
    asset_url_cache.set(rel, url);
  }
  return url;
}

// ── 에셋 키 ──
// 아이콘(iconKey)과 스프라이트(spriteKey) 이름 규칙은 아래 함수에만 둔다. 코드 곳곳에서 문자열을 직접 조립하지 않는다.
// 만든 문자열은 캐시해 매 프레임 같은 문자열을 새로 만들지 않는다 (마커·캐릭터는 매 프레임 키를 찾는다).
// 외부 PNG 로 바꿀 때 파일 이름·위치 목록은 docs/ASSETS.md (npm run assets 로 다시 만듦)

const url_cache = new Map<string, string>();
const key_cache = new Map<string, Map<string, string>>();

function Memo(cache: Map<string, string>, key: string, make: () => string): string {
  let v = cache.get(key);
  if (v === undefined) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

/** 두 부분으로 된 키 ("{a}_{b}") — 2단계 캐시라 찾을 때 문자열을 만들지 않는다 */
function Key2(a: string, b: string): string {
  let inner = key_cache.get(a);
  if (!inner) {
    inner = new Map();
    key_cache.set(a, inner);
  }
  return Memo(inner, b, () => `${a}_${b}`);
}

/** 아이템 아이콘 URL — iconKey = ItemDef.icon_key (없으면 id) → icons/items/{iconKey}.png */
export function ItemIconUrl(item_id: string): string {
  return Memo(url_cache, `item:${item_id}`, () => AssetUrl(`icons/items/${ITEM_MAP[item_id]?.icon_key ?? item_id}.png`));
}

/** UI 아이콘 URL — icons/ui/{name}.png */
export function UiIconUrl(name: string): string {
  return Memo(url_cache, name, () => AssetUrl(`icons/ui/${name}.png`));
}

export function HelperIconUrl(species: HelperSpecies): string {
  return UiIconUrl(Key2('helper', species));
}

export function UpgradeIconUrl(id: UpgradeId): string {
  return UiIconUrl(Key2('upgrade', id));
}


/** 꾸미기 데코 spriteKey (= props/decor_{id}.png, 뒷면은 props/decor_{id}_back.png) */
export function DecorSpriteId(decor_id: string, back: boolean = false): string {
  return back ? Key2(Key2('decor', decor_id), 'back') : Key2('decor', decor_id);
}

/** four_sprites 데코의 옆 방향 그림 — decor_{id}_r1 (회전 3 은 이 그림을 좌우 반전) */
export function DecorTurnSpriteId(decor_id: string): string {
  return Key2(Key2('decor', decor_id), 'r1');
}

/** 캐릭터 spriteKey — characters/{who}_{pose}.png (who = caretaker | 동물 종 | 상점 주인 | turtle(보부상), pose = idle/fish/… 또는 walk_0 등) */
export function CharacterSpriteKey(who: HelperSpecies | 'caretaker' | 'raccoon' | 'cat' | 'turtle', pose: string): string {
  return Key2(who, pose);
}

/** 상점 건물 spriteKey — props/{sprite}_back.png · props/{sprite}_front.png (data/stations.ts) */
export function StationSpriteKey(sprite: string, layer: 'back' | 'front'): string {
  return Key2(sprite, layer);
}

/** 지형 윗면 spriteKey — tiles/tile_{terrain}_{a|b}.png (a/b = 체크무늬) */
export function TileSpriteKey(terrain: string, variant: 'a' | 'b'): string {
  return Key2(Key2('tile', terrain), variant);
}

/** 지형 옆면 spriteKey — tiles/face_{terrain}_{l|r}.png */
export function FaceSpriteKey(terrain: string, side: 'l' | 'r'): string {
  return Key2(Key2('face', terrain), side);
}

/** 프레임 애니메이션 spriteKey — {base}_{frame}.png (예: waterfall_0 ~ waterfall_5) */
export function FrameSpriteKey(base: string, frame: number): string {
  return Key2(base, String(frame));
}

/**
 * 회전(0~3)에 맞는 데코 그림 — 앞면·뒷면 2장으로 4방향을 만든다
 *   0: 앞면  1: 앞면 좌우 반전  2: 뒷면  3: 뒷면 좌우 반전
 * 뒷면 PNG 가 없으면(교체 전 등) 앞면으로 대신한다 → 2 는 0, 3 은 1 과 같은 그림
 * four_sprites 데코(모서리 울타리)는 앞·뒤·옆 3장으로 4방향 → 0: 앞면, 1: _r1, 2: _back, 3: _r1 좌우 반전 (1·3 은 서로 거울 모양)
 * front_only 데코(일자 울타리)는 _back 없이 0·2: 앞면, 1·3: 앞면 좌우 반전
 * side_back 데코(해먹)는 앞·뒤가 같은 모양이라 _back 을 옆 방향 그림으로 쓴다 → 0·2: 앞면, 1·3: _back (반전 없음)
 */
export function GetDecorSprite(decor_id: string, rotation: number): { id: string; flip: boolean } {
  const back_id = DecorSpriteId(decor_id, true);
  if (DECOR_MAP[decor_id]?.four_sprites) {
    const r = rotation & 3;
    const id = r === 0 ? DecorSpriteId(decor_id) : r === 2 ? back_id : DecorTurnSpriteId(decor_id);
    return { id: sprite_map[id] ? id : DecorSpriteId(decor_id), flip: r === 3 };
  }
  if (DECOR_MAP[decor_id]?.side_back && sprite_map[back_id]) {
    return { id: rotation % 2 === 1 ? back_id : DecorSpriteId(decor_id), flip: false };
  }
  const use_back = rotation >= 2 && !DECOR_MAP[decor_id]?.front_only && !!sprite_map[back_id];
  return { id: use_back ? back_id : DecorSpriteId(decor_id), flip: rotation % 2 === 1 };
}

/** 스프라이트 PNG 의 URL (HUD 에서 <img> 로 쓸 때) */
export function SpriteUrl(id: string): string {
  const info = sprite_map[id];
  return info ? AssetUrl(info.file) : UiIconUrl('unknown');
}

const HELPER_SPECIES: HelperSpecies[] = ['bear', 'rabbit', 'squirrel', 'fox', 'dog', 'penguin', 'hippo'];

const images = new Map<string, HTMLImageElement>();
const missing = new Set<string>();
let sprite_map: Record<string, SpriteInfo> = {};

function LoadImage(url: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      images.set(url, img);
      resolve();
    };
    img.onerror = () => {
      missing.add(url);
      resolve();
    };
    img.src = url;
  });
}

/** sprites.json + 모든 PNG 를 미리 불러온다. 누락된 파일 목록을 반환 */
export async function LoadAssets(): Promise<string[]> {
  try {
    const res = await fetch(AssetUrl(SPRITE_MANIFEST_FILE), { cache: 'no-cache' });
    if (res.ok) {
      sprite_map = (await res.json()) as Record<string, SpriteInfo>;
    } else {
      missing.add(ASSET_BASE + SPRITE_MANIFEST_FILE);
    }
  } catch (err) {
    console.warn('[assets] sprites.json 로드 실패', err);
    missing.add(ASSET_BASE + SPRITE_MANIFEST_FILE);
  }

  const urls = new Set<string>();
  for (const info of Object.values(sprite_map)) {
    urls.add(AssetUrl(info.file));
  }
  for (const item of ITEM_DEFS) {
    urls.add(ItemIconUrl(item.id));
  }
  for (const name of Object.keys(UI_ICON_EMOJI)) {
    urls.add(UiIconUrl(name));
  }
  for (const species of HELPER_SPECIES) {
    urls.add(HelperIconUrl(species));
  }
  for (const def of UPGRADE_DEFS) {
    urls.add(UpgradeIconUrl(def.id));
  }
  await Promise.all(Array.from(urls).map(LoadImage));
  return Array.from(missing);
}

export function GetImage(url: string): HTMLImageElement | null {
  return images.get(url) ?? null;
}

export function GetSpriteInfo(id: string): SpriteInfo | null {
  return sprite_map[id] ?? null;
}

/** 낚싯대 끝 좌표 (발 위치 기준, 오른쪽을 바라볼 때 기준으로 변환해 돌려줌) */
export function GetSpriteTip(id: string): Vec2 | null {
  const info = sprite_map[id];
  const tip = info?.tip;
  if (!tip) {
    return null;
  }
  return { x: info.facing === 'left' ? -tip[0] : tip[0], y: tip[1] };
}

export interface SpriteDrawOptions {
  flip?: boolean; // 좌우 반전 (왼쪽 바라보기)
  scale?: number;
  alpha?: number;
}

/**
 * 실제 그릴 크기·기준점.
 * PNG 를 교체해 가로세로 비율이 sprites.json 의 w/h 와 달라지면 그림이 늘어나 보이므로,
 * 높이(h)와 발 높이(ay)는 유지하고 가로폭(w)·가로 기준점(ax)을 PNG 실제 비율로 보정한다.
 */
const draw_box_cache = new Map<string, SpriteInfo>();

function GetDrawBox(id: string, info: SpriteInfo, img: HTMLImageElement): SpriteInfo {
  const cached = draw_box_cache.get(id);
  if (cached) {
    return cached;
  }
  let box = info;
  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
    const img_ratio = img.naturalWidth / img.naturalHeight;
    const json_ratio = info.w / info.h;
    if (Math.abs(img_ratio / json_ratio - 1) > 0.02) {
      const w = info.h * img_ratio;
      box = { ...info, w, ax: info.ax * (w / info.w) };
      console.warn(`[assets] ${id}: PNG 비율(${img_ratio.toFixed(3)})이 sprites.json(${json_ratio.toFixed(3)})과 달라 가로폭을 ${info.w}→${w.toFixed(1)} 로 보정합니다. sprites.json 의 w/ax 를 갱신하세요.`);
    }
  }
  draw_box_cache.set(id, box);
  return box;
}

/** 스프라이트별 알파 채널 캐시 (선택 판정용 — 처음 물어볼 때 한 번만 읽는다) */
const alpha_cache = new Map<string, { w: number; h: number; data: Uint8ClampedArray } | null>();

function GetAlphaMap(id: string, img: HTMLImageElement): { w: number; h: number; data: Uint8ClampedArray } | null {
  if (alpha_cache.has(id)) {
    return alpha_cache.get(id) ?? null;
  }
  let map: { w: number; h: number; data: Uint8ClampedArray } | null = null;
  try {
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const c2 = cv.getContext('2d', { willReadFrequently: true });
    if (c2 && cv.width > 0 && cv.height > 0) {
      c2.drawImage(img, 0, 0);
      const rgba = c2.getImageData(0, 0, cv.width, cv.height).data;
      const data = new Uint8ClampedArray(cv.width * cv.height);
      for (let i = 0; i < data.length; i++) {
        data[i] = rgba[i * 4 + 3];
      }
      map = { w: cv.width, h: cv.height, data };
    }
  } catch {
    map = null; // 읽을 수 없으면(보안 제한 등) 사각형 판정만 쓴다
  }
  alpha_cache.set(id, map);
  return map;
}

/**
 * DrawSprite(id, x, y, { flip }) 로 그린 그림에서 (px, py) 지점에 실제 그림(불투명 픽셀)이 있는지.
 * 사각형 영역 안이지만 투명한 빈 곳은 false — 넓은 그림이 뒤쪽 아이템을 가려 선택을 빼앗지 않게 한다.
 * slop: 가장자리 여유(표시 단위) — 가는 부분도 누르기 쉽게 주변 픽셀까지 본다
 */
export function IsSpriteOpaqueAt(id: string, x: number, y: number, flip: boolean, px: number, py: number, slop = 2): boolean {
  const raw_info = sprite_map[id];
  const img = raw_info ? images.get(AssetUrl(raw_info.file)) : undefined;
  if (!raw_info || !img) {
    return false;
  }
  const info = GetDrawBox(id, raw_info, img);
  const map = GetAlphaMap(id, img);
  const mirrored = flip !== (info.facing === 'left');
  // 화면 지점 → 그림 안 좌표(표시 단위). 뒤집어 그렸으면 가로를 되돌린다
  const lx = mirrored ? info.ax - (px - x) : px - x + info.ax;
  const ly = py - y + info.ay;
  if (lx < -slop || ly < -slop || lx > info.w + slop || ly > info.h + slop) {
    return false;
  }
  if (!map) {
    return true;
  }
  const sx = map.w / info.w;
  const sy = map.h / info.h;
  const r = Math.max(1, Math.round(slop * sx));
  const cx = Math.round(lx * sx);
  const cy = Math.round(ly * sy);
  for (let dy = -r; dy <= r; dy += r) {
    for (let dx = -r; dx <= r; dx += r) {
      const ix = cx + dx;
      const iy = cy + dy;
      if (ix >= 0 && iy >= 0 && ix < map.w && iy < map.h && map.data[iy * map.w + ix] > 40) {
        return true;
      }
    }
  }
  return false;
}

/** 스프라이트를 기준점(발 위치)이 (x, y) 에 오도록 그린다 */
export function DrawSprite(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, opt: SpriteDrawOptions = {}): void {
  const raw_info = sprite_map[id];
  const img = raw_info ? images.get(AssetUrl(raw_info.file)) : undefined;
  const info = raw_info && img ? GetDrawBox(id, raw_info, img) : raw_info;
  if (!info || !img) {
    // 누락된 이미지는 눈에 띄는 분홍 사각형으로 표시
    ctx.fillStyle = 'rgba(255,0,255,0.7)';
    ctx.fillRect(x - 5, y - 10, 10, 10);
    return;
  }
  const s = opt.scale ?? 1;
  // opt.flip 은 "왼쪽을 보게 그려라" 라는 뜻. 그림 자체가 왼쪽을 보면 반대로 뒤집는다
  const flip = !!opt.flip !== (info.facing === 'left');
  if (!flip && s === 1 && opt.alpha === undefined) {
    ctx.drawImage(img, x - info.ax, y - info.ay, info.w, info.h);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);
  if (opt.alpha !== undefined) {
    ctx.globalAlpha *= opt.alpha;
  }
  ctx.drawImage(img, -info.ax, -info.ay, info.w, info.h);
  ctx.restore();
}
