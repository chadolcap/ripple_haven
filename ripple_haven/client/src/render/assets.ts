import type { Vec2 } from '../core/iso';
import type { HelperSpecies, UpgradeId } from '../core/types';
import { UI_ICON_EMOJI } from '../data/icons';
import { ITEM_DEFS } from '../data/items';
import { UPGRADE_DEFS } from '../data/upgrades';

/**
 * PNG 에셋 로더 / 스프라이트 그리기
 *
 * public/assets/sprites.json 형식 (단위 = 보드 픽셀, 타일 1칸 = 64×32)
 *   "pine_light": { "file": "props/pine_light.png", "w": 46, "h": 80, "ax": 23, "ay": 72, "tip": [x, y] }
 *   - w, h  : 화면에 그릴 크기 (PNG 해상도와 무관 — 고해상도 PNG 로 교체해도 이 크기로 그려짐)
 *   - ax, ay: 이미지 왼쪽 위 기준 발 위치(기준점). 타일 위에 서는 지점
 *   - tip   : (선택) 낚싯대 끝 좌표, 발 위치 기준 / 오른쪽을 바라보는 그림 기준
 */
export interface SpriteInfo {
  file: string;
  w: number;
  h: number;
  ax: number;
  ay: number;
  tip?: [number, number];
}

export const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;
export const SPRITE_MANIFEST_FILE = 'sprites.json';

export function ItemIconUrl(item_id: string): string {
  return `${ASSET_BASE}icons/items/${item_id}.png`;
}

export function UiIconUrl(name: string): string {
  return `${ASSET_BASE}icons/ui/${name}.png`;
}

export function HelperIconUrl(species: HelperSpecies): string {
  return UiIconUrl(`helper_${species}`);
}

export function UpgradeIconUrl(id: UpgradeId): string {
  return UiIconUrl(`upgrade_${id}`);
}

/** 꾸미기 데코 스프라이트 id (= props/decor_{id}.png) */
export function DecorSpriteId(decor_id: string): string {
  return `decor_${decor_id}`;
}

/** 스프라이트 PNG 의 URL (HUD 에서 <img> 로 쓸 때) */
export function SpriteUrl(id: string): string {
  const info = sprite_map[id];
  return info ? ASSET_BASE + info.file : UiIconUrl('unknown');
}

const HELPER_SPECIES: HelperSpecies[] = ['bear', 'rabbit', 'squirrel', 'fox', 'deer'];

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
    const res = await fetch(ASSET_BASE + SPRITE_MANIFEST_FILE, { cache: 'no-cache' });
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
    urls.add(ASSET_BASE + info.file);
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

/** 낚싯대 끝 좌표 (발 위치 기준, 오른쪽 방향 그림 기준) */
export function GetSpriteTip(id: string): Vec2 | null {
  const tip = sprite_map[id]?.tip;
  return tip ? { x: tip[0], y: tip[1] } : null;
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

/** 스프라이트를 기준점(발 위치)이 (x, y) 에 오도록 그린다 */
export function DrawSprite(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, opt: SpriteDrawOptions = {}): void {
  const raw_info = sprite_map[id];
  const img = raw_info ? images.get(ASSET_BASE + raw_info.file) : undefined;
  const info = raw_info && img ? GetDrawBox(id, raw_info, img) : raw_info;
  if (!info || !img) {
    // 누락된 이미지는 눈에 띄는 분홍 사각형으로 표시
    ctx.fillStyle = 'rgba(255,0,255,0.7)';
    ctx.fillRect(x - 5, y - 10, 10, 10);
    return;
  }
  const s = opt.scale ?? 1;
  if (!opt.flip && s === 1 && opt.alpha === undefined) {
    ctx.drawImage(img, x - info.ax, y - info.ay, info.w, info.h);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(opt.flip ? -s : s, s);
  if (opt.alpha !== undefined) {
    ctx.globalAlpha *= opt.alpha;
  }
  ctx.drawImage(img, -info.ax, -info.ay, info.w, info.h);
  ctx.restore();
}
