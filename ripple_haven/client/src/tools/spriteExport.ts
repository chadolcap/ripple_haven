import { GAME_CONFIG } from '../config/gameConfig';
import { WorldToScreen, type Vec2 } from '../core/iso';
import type { HelperSpecies } from '../core/types';
import { UI_ICON_EMOJI } from '../data/icons';
import { ITEM_DEFS } from '../data/items';
import { DOCK_Z, TILE_Z } from '../data/mapLayout';
import { UPGRADE_DEFS } from '../data/upgrades';
import { DECOR_DEFS } from '../data/decor';
import { DecorSpriteId, DecorTurnSpriteId, SPRITE_MANIFEST_FILE, type SpriteInfo } from '../render/assets';
import { DrawAnimal, DrawCaretaker, type AnimalAction } from '../render/characters';
import { EMOJI_FONT, FillClayCircle, FillEllipse, FillPolygon } from '../render/drawUtils';
import {
  DrawBaitBooth,
  DrawBench,
  DrawBucket,
  DrawBush,
  DrawCampfireBase,
  DrawCampfireFlame,
  DrawDockTile,
  DrawFence,
  DrawFenceCorner,
  DrawFishStatue,
  DrawFruitTree,
  DrawSmallBush,
  DrawMailbox,
  DrawSandcastle,
  DrawFishTrap,
  DrawFlower,
  DrawFlowerBed,
  DrawHammock,
  DrawLantern,
  DrawMushroom,
  DrawPine,
  DrawRock,
  DrawFishShop,
  DrawGeneralStore,
  DrawShell,
  DrawSignpost,
  DrawStarfish,
  DrawStump,
  DrawTent,
  DrawWaterfall,
} from '../render/props';

/**
 * PNG 생성 도구 (개발 서버 전용: http://localhost:<포트>/tools/sprite-export.html)
 * - 코드로 그린 임시 그래픽을 2배 해상도 PNG 로 내보내고 sprites.json(크기·기준점)을 만든다.
 * - 각 스프라이트는 투명 영역을 잘라내고, 발 위치(기준점)를 자동 계산한다.
 * - "기존 파일 건너뛰기"가 켜져 있으면 이미 교체한 PNG 와 그 sprites.json 항목은 보존된다.
 */

const SCALE = 2; // PNG 해상도 배율 (보드 1px = PNG 2px)
const SCRATCH_W = 360;
const SCRATCH_H = 360;
const ORIGIN_X = 180; // 스크래치 캔버스 안의 발 위치
const ORIGIN_Y = 250;
const PAD = 2; // 잘라낸 뒤 여백(px)
const ICON_SIZE = 128;

type DrawFn = (ctx: CanvasRenderingContext2D) => Vec2 | null | void;

interface SpriteJob {
  id: string;
  file: string;
  draw: DrawFn;
}

const jobs: SpriteJob[] = [];

function AddJob(folder: string, id: string, draw: DrawFn): void {
  jobs.push({ id, file: `${folder}/${id}.png`, draw });
}

// ── 타일 ──

const ELEV = GAME_CONFIG.tile.elev_step;
const HW = GAME_CONFIG.tile.width / 2;
const HH = GAME_CONFIG.tile.height / 2;

/** 타일 윗면 (마름모, 기준점 = 마름모 중심) */
function DrawDiamond(ctx: CanvasRenderingContext2D, fill: string, line: string): void {
  const pts = [
    { x: 0, y: -HH },
    { x: HW, y: 0 },
    { x: 0, y: HH },
    { x: -HW, y: 0 },
  ];
  FillPolygon(ctx, pts, fill);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
}

const FACE_DROP = 1.6 * ELEV; // 옆면 텍스처 높이 (실제 높이만큼만 잘라 그림)
const FACE_LIP = 0.22 * ELEV; // 윗부분 잔디 테두리

/** 옆면 텍스처 (기준점 = 윗변 시작점). dx = +HW 왼쪽 면 / -HW 오른쪽 면 */
function DrawFaceTexture(ctx: CanvasRenderingContext2D, dx: number, fill: string, lip: string): void {
  const a = { x: 0, y: 0 };
  const b = { x: dx, y: HH };
  FillPolygon(ctx, [a, b, { x: b.x, y: b.y + FACE_DROP }, { x: 0, y: FACE_DROP }], fill);
  FillPolygon(ctx, [a, b, { x: b.x, y: b.y + FACE_LIP }, { x: 0, y: FACE_LIP }], lip);
}

/** 지형 색상 — 파스텔 자연 팔레트 (렌더러에서 옮겨옴) */
const TERRAIN = {
  grass: { top: '#aad94f', top_alt: '#a2d148', line: 'rgba(80,130,40,0.16)', face_l: '#c99c66', face_r: '#ab8152', lip_l: '#8fc63e', lip_r: '#79ad35' },
  sand: { top: '#f5e0aa', top_alt: '#f0d9a0', line: 'rgba(170,130,70,0.14)', face_l: '#e6c98d', face_r: '#d1b179', lip_l: '#e6c98d', lip_r: '#d1b179' },
  plateau: { top: '#b8e05e', top_alt: '#b0d856', line: 'rgba(80,130,40,0.16)', face_l: '#c6bcb1', face_r: '#a99f95', lip_l: '#9fcf48', lip_r: '#89ba3e' },
};

for (const [name, st] of Object.entries(TERRAIN)) {
  // 타일 사이 경계선 제거: 테두리를 윗면과 같은 색으로 그려 이음매를 메운다 (st.line 은 예전 경계선 색, 되돌릴 때 사용)
  AddJob('tiles', `tile_${name}_a`, (ctx) => DrawDiamond(ctx, st.top, st.top));
  AddJob('tiles', `tile_${name}_b`, (ctx) => DrawDiamond(ctx, st.top_alt, st.top_alt));
  AddJob('tiles', `face_${name}_l`, (ctx) => DrawFaceTexture(ctx, HW, st.face_l, st.lip_l));
  AddJob('tiles', `face_${name}_r`, (ctx) => DrawFaceTexture(ctx, -HW, st.face_r, st.lip_r));
}
// 물 타일은 이음매가 보이지 않도록 같은 색으로 테두리를 그린다
AddJob('tiles', 'tile_water_shallow', (ctx) => DrawDiamond(ctx, '#82dfe6', '#82dfe6'));
AddJob('tiles', 'tile_water_pond', (ctx) => DrawDiamond(ctx, '#6fd3ec', '#6fd3ec'));

// ── 소품 ──

AddJob('props', 'pine_light', (ctx) => DrawPine(ctx, 0, 0, 0, 1));
AddJob('props', 'pine_dark', (ctx) => DrawPine(ctx, 0, 0, 1, 1));
AddJob('props', 'rock', (ctx) => DrawRock(ctx, 0, 0, 1));
AddJob('props', 'mushroom_red', (ctx) => DrawMushroom(ctx, 0, 0, '#e86a5a', 1));
AddJob('props', 'mushroom_orange', (ctx) => DrawMushroom(ctx, 0, 0, '#f29a3a', 1));
AddJob('props', 'flower_pink', (ctx) => DrawFlower(ctx, 0, 0, '#f58bb0', 0));
AddJob('props', 'flower_yellow', (ctx) => DrawFlower(ctx, 0, 0, '#ffcf3f', 0));
AddJob('props', 'flower_purple', (ctx) => DrawFlower(ctx, 0, 0, '#b58cf0', 0));
AddJob('props', 'flower_red', (ctx) => DrawFlower(ctx, 0, 0, '#ef5b5b', 0));
AddJob('props', 'bush', (ctx) => DrawBush(ctx, 0, 0, 1, false, 0));
AddJob('props', 'bush_flower', (ctx) => DrawBush(ctx, 0, 0, 1, true, 0));
// 모닥불은 직접 만든 decor_campfire · decor_campfire_flam (custom) 2장 프레임으로 그린다 — campfire_base/flame 은 2026-12-08 삭제
AddJob('props', 'stump', (ctx) => DrawStump(ctx, 0, 0));
AddJob('props', 'bucket', (ctx) => DrawBucket(ctx, 0, 0));
AddJob('props', 'shell_pink', (ctx) => DrawShell(ctx, 6, 2, '#f6b7c4'));
AddJob('props', 'shell_peach', (ctx) => DrawShell(ctx, 6, 2, '#f7c6a3'));
AddJob('props', 'starfish', (ctx) => DrawStarfish(ctx, 0, 0));
AddJob('props', 'dock', (ctx) => {
  // 기준점 = 부두 타일 중심 (상판 높이)
  const foot = WorldToScreen(0.5, 0.5, DOCK_Z);
  ctx.translate(-foot.x, -foot.y);
  DrawDockTile(ctx, 0, 0);
});
AddJob('props', 'bobber', (ctx) => {
  // 기준점 = 수면
  FillClayCircle(ctx, 0, -3, 3.6, '#ffffff');
  ctx.beginPath();
  ctx.arc(0, -3, 3.6, Math.PI, 0);
  ctx.fillStyle = '#e8473f';
  ctx.fill();
});
AddJob('props', 'shadow', (ctx) => FillEllipse(ctx, 0, 0, 16, 5.8, 'rgba(40, 60, 30, 0.2)'));

// 폭포: 기준점 = 폭포가 시작되는 고지대 타일 중심. 6프레임 루프
const WATERFALL_FRAMES = 6;
for (let k = 0; k < WATERFALL_FRAMES; k++) {
  AddJob('props', `waterfall_${k}`, (ctx) => {
    const foot = WorldToScreen(3.5, 3.5, TILE_Z.h);
    ctx.translate(-foot.x, -foot.y);
    DrawWaterfall(ctx, 3, 3, k / (0.9 * WATERFALL_FRAMES));
  });
}

// ── 꾸미기 데코 (props/decor_{id}.png 앞면, props/decor_{id}_back.png 뒷면, 기준점 = footprint 중심) ──
// 회전 0 = 앞면, 1 = 앞면 좌우 반전, 2 = 뒷면, 3 = 뒷면 좌우 반전 (render/assets.ts 의 GetDecorSprite)

const DECOR_DRAW: Record<string, (ctx: CanvasRenderingContext2D, back: boolean) => void> = {
  bench: (ctx, back) => DrawBench(ctx, 0, 0, back),
  lantern: (ctx, back) => DrawLantern(ctx, 0, 0, back),
  flower_bed: (ctx, back) => DrawFlowerBed(ctx, 0, 0, back),
  signpost: (ctx, back) => DrawSignpost(ctx, 0, 0, back),
  fish_trap: (ctx, back) => DrawFishTrap(ctx, 0, 0, back),
  // 맵 소품이던 파랑·주황·노랑 텐트를 꾸미기로 (실제 그림은 직접 만든 custom PNG — 이 코드 그림은 대체용)
  tent_blue: (ctx, back) => DrawTent(ctx, 0, 0, '#4a8fd8', back),
  tent_orange: (ctx, back) => DrawTent(ctx, 0, 0, '#f08a3c', back),
  tent_yellow: (ctx, back) => DrawTent(ctx, 0, 0, '#f5c542', back),
  sandcastle: (ctx, back) => DrawSandcastle(ctx, 0, 0, back),
  mailbox: (ctx, back) => DrawMailbox(ctx, 0, 0, back),
  // 주인공 석상(fish_statue id 유지) — 실제 그림은 caretaker_idle 을 돌로 만든 custom PNG. 이 물고기 석상 코드 그림은 대체용
  fish_statue: (ctx, back) => DrawFishStatue(ctx, 0, 0, back),
  hammock: (ctx, back) => DrawHammock(ctx, 0, 0, back),
  // 맵 정리: 2×2 → 1×1 칸 — 같은 그림을 55% 로 줄여 한 칸에 맞춘다
  bait_booth: (ctx, back) => {
    ctx.scale(0.55, 0.55);
    DrawBaitBooth(ctx, 0, 0, back);
  },
  // 거북이 보부상 장식 (2026-12-03)
  fence: (ctx, back) => DrawFence(ctx, 0, 0, back),
  bush_small: (ctx, back) => DrawSmallBush(ctx, 0, 0, back),
  flower_tree: (ctx, back) => DrawFruitTree(ctx, 0, 0, 'flower', back),
  apple_tree: (ctx, back) => DrawFruitTree(ctx, 0, 0, 'apple', back),
  campfire: (ctx) => {
    DrawCampfireBase(ctx, 0, 0);
    DrawCampfireFlame(ctx, 0, 0, 1);
  },
};
// 앞·뒤·옆 3장으로 4방향을 만드는 데코 (four_sprites) — turn 0·1·2 = 회전 0·1·2 (회전 3 은 1 의 좌우 반전이라 그리지 않음)
const DECOR_DRAW4: Record<string, (ctx: CanvasRenderingContext2D, turn: number) => void> = {
  fence_corner: (ctx, turn) => DrawFenceCorner(ctx, 0, 0, turn),
};
for (const def of DECOR_DEFS) {
  const draw = DECOR_DRAW[def.id];
  const draw4 = DECOR_DRAW4[def.id];
  if (draw4) {
    AddJob('props', DecorSpriteId(def.id), (ctx) => draw4(ctx, 0));
    AddJob('props', DecorTurnSpriteId(def.id), (ctx) => draw4(ctx, 1));
    AddJob('props', DecorSpriteId(def.id, true), (ctx) => draw4(ctx, 2));
  } else if (draw) {
    AddJob('props', DecorSpriteId(def.id), (ctx) => draw(ctx, false));
    if (!def.front_only) {
      AddJob('props', DecorSpriteId(def.id, true), (ctx) => draw(ctx, true)); // front_only(일자 울타리)는 뒷면 그림을 만들지 않는다
    }
  } else {
    console.warn(`[sprite-export] 데코 원본 그림 없음: ${def.id}`);
  }
}

// ── 상점 (12차): 생선가게·잡화점 뒤판/앞판 (기준점 = 2×1 footprint 중심) ──
// 주인 그림(characters/cat_*, raccoon_*)은 클레이 동물 PNG 를 바탕으로 직접 만든 custom 그림이다

AddJob('props', 'fish_shop_back', (ctx) => DrawFishShop(ctx, 0, 0, 'back'));
AddJob('props', 'fish_shop_front', (ctx) => DrawFishShop(ctx, 0, 0, 'front'));
AddJob('props', 'general_store_back', (ctx) => DrawGeneralStore(ctx, 0, 0, 'back'));
AddJob('props', 'general_store_front', (ctx) => DrawGeneralStore(ctx, 0, 0, 'front'));

// ── 캐릭터 (모두 오른쪽을 바라보는 그림 — 왼쪽은 게임에서 좌우 반전) ──

AddJob('characters', 'caretaker_idle', (ctx) => DrawCaretaker(ctx, 0, 0, 0, { walking: false, facing: 1, tool: null }));
AddJob('characters', 'caretaker_walk_0', (ctx) => DrawCaretaker(ctx, 0, 0, Math.PI / 22, { walking: true, facing: 1, tool: null }));
AddJob('characters', 'caretaker_walk_1', (ctx) => DrawCaretaker(ctx, 0, 0, (3 * Math.PI) / 22, { walking: true, facing: 1, tool: null }));
AddJob('characters', 'caretaker_rod', (ctx) => DrawCaretaker(ctx, 0, 0, 0, { walking: false, facing: 1, tool: 'rod' }));
AddJob('characters', 'caretaker_net', (ctx) => DrawCaretaker(ctx, 0, 0, 0, { walking: false, facing: 1, tool: 'net' }));

const SPECIES: HelperSpecies[] = ['bear', 'rabbit', 'squirrel', 'fox', 'dog', 'penguin', 'hippo']; // penguin_*·hippo_* 그림은 custom 이라 덮어쓰지 않음
const ACTIONS: AnimalAction[] = ['idle', 'fish', 'inspect', 'cheer'];
for (const species of SPECIES) {
  for (const action of ACTIONS) {
    AddJob('characters', `${species}_${action}`, (ctx) => DrawAnimal(ctx, 0, 0, species, 0, { action, facing: 1 }));
  }
}

// ── 아이콘 (이모지 → 128×128 PNG) ──

interface IconJob {
  file: string;
  emoji: string;
}

const icon_jobs: IconJob[] = [];
for (const item of ITEM_DEFS) {
  icon_jobs.push({ file: `icons/items/${item.icon_key}.png`, emoji: item.icon });
}
for (const [name, emoji] of Object.entries(UI_ICON_EMOJI)) {
  icon_jobs.push({ file: `icons/ui/${name}.png`, emoji });
}
for (const def of UPGRADE_DEFS) {
  icon_jobs.push({ file: `icons/ui/upgrade_${def.id}.png`, emoji: def.icon });
}
// 도우미 아이콘(icons/ui/helper_{species}.png)은 이모지가 아니라 각 도우미의 idle 그림(머리+상반신)으로 직접 만든 그림이라 생성하지 않는다

// ── 내보내기 처리 ──

interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

function FindAlphaBounds(canvas: HTMLCanvasElement): Bounds | null {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let min_x = width;
  let min_y = height;
  let max_x = -1;
  let max_y = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < min_x) min_x = x;
        if (x > max_x) max_x = x;
        if (y < min_y) min_y = y;
        if (y > max_y) max_y = y;
      }
    }
  }
  if (max_x < 0) {
    return null;
  }
  const x = Math.max(0, min_x - PAD);
  const y = Math.max(0, min_y - PAD);
  return { x, y, w: Math.min(width, max_x + PAD + 1) - x, h: Math.min(height, max_y + PAD + 1) - y };
}

function CanvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG 변환 실패'))), 'image/png');
  });
}

async function Upload(path: string, blob: Blob, skip_existing: boolean): Promise<'saved' | 'skipped'> {
  const qs = `path=${encodeURIComponent(path)}${skip_existing ? '&skip_existing=1' : ''}`;
  const res = await fetch(`/__sprite-export?${qs}`, { method: 'POST', body: blob });
  if (!res.ok) {
    throw new Error(`${path} 저장 실패 (${res.status})`);
  }
  return (await res.text()) === 'skipped' ? 'skipped' : 'saved';
}

const Round2 = (v: number) => Math.round(v * 100) / 100;

async function RenderSprite(job: SpriteJob): Promise<{ blob: Blob; info: SpriteInfo }> {
  const scratch = document.createElement('canvas');
  scratch.width = SCRATCH_W * SCALE;
  scratch.height = SCRATCH_H * SCALE;
  const ctx = scratch.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.setTransform(SCALE, 0, 0, SCALE, ORIGIN_X * SCALE, ORIGIN_Y * SCALE);
  ctx.save();
  const tip = job.draw(ctx) ?? null;
  ctx.restore();

  const b = FindAlphaBounds(scratch);
  if (!b) {
    throw new Error(`${job.id}: 그려진 픽셀이 없습니다`);
  }
  const out = document.createElement('canvas');
  out.width = b.w;
  out.height = b.h;
  (out.getContext('2d') as CanvasRenderingContext2D).drawImage(scratch, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  const info: SpriteInfo = {
    file: job.file,
    w: Round2(b.w / SCALE),
    h: Round2(b.h / SCALE),
    ax: Round2(ORIGIN_X - b.x / SCALE),
    ay: Round2(ORIGIN_Y - b.y / SCALE),
  };
  if (tip) {
    info.tip = [Round2(tip.x), Round2(tip.y)];
  }
  return { blob: await CanvasToBlob(out), info };
}

async function RenderIcon(emoji: string): Promise<Blob> {
  const big = document.createElement('canvas');
  big.width = 256;
  big.height = 256;
  const bctx = big.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  bctx.font = `180px ${EMOJI_FONT}`;
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(emoji, 128, 128);
  const b = FindAlphaBounds(big);
  const out = document.createElement('canvas');
  out.width = ICON_SIZE;
  out.height = ICON_SIZE;
  if (b) {
    // 가운데 정렬 후 116px 상자에 맞춤
    const fit = 116 / Math.max(b.w, b.h);
    const w = b.w * fit;
    const h = b.h * fit;
    (out.getContext('2d') as CanvasRenderingContext2D).drawImage(big, b.x, b.y, b.w, b.h, (ICON_SIZE - w) / 2, (ICON_SIZE - h) / 2, w, h);
  }
  return CanvasToBlob(out);
}

const log_el = document.getElementById('log') as HTMLPreElement;
const run_btn = document.getElementById('run') as HTMLButtonElement;
const skip_chk = document.getElementById('skip-existing') as HTMLInputElement;
const preview_el = document.getElementById('preview') as HTMLDivElement;

function Log(text: string): void {
  log_el.textContent += text + '\n';
  log_el.scrollTop = log_el.scrollHeight;
}

async function RunExport(): Promise<void> {
  run_btn.disabled = true;
  log_el.textContent = '';
  preview_el.innerHTML = '';
  const skip_existing = skip_chk.checked;
  let saved = 0;
  let skipped = 0;

  // 기존 sprites.json — 건너뛴(사용자가 교체했을 수 있는) 스프라이트의 기준점을 보존
  let old_manifest: Record<string, SpriteInfo> = {};
  try {
    const res = await fetch(`/assets/${SPRITE_MANIFEST_FILE}`, { cache: 'no-cache' });
    if (res.ok) {
      old_manifest = (await res.json()) as Record<string, SpriteInfo>;
    }
  } catch {
    old_manifest = {};
  }

  const manifest: Record<string, SpriteInfo> = {};
  for (const job of jobs) {
    // 직접 만든 그림("source": "custom")은 「기존 파일 건너뛰기」 체크와 상관없이 절대 덮어쓰지 않는다
    if (old_manifest[job.id]?.source === 'custom') {
      manifest[job.id] = old_manifest[job.id];
      skipped++;
      Log(`보호     ${job.file} (custom)`);
      continue;
    }
    const { blob, info } = await RenderSprite(job);
    const result = await Upload(job.file, blob, skip_existing);
    manifest[job.id] = result === 'skipped' && old_manifest[job.id] ? old_manifest[job.id] : info;
    if (result === 'saved') {
      saved++;
      const img = document.createElement('img');
      img.src = URL.createObjectURL(blob);
      img.title = job.id;
      preview_el.appendChild(img);
    } else {
      skipped++;
    }
    Log(`${result === 'saved' ? '저장' : '건너뜀'}  ${job.file}`);
  }
  for (const job of icon_jobs) {
    const result = await Upload(job.file, await RenderIcon(job.emoji), skip_existing);
    if (result === 'saved') {
      saved++;
    } else {
      skipped++;
    }
    Log(`${result === 'saved' ? '저장' : '건너뜀'}  ${job.file}`);
  }

  // 생성 작업에 없는, 직접 추가한 custom 스프라이트 항목도 그대로 남긴다
  for (const [id, info] of Object.entries(old_manifest)) {
    if (!manifest[id] && info.source === 'custom') {
      manifest[id] = info;
    }
  }
  const json = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
  await Upload(SPRITE_MANIFEST_FILE, json, false);
  Log(`\n완료 — 저장 ${saved}개, 건너뜀 ${skipped}개, 스프라이트 ${jobs.length}개 / 아이콘 ${icon_jobs.length}개`);
  Log('sprites.json 갱신 완료');
  document.title = 'DONE';
  run_btn.disabled = false;
}

run_btn.addEventListener('click', () => {
  RunExport().catch((err: unknown) => {
    Log(`오류: ${String(err)}`);
    run_btn.disabled = false;
  });
});

if (new URLSearchParams(location.search).get('auto') === '1') {
  run_btn.click();
}
