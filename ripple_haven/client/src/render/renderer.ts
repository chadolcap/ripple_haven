import { GAME_CONFIG } from '../config/gameConfig';
import { Camera, type Rect } from '../core/camera';
import { IsoDepth, WorldToScreen, ScreenToWorld, type Vec2 } from '../core/iso';
import type { SpotDef, TilePos } from '../core/types';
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
import { SPOT_DEFS } from '../data/spots';
import type { Caretaker } from '../game/caretaker';
import {
  BuildOccupancy,
  CheckPlacement,
  GetDecorCenter,
  GetFootprintTiles,
  IsTilePlaceable,
  TileKey,
  type DecorEditState,
} from '../game/decorSystem';
import type { Game } from '../game/game';
import { GetSpotProgress, GetSpotRemainingSec } from '../game/spotSystem';
import { DecorSpriteId, DrawSprite, GetSpriteInfo, GetSpriteTip, HelperIconUrl, ItemIconUrl, UiIconUrl } from './assets';
import type { AnimalAction } from './characters';
import { DrawFishingLine } from './characters';
import { FillPolygon, PolygonPath } from './drawUtils';
import type { EffectLayer } from './effects';
import { DrawSpotMarker } from './markers';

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

export class Renderer {
  readonly camera = new Camera();
  hover_tile: TilePos | null = null;
  selected_spot_id: string | null = null;
  decor_edit: DecorEditState | null = null; // 꾸미기 모드 상태 (main 소유)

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

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D 컨텍스트를 만들 수 없습니다.');
    }
    this.ctx = ctx;
    this.island_bounds = GetIslandBounds();
    this.BuildStatic();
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
   * 화면 좌표 → 배치된 데코 uid. 키 큰 데코도 그림 아무 곳이나 누르면 선택되도록
   * 스프라이트 사각형으로 판정하고, 앞쪽(깊이가 큰) 데코를 우선한다.
   */
  PickDecor(game: Game, vx: number, vy: number): string | null {
    const b = this.camera.ViewToBoard(vx, vy);
    let best: { uid: string; depth: number } | null = null;
    for (const placed of game.save.placed_decorations) {
      const def = DECOR_MAP[placed.decor_id];
      const info = def ? GetSpriteInfo(DecorSpriteId(def.id)) : null;
      if (!def || !info) {
        continue;
      }
      const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
      const p = WorldToScreen(c.x, c.y, GetStandZ(placed.col, placed.row));
      const flip = placed.rotation % 2 === 1;
      const left = flip ? p.x - (info.w - info.ax) : p.x - info.ax;
      const top = p.y - info.ay;
      if (b.x >= left && b.x <= left + info.w && b.y >= top && b.y <= top + info.h) {
        const depth = IsoDepth(c.x, c.y);
        if (!best || depth > best.depth) {
          best = { uid: placed.uid, depth };
        }
      }
    }
    return best?.uid ?? null;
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

    // 0) 바다 배경 (화면 좌표)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sea = ctx.createLinearGradient(0, 0, 0, this.view_h);
    sea.addColorStop(0, '#5ccde4');
    sea.addColorStop(1, '#3fb5d6');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, this.view_w, this.view_h);

    // 이하 보드 좌표 (카메라 적용)
    ctx.setTransform(this.dpr * cam.zoom, 0, 0, this.dpr * cam.zoom, this.dpr * cam.offset_x, this.dpr * cam.offset_y);
    this.DrawWaveMarks(ctx, t);

    // 1) 물 타일 (가장 낮음)
    for (const p of this.water_tiles) {
      this.DrawWaterTile(ctx, p.col, p.row, t);
    }
    // 2) 평지 타일 — 오브젝트보다 항상 아래이므로 정렬 리스트에서 제외
    for (const p of this.ground_tiles) {
      this.DrawGroundTile(ctx, p.col, p.row);
    }
    this.DrawHighlights(ctx, (z) => z <= 0);

    // 3) 고지대 블록 + 소품 + 캐릭터를 하나의 리스트로 깊이 정렬
    const items: Drawable[] = [];
    for (const p of this.block_tiles) {
      items.push({
        depth: IsoDepth(p.col, p.row, 0.5),
        draw: () => {
          this.DrawGroundTile(ctx, p.col, p.row);
          this.DrawHighlights(ctx, (z) => z > 0, p);
        },
      });
    }
    for (const p of this.dock_tiles) {
      items.push({
        depth: IsoDepth(p.col, p.row, 0.5),
        draw: () => {
          const c = WorldToScreen(p.col + 0.5, p.row + 0.5, DOCK_Z);
          DrawSprite(ctx, 'dock', c.x, c.y);
        },
      });
    }
    for (const prop of MAP_PROPS) {
      items.push({
        depth: IsoDepth(prop.col, prop.row, 1 + (prop.depth_bias ?? 0)),
        draw: () => this.DrawProp(ctx, prop, t),
      });
    }
    // 꾸미기 데코: 깊이 = footprint 중심 (col + w/2) + (row + h/2). 1×1 이면 소품과 같은 c + r + 1
    for (const placed of game.save.placed_decorations) {
      const def = DECOR_MAP[placed.decor_id];
      if (!def || edit?.placing?.uid === placed.uid) {
        continue; // 이동 중인 데코는 고스트로만 그린다
      }
      const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
      items.push({
        depth: IsoDepth(c.x, c.y),
        draw: () => {
          const p = WorldToScreen(c.x, c.y, GetStandZ(placed.col, placed.row));
          DrawSprite(ctx, DecorSpriteId(def.id), p.x, p.y, { flip: placed.rotation % 2 === 1 });
        },
      });
    }
    this.CollectActors(items, game, caretaker, t);
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) {
      item.draw();
    }
    if (edit) {
      this.DrawDecorOverlay(ctx, game, edit, t);
    }

    // 4) 화면 고정 UI 레이어: 마커 → 플로팅 텍스트 (꾸미기 모드에서는 마커를 흐리게, 터치 불가)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.save();
    if (edit) {
      ctx.globalAlpha = 0.3;
    }
    this.DrawMarkers(ctx, game, now, t);
    ctx.restore();
    if (edit) {
      this.marker_hits = [];
    }
    effects.Draw(ctx, cam);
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
    // 잔잔한 물결 반짝임
    if ((col * 7 + row * 3) % 3 === 0) {
      const c = WorldToScreen(col + 0.5, row + 0.5, z);
      const k = Math.sin(t * 1.5 + col + row * 0.7);
      ctx.strokeStyle = `rgba(255,255,255,${0.25 + k * 0.15})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x - 7 + k * 3, c.y);
      ctx.quadraticCurveTo(c.x + k * 3, c.y - 2.5, c.x + 7 + k * 3, c.y);
      ctx.stroke();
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
      this.DrawFace(ctx, { x: col, y: row + 1 }, { x: col + 1, y: row + 1 }, z, z_front_l, `face_${key}_l`, IsWaterTile(GetTile(col, row + 1)));
    }
    const z_front_r = GetTileZ(col + 1, row);
    if (z_front_r < z - 0.001) {
      this.DrawFace(ctx, { x: col + 1, y: row }, { x: col + 1, y: row + 1 }, z, z_front_r, `face_${key}_r`, IsWaterTile(GetTile(col + 1, row)));
    }

    // 윗면 (체크무늬로 타일 구분을 명확히)
    const center = WorldToScreen(col + 0.5, row + 0.5, z);
    DrawSprite(ctx, `tile_${key}_${(col + row) % 2 === 0 ? 'a' : 'b'}`, center.x, center.y);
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
    ctx.save();
    PolygonPath(ctx, pts);
    ctx.clip();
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
      const c = WorldToScreen(pos.col + 0.5, pos.row + 0.5, z);
      const pts = this.TileCorners(pos.col, pos.row, z).map((p) => ({ x: c.x + (p.x - c.x) * 0.82, y: c.y + (p.y - c.y) * 0.82 }));
      PolygonPath(ctx, pts);
      ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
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
    DrawSprite(ctx, DecorSpriteId(def.id), pos.x, pos.y, {
      flip: p.rotation % 2 === 1,
      alpha: check.ok ? 0.75 + pulse * 0.15 : 0.45,
    });
  }

  /** 호버 / 선택 스팟 타일 하이라이트 (z 조건에 맞는 타일만) */
  private DrawHighlights(ctx: CanvasRenderingContext2D, z_filter: (z: number) => boolean, only?: TilePos): void {
    if (this.decor_edit?.active) {
      this.DrawPlaceableHints(ctx, z_filter, only);
      if (this.decor_edit.placing) {
        return; // 배치 중에는 고스트가 호버 표시를 대신한다
      }
    }
    const Mark = (pos: TilePos, fill: string, stroke: string) => {
      if (only && (only.col !== pos.col || only.row !== pos.row)) {
        return;
      }
      const z = GetStandZ(pos.col, pos.row);
      if (!z_filter(z)) {
        return;
      }
      const pts = this.TileCorners(pos.col, pos.row, z);
      FillPolygon(ctx, pts, fill);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    if (this.selected_spot_id) {
      const def = SPOT_DEFS.find((d) => d.id === this.selected_spot_id);
      if (def) {
        Mark(def.tile, 'rgba(255,196,80,0.28)', 'rgba(255,170,40,0.9)');
        Mark(def.stand_tile, 'rgba(255,196,80,0.18)', 'rgba(255,170,40,0.6)');
      }
    }
    if (this.hover_tile) {
      const h = this.hover_tile;
      if (GetTile(h.col, h.row) !== '~' || FindSpotAtTile(h)) {
        Mark(h, 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0.85)');
      }
    }
  }

  private DrawProp(ctx: CanvasRenderingContext2D, prop: PropDef, t: number): void {
    const z = GetStandZ(prop.col, prop.row);
    const p = WorldToScreen(prop.col + 0.5, prop.row + 0.5, z);
    const s = prop.scale ?? 1;
    if (prop.sprite === 'waterfall') {
      // 프레임 애니메이션 (waterfall_0 ~ waterfall_5)
      const frame = Math.floor(t * 0.9 * WATERFALL_FRAMES) % WATERFALL_FRAMES;
      DrawSprite(ctx, `waterfall_${frame}`, p.x, p.y, { scale: s });
      return;
    }
    if (prop.sprite === 'campfire') {
      // 받침 위에 불꽃을 세로로 흔들어 그린다
      DrawSprite(ctx, 'campfire_base', p.x, p.y, { scale: s });
      const flick = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 21) * 0.05;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s, s * flick);
      DrawSprite(ctx, 'campfire_flame', 0, 0);
      ctx.restore();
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
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ring_phase)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 4 + ring_phase * (bite ? 14 : 9), 2 + ring_phase * (bite ? 7 : 4.5), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - 10, p.y - 24, 20, 24.5);
    ctx.clip();
    DrawSprite(ctx, 'bobber', p.x, p.y + sink);
    ctx.restore();
  }

  /** 운영자 / 동물 도우미 / 낚시찌를 깊이 리스트에 추가 */
  private CollectActors(items: Drawable[], game: Game, caretaker: Caretaker, t: number): void {
    const ctx = this.ctx;
    for (const def of SPOT_DEFS) {
      const st = game.GetSpot(def.id);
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
        let action: AnimalAction = 'idle';
        if (st.phase === 'COLLECTED') {
          action = 'cheer';
        } else if (st.phase === 'WORKING') {
          action = def.kind === 'fishing' ? 'fish' : 'inspect';
        }
        const phase_t = t + def.tile.col;
        items.push({
          depth: IsoDepth(hx, hy, 0.05),
          draw: () => {
            const pos = WorldToScreen(hx, hy, hz);
            // 기뻐하기는 깡충, 그 외에는 숨쉬듯 살짝 들썩임 (그림자는 바닥에 고정)
            const lift = action === 'cheer' ? Math.abs(Math.sin(phase_t * 9)) * 6 : Math.max(0, Math.sin(phase_t * 3)) * 0.8;
            DrawSprite(ctx, 'shadow', pos.x, pos.y, { scale: 0.69 });
            const sprite_id = `${def.helper}_${action}`;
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

    // 운영자
    const focus = caretaker.focus_spot;
    // 포즈 → 스프라이트: caretaker_idle / caretaker_walk_0·1 / caretaker_rod / caretaker_net
    let sprite_id = 'caretaker_idle';
    let bob = Math.sin(t * 2) * 0.5;
    let bobber: Vec2 | null = null;
    if (caretaker.walking) {
      sprite_id = Math.sin(t * 11) >= 0 ? 'caretaker_walk_0' : 'caretaker_walk_1';
      bob = (Math.abs(Math.sin(t * 11)) - 1) * 2; // 걷기 프레임에 들린 높이가 포함되어 있어 보정
    } else if (focus && caretaker.IsWorkingAt(focus.id)) {
      const st = game.GetSpot(focus.id);
      if (st && st.unlocked && (st.phase === 'WORKING' || st.phase === 'COLLECTED')) {
        sprite_id = focus.kind === 'fishing' ? 'caretaker_rod' : 'caretaker_net';
        if (focus.kind === 'fishing') {
          bobber = this.BobberPos(focus);
        }
      }
    }
    items.push({
      depth: IsoDepth(caretaker.x, caretaker.y, 0.06),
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

  private BobberPos(def: SpotDef): Vec2 {
    return WorldToScreen(def.tile.col + 0.5, def.tile.row + 0.5, GetTileZ(def.tile.col, def.tile.row));
  }

  private FacingTo(fx: number, fy: number, tx: number, ty: number): 1 | -1 {
    return tx - ty - (fx - fy) >= 0 ? 1 : -1;
  }

  private DrawMarkers(ctx: CanvasRenderingContext2D, game: Game, now: number, t: number): void {
    const cam = this.camera;
    this.marker_hits = [];
    const hover_spot = this.hover_tile ? FindSpotAtTile(this.hover_tile) : null;
    // 많이 축소된 화면(모바일 세로)에서는 마커가 섬을 가리지 않도록 살짝 작게
    const ms = Math.min(1, Math.max(0.75, 0.55 + cam.zoom * 0.5));
    for (const def of SPOT_DEFS) {
      const st = game.GetSpot(def.id);
      if (!st) {
        continue;
      }
      const b = WorldToScreen(def.tile.col + 0.5, def.tile.row + 0.5, GetStandZ(def.tile.col, def.tile.row));
      const v = cam.BoardToView(b.x, b.y);
      const mx = v.x;
      const my = v.y - (30 * Math.min(cam.zoom, 1.6) + 20 * ms);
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
          progress: GetSpotProgress(st, now),
          remaining_sec: GetSpotRemainingSec(st, now),
          locked: !st.unlocked,
          unlock_cost: def.unlock_cost,
          icon_url: !st.unlocked
            ? UiIconUrl('lock')
            : item && st.phase === 'COLLECTED'
              ? ItemIconUrl(item.id)
              : UiIconUrl(def.kind === 'fishing' ? 'spot_fishing' : 'spot_gathering'),
          rarity_color: item ? RARITY_INFO[item.rarity].color : null,
          helper_icon_url: st.auto ? HelperIconUrl(def.helper) : null,
          selected: this.selected_spot_id === def.id,
          hovered: hover_spot === def.id,
        },
        t,
      );
      ctx.restore();
    }
  }
}
