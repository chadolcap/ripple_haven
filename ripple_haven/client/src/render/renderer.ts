import { GAME_CONFIG } from '../config/gameConfig';
import { Camera, type Rect } from '../core/camera';
import { IsoDepth, MoverSortKey, WorldToScreen, ScreenToWorld, type FootprintBox, type Vec2 } from '../core/iso';
import type { ChopTreeDef, DecorDef, ShopType, SpotDef, SpotPhase, TilePos } from '../core/types';
import {
  FindSpotAtTile,
  GetIslandBounds,
  GetStandZ,
  GetTile,
  GetTileZ,
  IsWaterTile,
  MAP_COL_COUNT,
  MAP_ROW_COUNT,
} from '../core/world';
import { DECOR_MAP } from '../data/decor';
import { ITEM_MAP, RARITY_INFO } from '../data/items';
import { DOCK_Z, MAP_PROPS, type PropDef, type TileType } from '../data/mapLayout';
import { SPOT_DEFS, SPOT_KIND_INFO, SPOT_MAP } from '../data/spots';
import { FindStationAtTile, GetStationCenter, STATION_DEFS, type StationDef } from '../data/stations';
import type { Caretaker } from '../game/caretaker';
import {
  BuildOccupancy,
  CheckPlacement,
  GetDecorCenter,
  GetFootprintSize,
  GetFootprintTiles,
  IsTilePlaceable,
  TileKey,
  type DecorEditState,
  type DecorHandle,
  type Rotation,
} from '../game/decorSystem';
import type { Game } from '../game/game';
import type { Peddler } from '../game/peddler';
import { GetSpotHelper, IsHelperAsleep } from '../game/helperSystem';
import { GetBagCount, GetShopItems } from '../game/inventorySystem';
import { GetSpotProgress, GetSpotRemainingSec } from '../game/spotSystem';
import type { ShopEventStatus } from '../services/eventSchedule';
import {
  CharacterSpriteKey,
  DrawSprite,
  FaceSpriteKey,
  FrameSpriteKey,
  GetDecorSprite,
  GetImage,
  GetSpriteInfo,
  IsSpriteOpaqueAt,
  GetSpriteTip,
  HelperIconUrl,
  ItemIconUrl,
  StationSpriteKey,
  TileSpriteKey,
  UiIconUrl,
} from './assets';
import type { AnimalAction } from './characters';
import { DrawFishingLine } from './characters';
import { FillPolygon, PolygonPath, RoundRectPath, UI_FONT } from './drawUtils';
import type { EffectLayer } from './effects';
import { DrawSpotMarker, DrawStationMarker } from './markers';

const HINT_DASH = [3, 3];

interface Drawable {
  depth: number;
  draw: () => void;
}

/**
 * 지형 → 스프라이트 이름 (public/assets/tiles/)
 *   윗면: tile_{이름}_a / tile_{이름}_b (체크무늬)   옆면: face_{이름}_l / face_{이름}_r
 */
const TILE_SPRITE: Partial<Record<TileType, string>> = {
  g: 'grass',
  '.': 'sand',
  h: 'plateau',
};

const WATERFALL_FRAMES = 6;

const PICK_LEVELS = [1, 0, -0.15, -0.2, -0.45, -0.6];


/** 결정적 난수 (물결 장식 위치 고정용) */
function SeededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** 벌목장 연출 기록 — 쓰러진 시각·다시 자라기 시작한 시각(ms), 지금 벨 나무 순번, 다시 자라는 나무 순번 */
interface ChopRecord {
  phase: SpotPhase;
  fell_at: number;
  regrow_at: number;
  target: number;
  regrow_index: number;
}

/** 거북이 보부상 그림 — characters/turtle_idle.png (직접 받은 custom PNG, 왼쪽을 바라봄) */
const PEDDLER_SPRITE = CharacterSpriteKey('turtle', 'idle');

export class Renderer {
  readonly camera = new Camera();
  hover_tile: TilePos | null = null;
  show_tile_coords = false; // 개발용: 모든 칸에 (col,row) 좌표 표시 — 수정 요청 위치를 좌표로 말하기 위해 (main 의 디버그에서만 켠다)
  selected_spot_id: string | null = null;
  decor_edit: DecorEditState | null = null; // 꾸미기 모드 상태 (main 소유)
  hover_decor_uid: string | null = null; // 마우스를 올린 배치 꾸미기 (이름 말풍선)
  hover_station: ShopType | null = null; // 마우스를 올린 상점 (마커 강조)
  hover_handle: DecorHandle | null = null; // 마우스를 올린 꾸미기 조작 아이콘
  peddler: Peddler | null = null; // 거북이 보부상 (main 소유, 렌더러는 읽기만)
  hover_peddler = false; // 마우스를 올린 보부상 (마커 강조)
  /** 상점 이벤트 상태 조회 (main 이 EventScheduleService 로 연결 — 렌더러는 시계·일정을 모른다) */
  get_shop_status: ((shop: ShopType, now: number) => ShopEventStatus) | null = null;

  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private view_w = 0;
  private view_h = 0;
  private island_bounds: Rect;
  private water_tiles: TilePos[] = [];
  private ground_tiles: TilePos[] = [];
  private block_tiles: TilePos[] = [];
  private dock_tiles: TilePos[] = [];
  private wave_marks: { x: number; y: number; phase: number; len: number }[] = [];
  private marker_hits: { id: string; x: number; y: number; scale: number }[] = [];
  private frame_occupancy: Map<number, string> = new Map(); // 꾸미기 모드: 이번 프레임의 데코 점유
  private station_hits: { id: ShopType; x: number; y: number; scale: number }[] = [];
  private peddler_hit: { x: number; y: number; scale: number } | null = null; // 보부상 마커 (화면 좌표)
  private handle_hits: { id: DecorHandle; x: number; y: number; r: number }[] = []; // 꾸미기 조작 아이콘 (화면 좌표)
  private station_cheer_until: Record<ShopType, number> = { fish: 0, general: 0 }; // 주인 기뻐하기 끝 시각(ms)
  private station_event: Record<ShopType, boolean> = { fish: false, general: false }; // 이번 프레임 이벤트 진행 여부
  private frame_now = 0;
  // 벌목장 나무 연출 (화면 전용 — 세이브에 넣지 않음)
  private chop_trees: Record<string, ChopRecord> = {};
  private station_boxes: FootprintBox[] = []; // 상점 건물 footprint (캐릭터 깊이 보정)

  // ── 매 프레임 할당을 줄이기 위한 캐시 ──
  private frame_t = 0; // 이번 프레임 시간(초) — 캐시된 그리기 함수가 참조
  private static_items: Drawable[] = []; // 고지대·부두·기본 소품 (맵이 바뀌지 않으므로 한 번만 만든다)
  private scene_items: Drawable[] = []; // static + 배치 데코, 깊이 정렬 완료 (데코가 바뀔 때만 다시 만든다)
  private scene_key = Number.NaN;
  private decor_boxes: FootprintBox[] = []; // 캐릭터 깊이 보정용 데코 footprint (scene 과 함께 갱신)
  private decor_tiles = new Set<number>(); // 배치 데코가 차지한 칸 — 그 칸의 비켜나는 장식은 그리지 않는다 (scene 과 함께 갱신)
  private frame_items: Drawable[] = []; // scene + 이번 프레임 캐릭터 (배열 재사용)
  private actor_items: Drawable[] = []; // 이번 프레임 캐릭터·찌 (배열 재사용)
  private sea_gradient: CanvasGradient | null = null;
  private sea_gradient_h = -1;
  private hint_paths = new Map<number, Path2D>(); // 꾸미기 모드 점선 격자 (타일별 모양은 변하지 않음)
  private grid_paths = new Map<number, Path2D>(); // 꾸미기 아이템 배치·선택 중 타일 격자선 (모양이 변하지 않아 한 번만 만든다)
  private readonly high_z = (z: number) => z > 0;
  private readonly low_z = (z: number) => z <= 0;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D 컨텍스트를 만들 수 없습니다.');
    }
    this.ctx = ctx;
    this.island_bounds = GetIslandBounds();
    this.BuildStatic();
    this.BuildStaticItems();
  }

  /** 고지대 블록·부두·기본 소품의 그리기 항목 (한 번만 만든다. 애니메이션 시간은 this.frame_t 로 참조) */
  private BuildStaticItems(): void {
    const ctx = this.ctx;
    for (const p of this.block_tiles) {
      this.static_items.push({
        depth: IsoDepth(p.col, p.row, 0.5),
        draw: () => {
          this.DrawGroundTile(ctx, p.col, p.row);
          this.DrawHighlights(ctx, this.high_z, p);
        },
      });
    }
    for (const p of this.dock_tiles) {
      const c = WorldToScreen(p.col + 0.5, p.row + 0.5, DOCK_Z);
      this.static_items.push({
        depth: IsoDepth(p.col, p.row, 0.5),
        draw: () => DrawSprite(ctx, 'dock', c.x, c.y),
      });
    }
    for (const prop of MAP_PROPS) {
      this.static_items.push({
        depth: IsoDepth(prop.col, prop.row, 1 + (prop.depth_bias ?? 0)),
        draw: () => this.DrawProp(ctx, prop, this.frame_t),
      });
    }
    // 상점 (12차): 건물 뒤판 → 주인 → 앞판을 한 항목으로 그린다. 깊이는 footprint 중심 (데코와 같은 규칙)
    for (const def of STATION_DEFS) {
      const c = GetStationCenter(def);
      const depth = IsoDepth(c.x, c.y);
      this.station_boxes.push({ x0: def.origin.col, y0: def.origin.row, x1: def.origin.col + def.size.w, y1: def.origin.row + def.size.h, depth });
      this.static_items.push({ depth, draw: () => this.DrawStation(ctx, def) });
    }
  }

  /** 주인이 기뻐하는 동작 (판매 직후) */
  CheerStation(id: ShopType, now: number): void {
    this.station_cheer_until[id] = now + 1400;
  }

  /** 상점 건물 + 카운터 뒤 주인. 이벤트 타임에는 주인이 들썩이고 지붕 위로 반짝이가 오른다 */
  private DrawStation(ctx: CanvasRenderingContext2D, def: StationDef): void {
    const c = GetStationCenter(def);
    const z = GetStandZ(def.origin.col, def.origin.row);
    const p = WorldToScreen(c.x, c.y, z);
    const t = this.frame_t;
    const event = this.station_event[def.id];
    DrawSprite(ctx, StationSpriteKey(def.sprite, 'back'), p.x, p.y, { flip: def.flip });
    const cheer = this.frame_now < this.station_cheer_until[def.id];
    const n = WorldToScreen(def.npc.x, def.npc.y, z);
    const lift = cheer ? Math.abs(Math.sin(t * 9)) * 5 : event ? Math.abs(Math.sin(t * 6)) * 2.2 : Math.max(0, Math.sin(t * 2.4 + c.x)) * 0.8;
    // 손님 쪽을 바라본다 (기본 = 화면 왼쪽 아래, 뒤집힌 상점 = 화면 오른쪽 아래)
    DrawSprite(ctx, CharacterSpriteKey(def.npc_species, cheer || event ? 'cheer' : 'idle'), n.x, n.y - lift - def.npc_lift, { flip: !def.flip });
    DrawSprite(ctx, StationSpriteKey(def.sprite, 'front'), p.x, p.y, { flip: def.flip });
    if (event) {
      // 이벤트 타임: 지붕 위로 금빛 반짝이가 천천히 오른다
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.45 + i / 4) % 1;
        const sx = p.x - 24 + i * 16 + Math.sin(t * 1.7 + i) * 3;
        const sy = p.y - 66 - k * 26;
        const r = 1.6 + (1 - Math.abs(k - 0.5) * 2) * 2.2;
        ctx.globalAlpha = 0.9 * (1 - k);
        ctx.fillStyle = '#ffd54a';
        ctx.beginPath();
        ctx.moveTo(sx, sy - r * 1.7);
        ctx.lineTo(sx + r * 0.45, sy - r * 0.45);
        ctx.lineTo(sx + r * 1.7, sy);
        ctx.lineTo(sx + r * 0.45, sy + r * 0.45);
        ctx.lineTo(sx, sy + r * 1.7);
        ctx.lineTo(sx - r * 0.45, sy + r * 0.45);
        ctx.lineTo(sx - r * 1.7, sy);
        ctx.lineTo(sx - r * 0.45, sy - r * 0.45);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** 배치 데코 상태를 숫자 하나로 요약 — 바뀌었을 때만 scene 을 다시 만든다 (문자열 할당 없음) */
  private DecorSceneKey(game: Game, moving_uid: string | null): number {
    const list = game.save.placed_decorations;
    let h = list.length * 7919 + 17;
    for (const p of list) {
      let u = 0;
      for (let i = 0; i < p.uid.length; i++) {
        u = (u * 33 + p.uid.charCodeAt(i)) | 0;
      }
      h = (h * 31 + u + p.col * 131 + p.row * 17 + p.rotation * 3 + (p.uid === moving_uid ? 99991 : 0)) | 0;
    }
    return h;
  }

  /**
   * static + 데코를 깊이 정렬한 scene 을 다시 만든다.
   * 데코 깊이 = footprint 중심 (col + w/2) + (row + h/2). 1×1 이면 소품과 같은 c + r + 1
   * 고정 오브젝트끼리는 칸이 겹치지 않아 중심 비교로 앞뒤가 맞는다.
   * 움직이는 캐릭터는 footprint 사각형과 직접 비교해 보정한다 (MoverSortKey)
   */
  private RebuildScene(game: Game, moving_uid: string | null): void {
    const ctx = this.ctx;
    const items = this.static_items.slice();
    this.decor_boxes = this.station_boxes.slice();
    this.decor_tiles.clear();
    for (const placed of game.save.placed_decorations) {
      const def = DECOR_MAP[placed.decor_id];
      if (!def || placed.uid === moving_uid) {
        continue; // 이동 중인 데코는 고스트로만 그린다
      }
      for (const tile of GetFootprintTiles(def, placed.col, placed.row, placed.rotation)) {
        this.decor_tiles.add(TileKey(tile.col, tile.row));
      }
      const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
      const size = GetFootprintSize(def, placed.rotation);
      const depth = IsoDepth(c.x, c.y);
      this.decor_boxes.push({ x0: placed.col, y0: placed.row, x1: placed.col + size.w, y1: placed.row + size.h, depth });
      const p = WorldToScreen(c.x, c.y, GetStandZ(placed.col, placed.row));
      const sprite = GetDecorSprite(def.id, placed.rotation);
      if (def.id === 'campfire') {
        // 모닥불 장식 (2026-12-08): 맵 소품이던 때처럼 받침 위에 불꽃을 흔들어 그린다
        items.push({ depth, draw: () => this.DrawCampfireAt(ctx, p.x, p.y, 1, this.frame_t) });
        continue;
      }
      items.push({
        depth,
        draw: () => DrawSprite(ctx, sprite.id, p.x, p.y, { flip: sprite.flip }),
      });
    }
    items.sort((a, b) => a.depth - b.depth); // 안정 정렬: 같은 깊이는 블록 → 부두 → 소품 → 데코 순서 유지
    this.scene_items = items;
  }

  /** 정적 타일 목록을 깊이 순서로 미리 분류 */
  private BuildStatic(): void {
    const all: TilePos[] = [];
    for (let row = 0; row < MAP_ROW_COUNT; row++) {
      for (let col = 0; col < MAP_COL_COUNT; col++) {
        all.push({ col, row });
      }
    }
    all.sort((a, b) => a.col + a.row - (b.col + b.row) || a.col - b.col);
    for (const pos of all) {
      const tile = GetTile(pos.col, pos.row);
      if (tile === 'd') {
        this.dock_tiles.push(pos);
      }
      if (tile === '-' || tile === 'p' || tile === 'd') {
        this.water_tiles.push(pos);
      } else if (tile === 'h') {
        this.block_tiles.push(pos);
      } else if (!IsWaterTile(tile)) {
        this.ground_tiles.push(pos);
      }
    }
    const rand = SeededRandom(20261130);
    const b = this.island_bounds;
    for (let i = 0; i < 70; i++) {
      this.wave_marks.push({
        x: b.x - 400 + rand() * (b.w + 800),
        y: b.y - 300 + rand() * (b.h + 600),
        phase: rand() * Math.PI * 2,
        len: 8 + rand() * 14,
      });
    }
  }

  Resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, GAME_CONFIG.render.max_dpr);
    this.view_w = this.canvas.clientWidth;
    this.view_h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.view_w * this.dpr);
    this.canvas.height = Math.round(this.view_h * this.dpr);
  }

  FitToView(view: Rect): void {
    const cfg = GAME_CONFIG.camera;
    this.camera.FitRect(this.island_bounds, view, cfg.fit_padding, cfg.min_zoom, cfg.fit_max_zoom);
  }

  ClampCamera(view: Rect): void {
    this.camera.ClampCenter(this.island_bounds, view);
  }

  // ── 피킹 ──

  /** 화면 좌표 → 타일. 높은 지형부터 검사해 고지대/부두도 정확히 고른다 */
  PickTile(vx: number, vy: number): TilePos | null {
    const w = this.PickWorld(vx, vy);
    return w ? { col: Math.floor(w.x), row: Math.floor(w.y) } : null;
  }

  /** 화면 좌표 → 지형 위의 연속 월드 좌표 (꾸미기 footprint 를 커서 중심에 맞출 때 사용) */
  PickWorld(vx: number, vy: number): Vec2 | null {
    const b = this.camera.ViewToBoard(vx, vy);
    for (const z of PICK_LEVELS) {
      const w = ScreenToWorld(b.x, b.y, z);
      const col = Math.floor(w.x);
      const row = Math.floor(w.y);
      if (col < 0 || row < 0 || col >= MAP_COL_COUNT || row >= MAP_ROW_COUNT) {
        continue;
      }
      if (Math.abs(GetStandZ(col, row) - z) < 0.01) {
        return w;
      }
    }
    return null;
  }

  /**
   * 화면 좌표 → 배치된 데코 uid. 키 큰 데코도 그림 아무 곳이나 누르면 선택되도록 스프라이트 사각형으로 판정한다.
   * - 사각형에 걸린 데코가 하나뿐이면 그 데코 (그림 크기 우선)
   * - 여러 개가 겹치면: ① 누른 칸이 footprint 에 속한 데코 (타일 우선)
   *   ② 누른 지점에 실제 그림(불투명 픽셀)이 있는 데코 중 앞쪽 ③ 사각형만 걸린 데코 중 앞쪽
   *   (예: 키 큰 텐트 바로 앞에 넓은 해먹이 있어도, 텐트를 누르면 텐트가 선택된다)
   */
  PickDecor(game: Game, vx: number, vy: number): string | null {
    const b = this.camera.ViewToBoard(vx, vy);
    const hits: { uid: string; depth: number; sprite: string; flip: boolean; x: number; y: number; def: DecorDef; col: number; row: number; rotation: Rotation }[] = [];
    for (const placed of game.save.placed_decorations) {
      const def = DECOR_MAP[placed.decor_id];
      const sprite = def ? GetDecorSprite(def.id, placed.rotation) : null;
      const info = sprite ? GetSpriteInfo(sprite.id) : null;
      if (!def || !sprite || !info) {
        continue;
      }
      const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
      const p = WorldToScreen(c.x, c.y, GetStandZ(placed.col, placed.row));
      const flip = sprite.flip;
      const left = flip ? p.x - (info.w - info.ax) : p.x - info.ax;
      const top = p.y - info.ay;
      if (b.x >= left && b.x <= left + info.w && b.y >= top && b.y <= top + info.h) {
        hits.push({ uid: placed.uid, depth: IsoDepth(c.x, c.y), sprite: sprite.id, flip, x: p.x, y: p.y, def, col: placed.col, row: placed.row, rotation: placed.rotation });
      }
    }
    if (hits.length <= 1) {
      return hits[0]?.uid ?? null;
    }
    const Front = (list: typeof hits) => list.reduce<(typeof hits)[number] | null>((a, h) => (!a || h.depth > a.depth ? h : a), null);
    // ① 타일 우선: 누른 칸을 차지한 데코
    const tile = this.PickTile(vx, vy);
    if (tile) {
      const on_tile = hits.filter((h) => GetFootprintTiles(h.def, h.col, h.row, h.rotation).some((t) => t.col === tile.col && t.row === tile.row));
      if (on_tile.length > 0) {
        return Front(on_tile)!.uid;
      }
    }
    // ② 실제 그림이 있는 데코 중 앞쪽 → ③ 사각형만 걸린 데코 중 앞쪽
    const opaque = hits.filter((h) => IsSpriteOpaqueAt(h.sprite, h.x, h.y, h.flip, b.x, b.y));
    return (Front(opaque) ?? Front(hits))!.uid;
  }

  /** 화면 좌표 → 상점 (마커 → 건물 칸 → 건물 그림 순서로 판정) */
  /**
   * 벌목 나무 그림을 눌렀는지 — 나무는 키가 커서 줄기 칸(tile)이 아니라 그림 영역으로 고른다.
   * 나무끼리 겹치면 화면 앞쪽(깊이가 큰) 나무가 우선
   */
  PickChopTree(vx: number, vy: number): string | null {
    const b = this.camera.ViewToBoard(vx, vy);
    let best: { id: string; depth: number } | null = null;
    for (const def of SPOT_DEFS) {
      for (const tree of def.trees ?? []) {
        const info = GetSpriteInfo(tree.sprite);
        if (!info) {
          continue;
        }
        const s = tree.scale;
        const p = WorldToScreen(tree.col + 0.5, tree.row + 0.5, GetStandZ(tree.col, tree.row));
        const half_w = info.w * s * 0.4; // 가장자리 잎은 빼고 가운데 80% 만
        const inside = Math.abs(b.x - p.x) <= half_w && b.y >= p.y - info.ay * s && b.y <= p.y + 4;
        const depth = tree.col + tree.row;
        if (inside && (!best || depth > best.depth)) {
          best = { id: def.id, depth };
        }
      }
    }
    return best?.id ?? null;
  }

  PickStation(vx: number, vy: number): ShopType | null {
    for (const m of this.station_hits) {
      if (Math.abs(vx - m.x) <= 26 * m.scale && Math.abs(vy - m.y) <= 30 * m.scale) {
        return m.id;
      }
    }
    const tile = this.PickTile(vx, vy);
    const at_tile = tile ? FindStationAtTile(tile) : null;
    if (at_tile) {
      return at_tile;
    }
    const b = this.camera.ViewToBoard(vx, vy);
    for (const def of STATION_DEFS) {
      const info = GetSpriteInfo(StationSpriteKey(def.sprite, 'back'));
      if (!info) {
        continue;
      }
      const c = GetStationCenter(def);
      const p = WorldToScreen(c.x, c.y, GetStandZ(def.origin.col, def.origin.row));
      const left = def.flip ? p.x - (info.w - info.ax) : p.x - info.ax;
      if (b.x >= left && b.x <= left + info.w && b.y >= p.y - info.ay && b.y <= p.y - info.ay + info.h) {
        return def.id;
      }
    }
    return null;
  }

  /** 화면 좌표가 거북이 보부상(마커 또는 그림) 위인지 */
  PickPeddler(vx: number, vy: number): boolean {
    const p = this.peddler;
    if (!p || !p.IsVisible()) {
      return false;
    }
    const m = this.peddler_hit;
    if (m && Math.abs(vx - m.x) <= 26 * m.scale && Math.abs(vy - m.y) <= 30 * m.scale) {
      return true;
    }
    const info = GetSpriteInfo(PEDDLER_SPRITE);
    if (!info) {
      return false;
    }
    const b = this.camera.ViewToBoard(vx, vy);
    const pos = WorldToScreen(p.x, p.y, p.z);
    const slop = 4; // 작은 그림이라 손가락으로 누르기 쉽게 조금 넓힌다
    return b.x >= pos.x - info.w / 2 - slop && b.x <= pos.x + info.w / 2 + slop && b.y >= pos.y - info.ay - slop && b.y <= pos.y - info.ay + info.h + slop;
  }

  /** 화면 좌표 → 꾸미기 원 위의 조작 아이콘 (회전 / 이동 / 완료) */
  PickDecorHandle(vx: number, vy: number): DecorHandle | null {
    for (const h of this.handle_hits) {
      if (Math.hypot(vx - h.x, vy - h.y) <= h.r + 3) {
        return h.id;
      }
    }
    return null;
  }

  PickMarker(vx: number, vy: number): string | null {
    const r = GAME_CONFIG.spot.marker_hit_radius;
    for (let i = this.marker_hits.length - 1; i >= 0; i--) {
      const m = this.marker_hits[i];
      if (Math.hypot(vx - m.x, vy - m.y) <= r * m.scale) {
        return m.id;
      }
    }
    return null;
  }

  // ── 렌더 ──

  Render(game: Game, caretaker: Caretaker, effects: EffectLayer, now: number): void {
    const ctx = this.ctx;
    const t = (now % 1e7) / 1000;
    const cam = this.camera;
    const edit = this.decor_edit?.active ? this.decor_edit : null;
    if (edit) {
      this.frame_occupancy = BuildOccupancy(game.save, edit.placing?.uid ?? null);
    }

    // 0) 바다 배경 (화면 좌표) — 그라데이션은 화면 높이가 바뀔 때만 다시 만든다
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.sea_gradient || this.sea_gradient_h !== this.view_h) {
      const sea = ctx.createLinearGradient(0, 0, 0, this.view_h);
      sea.addColorStop(0, '#5ccde4');
      sea.addColorStop(1, '#3fb5d6');
      this.sea_gradient = sea;
      this.sea_gradient_h = this.view_h;
    }
    ctx.fillStyle = this.sea_gradient;
    ctx.fillRect(0, 0, this.view_w, this.view_h);

    // 이하 보드 좌표 (카메라 적용)
    ctx.setTransform(this.dpr * cam.zoom, 0, 0, this.dpr * cam.zoom, this.dpr * cam.offset_x, this.dpr * cam.offset_y);
    this.frame_t = t;
    this.frame_now = now;
    for (const def of STATION_DEFS) {
      const status = this.get_shop_status ? this.get_shop_status(def.id, now) : null;
      this.station_event[def.id] = !!status && status.multiplier > 1;
    }
    this.DrawWaveMarks(ctx, t);

    // 1) 물 타일 (가장 낮음)
    for (const p of this.water_tiles) {
      this.DrawWaterTile(ctx, p.col, p.row, t);
    }
    // 2) 평지 타일 — 오브젝트보다 항상 아래이므로 정렬 리스트에서 제외
    for (const p of this.ground_tiles) {
      this.DrawGroundTile(ctx, p.col, p.row);
    }
    this.DrawHighlights(ctx, this.low_z);

    // 3) 고지대 블록 + 소품 + 데코 + 캐릭터를 깊이 순서로 그린다
    //    고정 오브젝트는 정렬된 scene 을 재사용하고, 움직이는 캐릭터만 이진 탐색으로 끼워 넣는다
    const moving_uid = edit?.placing?.uid ?? null;
    const scene_key = this.DecorSceneKey(game, moving_uid);
    if (scene_key !== this.scene_key) {
      this.RebuildScene(game, moving_uid);
      this.scene_key = scene_key;
    }
    const items = this.frame_items;
    items.length = 0;
    for (const it of this.scene_items) {
      items.push(it);
    }
    this.actor_items.length = 0;
    this.CollectActors(this.actor_items, game, caretaker, t, this.decor_boxes);
    for (const actor of this.actor_items) {
      // 같은 깊이면 고정 오브젝트 뒤에 (기존 「마지막에 넣고 안정 정렬」과 같은 결과)
      let lo = 0;
      let hi = items.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (items[mid].depth <= actor.depth) {
          lo = mid + 1;
        } else {
          hi = mid;
        }
      }
      items.splice(lo, 0, actor);
    }
    for (const item of items) {
      item.draw();
    }
    if (edit) {
      this.DrawDecorOverlay(ctx, game, edit, t);
    }

    // 4) 화면 고정 UI 레이어: 마커 → 플로팅 텍스트 (꾸미기 모드에서는 마커를 흐리게, 터치 불가)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.show_tile_coords) {
      this.DrawTileCoords(ctx);
    }
    ctx.save();
    if (edit) {
      ctx.globalAlpha = 0.3;
    }
    this.DrawMarkers(ctx, game, now, t);
    this.DrawStationMarkers(ctx, game, t);
    this.DrawPeddlerMarker(ctx, t);
    ctx.restore();
    if (edit) {
      this.marker_hits.length = 0;
      this.station_hits.length = 0;
      this.peddler_hit = null;
    }
    effects.Draw(ctx, cam);
    this.handle_hits.length = 0;
    if (edit) {
      this.DrawDecorHandles(ctx, game, edit, t);
    }
    this.DrawDecorTooltip(ctx, game);
  }

  /** 마우스를 올린 배치 꾸미기 위에 이름 말풍선 (화면 고정 크기, 마커·플로팅 텍스트보다 위) */
  private DrawDecorTooltip(ctx: CanvasRenderingContext2D, game: Game): void {
    const uid = this.hover_decor_uid;
    if (!uid || this.decor_edit?.placing || (this.decor_edit?.active && uid === this.decor_edit.selected_uid)) { // 선택한 데코는 둘레의 원 버튼과 겹치지 않게 생략
      return; // 배치·이동 중에는 고스트가 우선
    }
    const placed = game.save.placed_decorations.find((p) => p.uid === uid);
    const def = placed ? DECOR_MAP[placed.decor_id] : null;
    const info = def && placed ? GetSpriteInfo(GetDecorSprite(def.id, placed.rotation).id) : null;
    if (!placed || !def || !info) {
      return;
    }
    // 그림 꼭대기(보드 좌표) → 화면 좌표
    const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
    const foot = WorldToScreen(c.x, c.y, GetStandZ(placed.col, placed.row));
    const top = this.camera.BoardToView(foot.x, foot.y - info.ay);
    ctx.font = `800 13px ${UI_FONT}`;
    const text_w = ctx.measureText(def.name).width;
    const w = text_w + 20;
    const h = 26;
    const TAIL = 7;
    // 화면 밖으로 나가지 않게 가로 위치를 맞추고, 꼬리는 실제 위치를 가리킨다
    const x = Math.min(this.view_w - w - 6, Math.max(6, top.x - w / 2));
    const y = Math.max(6, top.y - h - TAIL - 4);
    const tail_x = Math.min(x + w - 12, Math.max(x + 12, top.x));
    ctx.save();
    ctx.shadowColor = 'rgba(60,40,20,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(tail_x - 6, y + h - 1);
    ctx.lineTo(tail_x, y + h + TAIL);
    ctx.lineTo(tail_x + 6, y + h - 1);
    ctx.closePath();
    ctx.fillStyle = '#fffdf7';
    ctx.fill();
    RoundRectPath(ctx, x, y, w, h, 13);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#4a3b2a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.name, x + w / 2, y + h / 2 + 0.5);
  }

  private DrawWaveMarks(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const w of this.wave_marks) {
      const dx = Math.sin(t * 0.6 + w.phase) * 6;
      ctx.beginPath();
      ctx.moveTo(w.x + dx, w.y);
      ctx.quadraticCurveTo(w.x + dx + w.len / 2, w.y - 3, w.x + dx + w.len, w.y);
      ctx.stroke();
    }
  }

  private TileCorners(col: number, row: number, z: number): Vec2[] {
    return [
      WorldToScreen(col, row, z),
      WorldToScreen(col + 1, row, z),
      WorldToScreen(col + 1, row + 1, z),
      WorldToScreen(col, row + 1, z),
    ];
  }

  private DrawWaterTile(ctx: CanvasRenderingContext2D, col: number, row: number, t: number): void {
    const tile = GetTile(col, row);
    const z = GetTileZ(col, row);
    const center = WorldToScreen(col + 0.5, row + 0.5, z);
    DrawSprite(ctx, tile === 'p' ? 'tile_water_pond' : 'tile_water_shallow', center.x, center.y);
    const hash = col * 7 + row * 3;
    // 잔잔한 물결 (투명도는 globalAlpha 로 — 매 프레임 색 문자열을 만들지 않는다)
    if (hash % 3 === 0) {
      const k = Math.sin(t * 1.5 + col + row * 0.7);
      ctx.globalAlpha = 0.25 + k * 0.15;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(center.x - 7 + k * 3, center.y);
      ctx.quadraticCurveTo(center.x + k * 3, center.y - 2.5, center.x + 7 + k * 3, center.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (hash % 5 === 1) {
      // 가끔 반짝이는 윤슬 (잠깐 빛났다 사라짐)
      const tw = Math.sin(t * 1.9 + col * 2.1 + row * 1.3);
      if (tw > 0.55) {
        const a = (tw - 0.55) / 0.45;
        const r = 1.2 + a * 2.2;
        const sx = center.x + ((col * 13) % 9) - 4;
        const sy = center.y + ((row * 11) % 7) - 3;
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sx, sy - r * 1.6);
        ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
        ctx.lineTo(sx + r * 1.6, sy);
        ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
        ctx.lineTo(sx, sy + r * 1.6);
        ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
        ctx.lineTo(sx - r * 1.6, sy);
        ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  /** 타일 윗면 + (앞쪽 이웃이 더 낮으면) 옆면을 그린다 */
  private DrawGroundTile(ctx: CanvasRenderingContext2D, col: number, row: number): void {
    const tile = GetTile(col, row);
    const key = TILE_SPRITE[tile];
    if (!key) {
      return;
    }
    const z = GetTileZ(col, row);

    // 옆면: +row 방향(화면 좌하) / +col 방향(화면 우하)
    const z_front_l = GetTileZ(col, row + 1);
    if (z_front_l < z - 0.001) {
      this.DrawFace(ctx, { x: col, y: row + 1 }, { x: col + 1, y: row + 1 }, z, z_front_l, FaceSpriteKey(key, 'l'), IsWaterTile(GetTile(col, row + 1)));
    }
    const z_front_r = GetTileZ(col + 1, row);
    if (z_front_r < z - 0.001) {
      this.DrawFace(ctx, { x: col + 1, y: row }, { x: col + 1, y: row + 1 }, z, z_front_r, FaceSpriteKey(key, 'r'), IsWaterTile(GetTile(col + 1, row)));
    }

    // 윗면 (체크무늬로 타일 구분을 명확히)
    // → 타일 테두리 완전 제거: 체크무늬 없이 한 가지 색(a)만 써서 바닥이 한 장으로 이어져 보이게 한다 (b 는 되돌릴 때 사용)
    const center = WorldToScreen(col + 0.5, row + 0.5, z);
    DrawSprite(ctx, TileSpriteKey(key, 'a'), center.x, center.y);
  }

  /** 옆면: 실제 높이만큼의 면 모양으로 잘라(clip) 옆면 텍스처 PNG 를 그린다 */
  private DrawFace(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    b: Vec2,
    z_top: number,
    z_bottom: number,
    sprite_id: string,
    foam: boolean,
  ): void {
    const pts = [
      WorldToScreen(a.x, a.y, z_top),
      WorldToScreen(b.x, b.y, z_top),
      WorldToScreen(b.x, b.y, z_bottom),
      WorldToScreen(a.x, a.y, z_bottom),
    ];
    // 이웃 옆면과의 이음매 제거: 자르는 범위를 윗변 방향으로 1px 씩 넓히고, 무늬를 앞뒤로 1px 밀어 한 번 더 그린다
    // (옆면 무늬는 윗변 방향으로 같은 모양이 이어지므로 밀어 그려도 모양이 바뀌지 않는다)
    const len = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
    const ux = (pts[1].x - pts[0].x) / len;
    const uy = (pts[1].y - pts[0].y) / len;
    const clip_pts = [
      { x: pts[0].x - ux, y: pts[0].y - uy },
      { x: pts[1].x + ux, y: pts[1].y + uy },
      { x: pts[2].x + ux, y: pts[2].y + uy },
      { x: pts[3].x - ux, y: pts[3].y - uy },
    ];
    ctx.save();
    PolygonPath(ctx, clip_pts);
    ctx.clip();
    DrawSprite(ctx, sprite_id, pts[0].x - ux, pts[0].y - uy);
    DrawSprite(ctx, sprite_id, pts[0].x + ux, pts[0].y + uy);
    DrawSprite(ctx, sprite_id, pts[0].x, pts[0].y);
    ctx.restore();
    // 물에 닿는 부분의 하얀 거품선
    if (foam) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[3].x, pts[3].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.stroke();
    }
  }

  /**
   * 개발용 좌표 표시 — 모든 칸의 윗면 가운데에 「col,row」 (화면 고정 크기 글자, 물 칸은 흐리게).
   * 마우스를 올린 칸은 크게 강조한다. 좌표 = data/mapLayout.ts 의 MAP_ROWS (col = 문자 인덱스, row = 줄 번호)
   */
  private DrawTileCoords(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const font_px = Math.round(Math.min(11, Math.max(8, 9 * cam.zoom)));
    ctx.font = `800 ${font_px}px ${UI_FONT}`;
    for (let row = 0; row < MAP_ROW_COUNT; row++) {
      for (let col = 0; col < MAP_COL_COUNT; col++) {
        const tile = GetTile(col, row);
        const b = WorldToScreen(col + 0.5, row + 0.5, GetTileZ(col, row));
        const v = cam.BoardToView(b.x, b.y);
        if (v.x < -20 || v.y < -20 || v.x > this.view_w + 20 || v.y > this.view_h + 20) {
          continue;
        }
        const label = `${col},${row}`;
        ctx.globalAlpha = IsWaterTile(tile) ? 0.45 : 0.9;
        ctx.strokeStyle = 'rgba(30,40,50,0.75)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(label, v.x, v.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, v.x, v.y);
      }
    }
    // 마우스를 올린 칸: 노란 말풍선으로 크게
    const h = this.hover_tile;
    if (h) {
      const b = WorldToScreen(h.col + 0.5, h.row + 0.5, GetTileZ(h.col, h.row));
      const v = cam.BoardToView(b.x, b.y);
      const label = `(${h.col}, ${h.row})`;
      ctx.globalAlpha = 1;
      ctx.font = `900 13px ${UI_FONT}`;
      const w = ctx.measureText(label).width + 12;
      RoundRectPath(ctx, v.x - w / 2, v.y - 22, w, 18, 9);
      ctx.fillStyle = '#ffd54a';
      ctx.fill();
      ctx.fillStyle = '#3a2a10';
      ctx.fillText(label, v.x, v.y - 13);
    }
    ctx.restore();
  }

  /** 꾸미기 모드: 데코를 둘 수 있는 빈 타일에 점선 격자 */
  private DrawPlaceableHints(ctx: CanvasRenderingContext2D, z_filter: (z: number) => boolean, only?: TilePos): void {
    const Hint = (pos: TilePos) => {
      if (!IsTilePlaceable(pos.col, pos.row) || this.frame_occupancy.has(TileKey(pos.col, pos.row))) {
        return;
      }
      const z = GetTileZ(pos.col, pos.row);
      if (!z_filter(z)) {
        return;
      }
      const key = TileKey(pos.col, pos.row);
      let path = this.hint_paths.get(key);
      if (!path) {
        // 타일 모양은 변하지 않으므로 처음 한 번만 만든다
        const c = WorldToScreen(pos.col + 0.5, pos.row + 0.5, z);
        path = new Path2D();
        path.moveTo(c.x, c.y - 16 * 0.82);
        path.lineTo(c.x + 32 * 0.82, c.y);
        path.lineTo(c.x, c.y + 16 * 0.82);
        path.lineTo(c.x - 32 * 0.82, c.y);
        path.closePath();
        this.hint_paths.set(key, path);
      }
      ctx.stroke(path);
    };
    // 꾸미기 아이템을 배치 중이거나 선택했을 때: 바닥 타일 경계를 실선 격자로 보여 준다 (평소에는 경계선 없음)
    const Grid = (pos: TilePos) => {
      const z = GetTileZ(pos.col, pos.row);
      if (!z_filter(z)) {
        return;
      }
      const key = TileKey(pos.col, pos.row);
      let path = this.grid_paths.get(key);
      if (!path) {
        const pts = this.TileCorners(pos.col, pos.row, z);
        path = new Path2D();
        path.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) {
          path.lineTo(pts[i].x, pts[i].y);
        }
        path.closePath();
        this.grid_paths.set(key, path);
      }
      ctx.stroke(path);
    };
    ctx.save();
    if (this.decor_edit?.placing || this.decor_edit?.selected_uid) {
      ctx.strokeStyle = 'rgba(60,95,30,0.32)';
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      if (only) {
        Grid(only);
      } else {
        for (const p of this.ground_tiles) {
          Grid(p);
        }
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1;
    ctx.setLineDash(HINT_DASH);
    if (only) {
      Hint(only);
    } else {
      for (const p of this.ground_tiles) {
        Hint(p);
      }
    }
    ctx.restore();
  }

  /** 꾸미기 모드: 선택된 데코 외곽선 + 배치 고스트(유효 초록 / 불가 빨강) */
  private DrawDecorOverlay(ctx: CanvasRenderingContext2D, game: Game, edit: DecorEditState, t: number): void {
    const MarkTile = (pos: TilePos, fill: string, stroke: string) => {
      const pts = this.TileCorners(pos.col, pos.row, GetStandZ(pos.col, pos.row));
      FillPolygon(ctx, pts, fill);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    const pulse = 0.5 + Math.sin(t * 5) * 0.5;

    if (edit.selected_uid && !edit.placing) {
      const placed = game.save.placed_decorations.find((p) => p.uid === edit.selected_uid);
      const def = placed ? DECOR_MAP[placed.decor_id] : null;
      if (placed && def) {
        for (const tile of GetFootprintTiles(def, placed.col, placed.row, placed.rotation)) {
          MarkTile(tile, `rgba(255,200,80,${0.12 + pulse * 0.1})`, `rgba(255,170,40,${0.6 + pulse * 0.4})`);
        }
      }
    }

    const p = edit.placing;
    if (!p) {
      return;
    }
    const def = DECOR_MAP[p.decor_id];
    if (!def) {
      return;
    }
    const check = CheckPlacement(game.save, p.decor_id, p.col, p.row, p.rotation, p.uid, this.frame_occupancy);
    const bad_keys = new Set(check.bad.map((b) => TileKey(b.col, b.row)));
    for (const tile of check.tiles) {
      if (check.ok) {
        MarkTile(tile, 'rgba(110,220,110,0.38)', 'rgba(70,190,70,0.95)');
      } else if (bad_keys.has(TileKey(tile.col, tile.row))) {
        MarkTile(tile, 'rgba(240,80,70,0.45)', 'rgba(220,50,40,0.95)');
      } else {
        MarkTile(tile, 'rgba(240,120,110,0.22)', 'rgba(220,80,70,0.6)');
      }
    }
    const c = GetDecorCenter(def, p.col, p.row, p.rotation);
    const pos = WorldToScreen(c.x, c.y, GetStandZ(p.col, p.row));
    const sprite = GetDecorSprite(def.id, p.rotation);
    DrawSprite(ctx, sprite.id, pos.x, pos.y, {
      flip: sprite.flip,
      alpha: check.ok ? 0.75 + pulse * 0.15 : 0.45,
    });
  }

  /**
   * 꾸미기 조작 원 (화면 좌표) — 배치 중인 고스트나 선택한 데코를 크게 둘러싼 원과,
   * 그 원 위쪽의 회전(-60°) · 이동(-20°) · 완료(+20°) · 회수(+60°) 아이콘 (맨 위 = 0°)
   * - 원 색: 배치 가능 초록 / 불가 빨강 / 선택(배치된 데코) 금색
   * - 완료: 배치 중이면 확정(놓을 수 없으면 흐리게), 선택 중이면 선택 해제
   */
  private DrawDecorHandles(ctx: CanvasRenderingContext2D, game: Game, edit: DecorEditState, t: number): void {
    const p = edit.placing;
    const placed = !p && edit.selected_uid ? game.save.placed_decorations.find((d) => d.uid === edit.selected_uid) ?? null : null;
    const target = p ?? placed;
    const def = target ? DECOR_MAP[target.decor_id] : null;
    if (!target || !def) {
      return;
    }
    const ok = p ? CheckPlacement(game.save, p.decor_id, p.col, p.row, p.rotation, p.uid, this.frame_occupancy).ok : true;
    const cam = this.camera;
    const c = GetDecorCenter(def, target.col, target.row, target.rotation);
    const base = WorldToScreen(c.x, c.y, GetStandZ(target.col, target.row));
    const info = GetSpriteInfo(GetDecorSprite(def.id, target.rotation).id);
    // 원 중심은 그림의 가운데, 반지름은 그림과 footprint 를 모두 감싸는 크기
    const size = GetFootprintSize(def, target.rotation);
    const foot_half = ((size.w + size.h) / 2) * 32 * 0.75;
    const sprite_mid = info ? info.ay - info.h / 2 : 16;
    const sprite_half = info ? Math.max(info.w, info.h) * 0.55 : 30;
    const v = cam.BoardToView(base.x, base.y - sprite_mid * 0.6);
    const radius = Math.min(130, Math.max(66, Math.max(sprite_half, foot_half) * cam.zoom * 0.8 + 8));
    const color = !p ? '#ffb22e' : ok ? '#48c25a' : '#e0473c';

    ctx.save();
    // 원: 옅은 안쪽 채움 + 흰 테두리 위에 색 점선이 천천히 돈다
    ctx.beginPath();
    ctx.arc(v.x, v.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.stroke();
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -t * 14;
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);

    const btn_r = 21;
    // 원 맨 위를 0° 로 보고 -60° · -20° · +20° · +60° 에 회전 · 이동 · 완료 · 회수 (캔버스 각도는 맨 위가 -90°)
    const TOP = -Math.PI / 2;
    const STEP = (Math.PI / 180) * 40;
    const handles: { id: DecorHandle; angle: number; icon: string; fill: string; enabled: boolean }[] = [
      { id: 'rotate', angle: TOP - STEP * 1.5, icon: 'rotate', fill: '#ffffff', enabled: true },
      { id: 'move', angle: TOP - STEP * 0.5, icon: 'move', fill: '#ffffff', enabled: true },
      { id: 'confirm', angle: TOP + STEP * 0.5, icon: 'check', fill: p ? (ok ? '#7bd88a' : '#e8e2d8') : '#ffd77a', enabled: !p || ok },
      { id: 'retrieve', angle: TOP + STEP * 1.5, icon: 'retrieve', fill: '#ffe9c7', enabled: true },
    ];
    for (const h of handles) {
      const hx = v.x + Math.cos(h.angle) * radius;
      const hy = v.y + Math.sin(h.angle) * radius;
      const hovered = this.hover_handle === h.id;
      const r = hovered ? btn_r + 2 : btn_r;
      this.handle_hits.push({ id: h.id, x: hx, y: hy, r: btn_r });
      ctx.globalAlpha = h.enabled ? 1 : 0.6;
      // 그림자 → 버튼 원 → 색 테두리 → 아이콘
      ctx.beginPath();
      ctx.arc(hx, hy + 3, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(40,40,30,0.25)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fillStyle = h.fill;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();
      const img = GetImage(UiIconUrl(h.icon));
      if (img) {
        const s = r * 1.15;
        ctx.drawImage(img, hx - s / 2, hy - s / 2, s, s);
      }
    }
    ctx.restore();
  }

  /** 호버 / 선택 스팟 타일 하이라이트 (z 조건에 맞는 타일만) */
  private DrawHighlights(ctx: CanvasRenderingContext2D, z_filter: (z: number) => boolean, only?: TilePos): void {
    if (this.decor_edit?.active) {
      this.DrawPlaceableHints(ctx, z_filter, only);
      if (this.decor_edit.placing) {
        return; // 배치 중에는 고스트가 호버 표시를 대신한다
      }
    }
    if (this.selected_spot_id) {
      const def = SPOT_MAP[this.selected_spot_id];
      if (def) {
        this.MarkTileSoft(ctx, def.tile, z_filter, only, '#ffc450', 0.3, 0.95);
        this.MarkTileSoft(ctx, def.stand_tile, z_filter, only, '#ffc450', 0.18, 0.6);
      }
    }
    if (this.hover_tile) {
      const h = this.hover_tile;
      if (GetTile(h.col, h.row) !== '~' || FindSpotAtTile(h)) {
        this.MarkTileSoft(ctx, h, z_filter, only, '#ffffff', 0.2, 0.85);
      }
    }
  }

  /**
   * 부드러운 타일 하이라이트 — 타일보다 조금 안쪽의 둥근 마름모 + 옅은 바깥 테.
   * 딱딱한 흰 2px 테두리 대신 클레이 톤에 맞춘 표시 (색은 globalAlpha 로, 문자열 할당 없음)
   */
  private MarkTileSoft(
    ctx: CanvasRenderingContext2D,
    pos: TilePos,
    z_filter: (z: number) => boolean,
    only: TilePos | undefined,
    color: string,
    fill_alpha: number,
    line_alpha: number,
  ): void {
    if (only && (only.col !== pos.col || only.row !== pos.row)) {
      return;
    }
    const z = GetStandZ(pos.col, pos.row);
    if (!z_filter(z)) {
      return;
    }
    const c = WorldToScreen(pos.col + 0.5, pos.row + 0.5, z);
    const hw = 32 * 0.86;
    const hh = 16 * 0.86;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - hh);
    ctx.lineTo(c.x + hw, c.y);
    ctx.lineTo(c.x, c.y + hh);
    ctx.lineTo(c.x - hw, c.y);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = fill_alpha;
    ctx.fill();
    ctx.globalAlpha = line_alpha * 0.35;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = line_alpha;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /**
   * 모닥불 — 2장 프레임 애니메이션 (맵 소품 · 보부상 장식 공용)
   * 2026-12-08: 받침+불꽃(campfire_base/flame) 흔들기 → 직접 만든 decor_campfire · decor_campfire_flam 을 번갈아 그린다.
   * 두 프레임 길이를 조금 다르게(0.22초 / 0.17초) 해서 일정한 깜빡임처럼 보이지 않게 한다
   */
  private DrawCampfireAt(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number): void {
    const phase = (t + x * 0.0013) % 0.39; // 여러 개를 놓아도 박자가 똑같이 맞지 않도록 위치로 조금 어긋나게
    DrawSprite(ctx, phase < 0.22 ? 'decor_campfire' : 'decor_campfire_flam', x, y, { scale: s });
  }

  private DrawProp(ctx: CanvasRenderingContext2D, prop: PropDef, t: number): void {
    if (!prop.blocks_decor && this.decor_tiles.has(TileKey(prop.col, prop.row))) {
      return; // 비켜나는 장식: 그 칸에 꾸미기가 놓이면 숨는다 (회수하면 scene 이 다시 만들어져 다시 보임)
    }
    const z = GetStandZ(prop.col, prop.row);
    const p = WorldToScreen(prop.col + 0.5, prop.row + 0.5, z);
    const s = prop.scale ?? 1;
    if (prop.sprite === 'waterfall') {
      // 프레임 애니메이션 (waterfall_0 ~ waterfall_5)
      const frame = Math.floor(t * 0.9 * WATERFALL_FRAMES) % WATERFALL_FRAMES;
      DrawSprite(ctx, FrameSpriteKey('waterfall', frame), p.x, p.y, { scale: s });
      return;
    }
    if (prop.sprite === 'campfire') {
      this.DrawCampfireAt(ctx, p.x, p.y, s, t);
      return;
    }
    if (prop.sprite.startsWith('flower_')) {
      // 바람에 살랑임
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(t * 1.6 + prop.col * 1.3 + prop.row) * 0.08);
      DrawSprite(ctx, prop.sprite, 0, 0, { scale: s });
      ctx.restore();
      return;
    }
    DrawSprite(ctx, prop.sprite, p.x, p.y, { scale: s });
  }

  /** 낚시찌 — 파문은 코드 연출, 찌는 PNG. bite 이면 물속으로 쏙 들어간다 */
  private DrawBobber(ctx: CanvasRenderingContext2D, p: Vec2, t: number, bite: boolean): void {
    const sink = bite ? 3 + Math.abs(Math.sin(t * 14)) * 3 : Math.sin(t * 3) * 1.2;
    const ring_phase = (t * (bite ? 1.8 : 0.7)) % 1;
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.7 * (1 - ring_phase);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 4 + ring_phase * (bite ? 14 : 9), 2 + ring_phase * (bite ? 7 : 4.5), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - 10, p.y - 24, 20, 24.5);
    ctx.clip();
    DrawSprite(ctx, 'bobber', p.x, p.y + sink);
    ctx.restore();
  }

  /** 운영자 / 동물 도우미 / 낚시찌를 깊이 리스트에 추가 (캐릭터는 데코 footprint 기준으로 깊이 보정) */
  private CollectActors(items: Drawable[], game: Game, caretaker: Caretaker, t: number, decor_boxes: readonly FootprintBox[]): void {
    const ctx = this.ctx;
    for (const def of SPOT_DEFS) {
      const st = game.GetSpot(def.id);
      if (def.trees) {
        // 벌목장 나무는 잠겨 있어도 서 있어야 하므로 잠금 검사 전에 넣는다
        const chopping_now = !!st && st.unlocked && st.phase === 'WORKING' && (st.auto || caretaker.IsWorkingAt(def.id));
        const rec = this.TrackChopTree(def, st && st.unlocked ? st.phase : 'IDLE');
        def.trees.forEach((tree, i) => {
          items.push({
            depth: IsoDepth(tree.col, tree.row, 1),
            draw: () => this.DrawChopTree(ctx, def, tree, i, rec, chopping_now, t),
          });
        });
      }
      if (!st || !st.unlocked) {
        continue;
      }
      const active = st.phase === 'WORKING' || st.phase === 'COLLECTED';
      const caretaker_here = caretaker.IsWorkingAt(def.id) && active;
      const bobber = def.kind === 'fishing' && active && (st.auto || caretaker_here) ? this.BobberPos(def) : null;

      if (bobber) {
        const bite = st.phase === 'COLLECTED';
        items.push({
          depth: IsoDepth(def.tile.col, def.tile.row, 0.8),
          draw: () => this.DrawBobber(ctx, bobber, t, bite),
        });
      }

      if (st.auto) {
        // 운영자가 같은 자리에 있으면 도우미는 옆으로 비켜 선다
        const shift = caretaker.focus_spot?.id === def.id ? 0.3 : 0;
        const hx = def.stand_tile.col + 0.5 - shift;
        const hy = def.stand_tile.row + 0.5 + shift;
        const hz = GetStandZ(def.stand_tile.col, def.stand_tile.row);
        const facing = this.FacingTo(hx, hy, def.tile.col + 0.5, def.tile.row + 0.5);
        const helper_id = GetSpotHelper(game.save, def.id); // 2026-12-04: 스팟 → 동물 배정표
        const asleep = IsHelperAsleep(game.save, helper_id);
        let action: AnimalAction = 'idle';
        if (asleep) {
          action = 'idle'; // 잠든 동물은 가만히 (아래에서 낮게 눌러 그리고 Zzz)
        } else if (st.phase === 'COLLECTED') {
          action = 'cheer';
        } else if (st.phase === 'WORKING') {
          action = def.kind === 'fishing' ? 'fish' : 'inspect';
        }
        const phase_t = t + def.tile.col;
        items.push({
          depth: MoverSortKey(hx, hy, IsoDepth(hx, hy, 0.05), decor_boxes),
          draw: () => {
            const pos = WorldToScreen(hx, hy, hz);
            // 기뻐하기는 깡충, 그 외에는 숨쉬듯 살짝 들썩임 (그림자는 바닥에 고정)
            const lift = action === 'cheer' ? Math.abs(Math.sin(phase_t * 9)) * 6 : Math.max(0, Math.sin(phase_t * 3)) * 0.8;
            DrawSprite(ctx, 'shadow', pos.x, pos.y, { scale: 0.69 });
            if (asleep) {
              this.DrawSleepingHelper(ctx, CharacterSpriteKey(helper_id, 'idle'), pos.x, pos.y, facing, phase_t);
              return;
            }
            let sprite_id = CharacterSpriteKey(helper_id, action);
            if (def.kind === 'chopping' && st.phase === 'WORKING') {
              // 도끼질: 치켜든 프레임(0) ↔ 내려찍는 프레임(1). 도끼 그림이 없는 동물은 채집 포즈로 대신한다
              const chop_id = CharacterSpriteKey(helper_id, `chop_${this.ChopSwing(t, def).frame}`);
              if (GetSpriteInfo(chop_id)) {
                sprite_id = chop_id;
              }
            }
            DrawSprite(ctx, sprite_id, pos.x, pos.y - lift, { flip: facing === -1 });
            const tip = GetSpriteTip(sprite_id);
            if (tip && bobber) {
              const twitch = Math.sin(phase_t * 2.2) * 1.5;
              DrawFishingLine(ctx, { x: pos.x + tip.x * facing, y: pos.y - lift + tip.y + twitch }, bobber);
            }
          },
        });
      }
    }

    // 거북이 보부상 — 땅에서는 엉금엉금(앞뒤로 늘었다 줄었다), 물에서는 몸 아래가 잠긴 채 헤엄
    const peddler = this.peddler;
    if (peddler && peddler.IsVisible()) {
      const px = peddler.x;
      const py = peddler.y;
      items.push({
        depth: MoverSortKey(px, py, IsoDepth(px, py, 0.04), decor_boxes),
        draw: () => this.DrawPeddler(ctx, peddler, t),
      });
    }

    // 운영자
    const focus = caretaker.focus_spot;
    // 포즈 → 스프라이트: caretaker_idle / caretaker_walk_0·1 / caretaker_rod / caretaker_net
    let sprite_id = CharacterSpriteKey('caretaker', 'idle');
    let bob = Math.sin(t * 2) * 0.5;
    let bobber: Vec2 | null = null;
    if (caretaker.walking) {
      sprite_id = CharacterSpriteKey('caretaker', Math.sin(t * 11) >= 0 ? 'walk_0' : 'walk_1');
      bob = (Math.abs(Math.sin(t * 11)) - 1) * 2; // 걷기 프레임에 들린 높이가 포함되어 있어 보정
    } else if (focus && caretaker.IsWorkingAt(focus.id)) {
      const st = game.GetSpot(focus.id);
      if (st && st.unlocked && (st.phase === 'WORKING' || st.phase === 'COLLECTED')) {
        const tool = focus.kind === 'fishing' ? 'rod' : focus.kind === 'chopping' ? `axe_${st.phase === 'WORKING' ? this.ChopSwing(t, focus).frame : 0}` : 'net';
        sprite_id = CharacterSpriteKey('caretaker', tool);
        if (focus.kind === 'fishing') {
          bobber = this.BobberPos(focus);
        }
      }
    }
    items.push({
      depth: MoverSortKey(caretaker.x, caretaker.y, IsoDepth(caretaker.x, caretaker.y, 0.06), decor_boxes),
      draw: () => {
        const pos = WorldToScreen(caretaker.x, caretaker.y, caretaker.z);
        const f = caretaker.facing;
        DrawSprite(ctx, 'shadow', pos.x, pos.y, { scale: 0.875 });
        DrawSprite(ctx, sprite_id, pos.x, pos.y - bob, { flip: f === -1 });
        const tip = GetSpriteTip(sprite_id);
        if (tip && bobber) {
          DrawFishingLine(ctx, { x: pos.x + tip.x * f, y: pos.y - bob + tip.y }, bobber);
        }
      },
    });
  }

  /**
   * 도끼질 박자 — 한 번에 0.87초: 앞 62% 는 치켜든 자세(0), 나머지는 내려찍은 자세(1).
   * hit = 막 찍은 순간 1 → 다음 치켜들기까지 0 으로 줄어든다 (나무 흔들림·나뭇조각 세기)
   * 같은 스팟의 운영자·도우미·나무가 같은 박자를 쓰도록 스팟 위치로 위상을 정한다
   */
  private ChopSwing(t: number, def: SpotDef): { frame: 0 | 1; hit: number } {
    const ph = (t * 1.15 + def.tile.col * 0.37) % 1;
    return ph < 0.62 ? { frame: 0, hit: 0 } : { frame: 1, hit: 1 - (ph - 0.62) / 0.38 };
  }

  /**
   * 벌목장 상태 변화를 기억한다 — 완료로 바뀌면 대상 나무가 쓰러지고, 완료에서 벗어나면(수령) 그 나무가 다시 자라며
   * 다음 사이클은 옆 나무를 벤다 (나무를 번갈아 벤다)
   */
  private TrackChopTree(def: SpotDef, phase: SpotPhase): ChopRecord {
    const now = this.frame_now;
    let rec = this.chop_trees[def.id];
    if (!rec) {
      // 처음 볼 때 이미 완료 상태면 쓰러져 있는 모습부터 (애니메이션 없이)
      rec = { phase, fell_at: phase === 'COLLECTED' ? now - 60000 : -1e12, regrow_at: -1e12, target: 0, regrow_index: -1 };
      this.chop_trees[def.id] = rec;
    }
    if (rec.phase !== phase) {
      if (phase === 'COLLECTED') {
        rec.fell_at = now;
      } else if (rec.phase === 'COLLECTED') {
        rec.regrow_at = now;
        rec.regrow_index = rec.target;
        rec.target = (rec.target + 1) % Math.max(1, def.trees?.length ?? 1);
      }
      rec.phase = phase;
    }
    return rec;
  }

  /**
   * 벌목 나무
   *   서 있음: 도끼질 박자에 맞춰 흔들리고 나뭇조각이 튄다
   *   완료(COLLECTED): 섬 안쪽으로 쓰러지며 땅에 닿자마자 사라지고(흙먼지), 수령할 때까지 그루터기만 남는다
   *   수령 뒤: 그루터기에서 새싹이 쑥 자라 원래 크기로 (잎 반짝이)
   */
  private DrawChopTree(ctx: CanvasRenderingContext2D, def: SpotDef, tree_def: ChopTreeDef, index: number, tree: ChopRecord, chopping_now: boolean, t: number): void {
    const z = GetStandZ(tree_def.col, tree_def.row);
    const base = WorldToScreen(tree_def.col + 0.5, tree_def.row + 0.5, z);
    const now = this.frame_now;
    const TREE = tree_def.sprite;
    const TREE_SCALE = tree_def.scale;
    const away = tree_def.fall; // 쓰러지는 화면 방향 (섬 안쪽)
    const is_target = index === tree.target;

    if (tree.phase === 'COLLECTED' && is_target) {
      DrawSprite(ctx, 'stump', base.x, base.y);
      const ms = now - tree.fell_at;
      // 쓰러지는 나무: 0.55초 동안 넘어가고, 땅에 닿으면 0.25초 만에 사라진다 → 수령(탭)할 때까지 그루터기만 남는다
      const FALL_MS = 550;
      const FADE_MS = 250;
      if (ms < FALL_MS + FADE_MS) {
        const k = Math.min(1, ms / FALL_MS);
        const fade = ms > FALL_MS ? 1 - (ms - FALL_MS) / FADE_MS : 1;
        ctx.save();
        ctx.translate(base.x, base.y - 3);
        ctx.rotate(k * k * 1.32 * away);
        DrawSprite(ctx, TREE, 0, 0, { scale: TREE_SCALE, alpha: fade });
        ctx.restore();
      }
      // 흙먼지: 쓰러진 나무 끝 쪽에서 잠깐 피어오른다
      const dust = (ms - 520) / 650;
      if (dust > 0 && dust < 1) {
        ctx.fillStyle = '#d9c7a4';
        for (let i = 0; i < 5; i++) {
          const dx = away * (28 + i * 11) + Math.sin(i * 2.3) * 4;
          const r = (3 + i % 3) * (0.6 + dust);
          ctx.globalAlpha = 0.55 * (1 - dust);
          ctx.beginPath();
          ctx.arc(base.x + dx, base.y - 2 - dust * 8 - (i % 2) * 3, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      return;
    }

    const grow = (now - tree.regrow_at) / 2600; // 다시 자라는 시간 2.6초 (천천히 쑥쑥)
    if (index === tree.regrow_index && grow >= 0 && grow < 1) {
      // 다시 자람: 그루터기는 서서히 사라지고, 새싹이 살짝 넘치게 컸다가(EaseOutBack) 제 크기로
      DrawSprite(ctx, 'stump', base.x, base.y, { alpha: 1 - grow });
      const c1 = 1.7;
      const e = 1 + (c1 + 1) * Math.pow(grow - 1, 3) + c1 * Math.pow(grow - 1, 2);
      DrawSprite(ctx, TREE, base.x, base.y, { scale: TREE_SCALE * (0.12 + 0.88 * e) });
      // 잎 반짝이가 위로 떠오른다
      ctx.fillStyle = '#b6f08a';
      for (let i = 0; i < 4; i++) {
        const k = (grow * 1.3 + i * 0.22) % 1;
        ctx.globalAlpha = (1 - k) * (1 - grow) * 0.9;
        ctx.beginPath();
        ctx.arc(base.x + (i - 1.5) * 11 + Math.sin(t * 3 + i) * 3, base.y - 20 - k * 40 * (0.4 + e * 0.6), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

    // 서 있는 나무: 도끼질 순간마다 흔들림 + 나뭇조각
    const hit = chopping_now && is_target ? this.ChopSwing(t, def).hit : 0;
    if (hit > 0) {
      ctx.save();
      ctx.translate(base.x, base.y - 3);
      ctx.rotate(Math.sin(t * 46) * 0.05 * hit);
      DrawSprite(ctx, TREE, 0, 3, { scale: TREE_SCALE });
      ctx.restore();
      const k = 1 - hit; // 0 → 1 로 날아간다
      ctx.fillStyle = '#c9925a';
      for (let i = 0; i < 4; i++) {
        const vx = -away * (10 + i * 7);
        const vy = -16 - (i % 2) * 10;
        ctx.globalAlpha = hit;
        ctx.save();
        ctx.translate(base.x - away * 4 + vx * k, base.y - 14 + vy * k + 30 * k * k);
        ctx.rotate(k * 6 + i);
        ctx.fillRect(-2, -1.2, 4, 2.4);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    } else {
      DrawSprite(ctx, TREE, base.x, base.y, { scale: TREE_SCALE });
    }
  }

  private BobberPos(def: SpotDef): Vec2 {
    const off = def.bobber_offset ?? { col: 0, row: 0 };
    return WorldToScreen(def.tile.col + 0.5 + off.col, def.tile.row + 0.5 + off.row, GetTileZ(def.tile.col, def.tile.row));
  }

  /** 거북이 보부상 그림 (보드 좌표). 그림이 왼쪽을 보므로 facing 1(오른쪽)이면 좌우 반전된다 — DrawSprite 가 facing 을 처리 */
  /**
   * 잠든 도우미 (2026-12-04) — 위아래로 살짝 눌러 웅크린 느낌으로 그리고, 머리 위로 「Z」가 천천히 떠오른다
   */
  private DrawSleepingHelper(ctx: CanvasRenderingContext2D, sprite_id: string, x: number, y: number, facing: number, t: number): void {
    const breathe = 1 + Math.sin(t * 1.6) * 0.025;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.04, 0.86 * breathe);
    ctx.globalAlpha = 0.95;
    DrawSprite(ctx, sprite_id, 0, 0, { flip: facing === -1 });
    ctx.restore();
    const info = GetSpriteInfo(sprite_id);
    const top = y - (info ? info.ay * 0.86 : 30);
    ctx.save();
    ctx.font = `900 13px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.45 + i / 3) % 1; // 0 → 1 로 떠오르며 사라짐
      const zx = x + 6 + p * 12;
      const zy = top - 4 - p * 22;
      const size = 9 + p * 6;
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.font = `900 ${size}px ${UI_FONT}`;
      ctx.strokeText('Z', zx, zy);
      ctx.fillStyle = '#6a7fb5';
      ctx.fillText('Z', zx, zy);
    }
    ctx.restore();
  }

  private DrawPeddler(ctx: CanvasRenderingContext2D, p: Peddler, t: number): void {
    const pos = WorldToScreen(p.x, p.y, p.z);
    const swim = p.IsSwimming();
    // 엉금엉금: 기어갈 때 앞뒤로 늘었다 줄었다 + 살짝 들썩 / 쉬는 중에는 숨쉬듯 천천히
    const k = p.moving ? Math.sin(t * 7) : Math.sin(t * 1.6) * 0.35;
    const sx = 1 + k * 0.035;
    const sy = 1 - k * 0.045;
    const lift = p.moving && !swim ? Math.max(0, k) * 1.2 : 0;
    ctx.save();
    if (swim) {
      // 물에 잠긴 아래쪽은 잘라 내고, 둘레에 물결
      const ripple = 1 + Math.sin(t * 3) * 0.08;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y - 4, 26 * ripple, 8 * ripple, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(pos.x - 60, pos.y - 80, 120, 76);
      ctx.clip();
      ctx.translate(pos.x, pos.y + 6 + Math.sin(t * 2.4) * 1.2);
    } else {
      DrawSprite(ctx, 'shadow', pos.x, pos.y, { scale: 1.3 });
      ctx.translate(pos.x, pos.y - lift);
    }
    ctx.scale(sx, sy);
    DrawSprite(ctx, PEDDLER_SPRITE, 0, 0, { flip: p.facing === -1 });
    ctx.restore();
  }

  /** 보부상 마커 — 머무는 동안(상점이 열려 있을 때) 등짐 위에 간판 아이콘 */
  private DrawPeddlerMarker(ctx: CanvasRenderingContext2D, t: number): void {
    this.peddler_hit = null;
    const p = this.peddler;
    if (!p || !p.IsOpen()) {
      return;
    }
    const cam = this.camera;
    const zoom_k = Math.min(1, Math.max(0.75, 0.55 + cam.zoom * 0.5));
    const screen_k = Math.min(1.3, Math.max(0.9, Math.min(this.view_w, this.view_h) / 700));
    const ms = Math.min(1.2, Math.max(0.8, zoom_k * screen_k));
    const b = WorldToScreen(p.x, p.y, p.z);
    const info = GetSpriteInfo(PEDDLER_SPRITE);
    const v = cam.BoardToView(b.x, b.y - (info?.ay ?? 34));
    const mx = v.x;
    const my = v.y - 26 * ms;
    this.peddler_hit = { x: mx, y: my, scale: ms };
    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(ms, ms);
    DrawStationMarker(ctx, {
      x: 0,
      y: 0,
      icon_url: UiIconUrl('shop'),
      accent: '#5aa86a',
      sparkle: 1,
      sparkle_color: '#c9f59a',
      glow: false,
      badge_icon_url: null,
      hovered: this.hover_peddler,
    }, t);
    ctx.restore();
  }

  private FacingTo(fx: number, fy: number, tx: number, ty: number): 1 | -1 {
    return tx - ty - (fx - fy) >= 0 ? 1 : -1;
  }

  /**
   * 상점 마커 — 글자 없이 아이콘 반짝임으로만 상태를 보여 준다
   *   팔 것 없음: 조용히 / 팔 것 있음: 은은한 노란 반짝임 / 가방 가득: 많이 반짝이며 통통
   *   이벤트 진행 중: 금색 테두리·금빛 반짝임 + 🎉 배지 (팔 것이 있으면 많이) / 30분 안에 시작: ⏰ 배지
   * 자세한 내용(배율·남은 시간·수량)은 상점 모달에서 본다
   */
  private DrawStationMarkers(ctx: CanvasRenderingContext2D, game: Game, t: number): void {
    const cam = this.camera;
    this.station_hits.length = 0;
    const zoom_k = Math.min(1, Math.max(0.75, 0.55 + cam.zoom * 0.5));
    const screen_k = Math.min(1.3, Math.max(0.9, Math.min(this.view_w, this.view_h) / 700));
    const ms = Math.min(1.2, Math.max(0.8, zoom_k * screen_k));
    const save = game.save;
    const bag_full = GetBagCount(save) >= save.bagCapacity;
    for (const def of STATION_DEFS) {
      const c = GetStationCenter(def);
      const b = WorldToScreen(c.x, c.y, GetStandZ(def.origin.col, def.origin.row));
      const v = cam.BoardToView(b.x + def.marker_dx, b.y);
      const mx = v.x;
      // 지붕 바로 위 (너무 높으면 뒤쪽 스팟 마커와 겹친다)
      const my = v.y - (62 * Math.min(cam.zoom, 1.6) + 16 * ms);
      this.station_hits.push({ id: def.id, x: mx, y: my, scale: ms });
      const status = this.get_shop_status ? this.get_shop_status(def.id, this.frame_now) : null;
      const has_items = Object.keys(GetShopItems(save, def.id)).length > 0;
      const event = !!status && status.multiplier > 1;
      let sparkle: 0 | 1 | 2 = has_items ? (bag_full ? 2 : 1) : 0;
      let badge: string | null = null;
      if (event) {
        sparkle = has_items ? 2 : 1;
        badge = UiIconUrl('event_on');
      } else if (status?.next && status.next.remain_sec <= 30 * 60) {
        badge = UiIconUrl('event_time');
      }
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(ms, ms);
      DrawStationMarker(ctx, {
        x: 0,
        y: 0,
        icon_url: UiIconUrl(def.icon),
        accent: event ? '#f5c542' : def.accent,
        sparkle,
        sparkle_color: event ? '#ffbf1f' : '#ffe27a',
        glow: event,
        badge_icon_url: badge,
        hovered: this.hover_station === def.id,
      }, t);
      ctx.restore();
    }
  }

  private DrawMarkers(ctx: CanvasRenderingContext2D, game: Game, now: number, t: number): void {
    const cam = this.camera;
    this.marker_hits.length = 0; // 배열 재사용
    const hover_spot = this.hover_tile ? FindSpotAtTile(this.hover_tile) : null;
    // 마커 배율 = 줌 배율 × 화면 크기 배율.
    // 많이 축소된 화면에서는 섬을 가리지 않게 줄이되, 작은 폰에서도 글자가 읽히도록 최소 0.8,
    // 큰 모니터에서는 상대적으로 작아 보이지 않도록 최대 1.25 까지 키운다
    const zoom_k = Math.min(1, Math.max(0.75, 0.55 + cam.zoom * 0.5));
    const screen_k = Math.min(1.3, Math.max(0.9, Math.min(this.view_w, this.view_h) / 700));
    const ms = Math.min(1.25, Math.max(0.8, zoom_k * screen_k));
    for (const def of SPOT_DEFS) {
      const st = game.GetSpot(def.id);
      if (!st) {
        continue;
      }
      const mt = def.marker_tile ?? def.tile;
      const b = WorldToScreen(mt.col + 0.5, mt.row + 0.5, GetStandZ(mt.col, mt.row));
      const v = cam.BoardToView(b.x, b.y);
      const mx = v.x;
      const my = v.y - ((30 + SPOT_KIND_INFO[def.kind].marker_lift) * Math.min(cam.zoom, 1.6) + 20 * ms);
      this.marker_hits.push({ id: def.id, x: mx, y: my, scale: ms });
      const item = st.pending_item_id ? ITEM_MAP[st.pending_item_id] : null;
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(ms, ms);
      DrawSpotMarker(
        ctx,
        {
          x: 0,
          y: 0,
          kind: def.kind,
          phase: st.phase,
          progress: GetSpotProgress(st),
          remaining_sec: GetSpotRemainingSec(st),
          locked: !st.unlocked,
          unlock_cost: def.unlock_cost,
          icon_url: !st.unlocked
            ? UiIconUrl('lock')
            : item && st.phase === 'COLLECTED'
              ? ItemIconUrl(item.id)
              : UiIconUrl(SPOT_KIND_INFO[def.kind].icon),
          rarity_color: item ? RARITY_INFO[item.rarity].color : null,
          helper_icon_url: st.auto ? HelperIconUrl(GetSpotHelper(game.save, def.id)) : null,
          helper_asleep: st.auto && IsHelperAsleep(game.save, GetSpotHelper(game.save, def.id)),
          selected: this.selected_spot_id === def.id,
          hovered: hover_spot === def.id,
        },
        t,
      );
      ctx.restore();
    }
  }
}
