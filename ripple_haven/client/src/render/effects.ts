import type { Camera } from '../core/camera';
import { WorldToScreen } from '../core/iso';
import { GetImage } from './assets';
import { UI_FONT } from './drawUtils';

/**
 * 획득 연출 레이어 (플로팅 텍스트 + 반짝이 파티클 + 퍼지는 고리)
 * - 월드 좌표에 고정되어 팬/줌을 따라가지만, 글자 크기는 화면 기준으로 일정
 * - 과도하게 쌓이지 않도록 개수·수명을 제한하고, 글자는 화면 밖으로 나가지 않게 안쪽으로 밀어 넣는다
 * - 연출 밀도(SetDensity)에 따라 파티클 양을 줄인다. 무엇을 띄울지는 호출 쪽(main)이 정한다
 */
interface FloatText {
  wx: number;
  wy: number;
  wz: number;
  text: string;
  color: string;
  size: number;
  age: number;
  delay: number;
  life: number;
  icon_url: string | null; // 글자 왼쪽에 붙는 PNG 아이콘
  emphasis: boolean; // 강조 라벨 (RARE! 등) — 크게 튀어나왔다 줄어든다
}

interface Particle {
  wx: number;
  wy: number;
  wz: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Ring {
  wx: number;
  wy: number;
  wz: number;
  color: string;
  age: number;
  life: number;
  radius: number;
}

export type EffectDensity = 'full' | 'reduced' | 'minimal';

/** 상한 — 넘으면 가장 오래된 것부터 지운다 */
const MAX_FLOATS = 24;
const MAX_FLOATS_PER_SPOT = 4; // 같은 자리에 동시에 떠 있는 글자 수
const MAX_PARTICLES = 260;
const MAX_RINGS = 6;
const FLOAT_LIFE = 1.4;
const EMPHASIS_LIFE = 1.9;
const SCREEN_MARGIN = 8; // 화면 가장자리 여백(px)
const OFFSCREEN_SKIP = 60; // 기준점이 화면에서 이만큼 넘게 벗어나면 그리지 않음(px)
const DENSITY_BURST: Record<EffectDensity, number> = { full: 1, reduced: 0.5, minimal: 0 };

/** 수명이 끝난 항목을 제자리에서 지운다 (매 프레임 새 배열을 만들지 않음) */
function CompactAlive<T extends { age: number; life: number }>(list: T[]): void {
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i].age < list[i].life) {
      list[n++] = list[i];
    }
  }
  list.length = n;
}

export interface FloatOptions {
  delay?: number;
  icon_url?: string | null;
}

export class EffectLayer {
  private floats: FloatText[] = [];
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private density: EffectDensity = 'full';

  SetDensity(d: EffectDensity): void {
    this.density = d;
  }

  GetDensity(): EffectDensity {
    return this.density;
  }

  AddFloat(wx: number, wy: number, wz: number, text: string, color: string, size: number = 16, delay: number = 0, icon_url: string | null = null): void {
    this.PushFloat({ wx, wy, wz, text, color, size, age: 0, delay, life: FLOAT_LIFE, icon_url, emphasis: false });
  }

  /** 강조 라벨 (RARE! / EPIC! / 신규 도감! 등) — 크게 튀어나오고 조금 더 오래 머문다 */
  AddLabel(wx: number, wy: number, wz: number, text: string, color: string, size: number, opt: FloatOptions = {}): void {
    this.PushFloat({ wx, wy, wz, text, color, size, age: 0, delay: opt.delay ?? 0, life: EMPHASIS_LIFE, icon_url: opt.icon_url ?? null, emphasis: true });
  }

  private PushFloat(f: FloatText): void {
    // 같은 자리에 너무 많이 쌓이면 그 자리의 가장 오래된 글자를 지운다
    let same = 0;
    let oldest = -1;
    for (let i = 0; i < this.floats.length; i++) {
      const o = this.floats[i];
      if (Math.abs(o.wx - f.wx) < 0.01 && Math.abs(o.wy - f.wy) < 0.01) {
        same++;
        if (oldest < 0) {
          oldest = i; // 배열 앞쪽일수록 먼저 들어온 것
        }
      }
    }
    if (same >= MAX_FLOATS_PER_SPOT && oldest >= 0) {
      this.floats.splice(oldest, 1);
    }
    this.floats.push(f);
    if (this.floats.length > MAX_FLOATS) {
      this.floats.splice(0, this.floats.length - MAX_FLOATS);
    }
  }

  AddBurst(wx: number, wy: number, wz: number, color: string, count: number): void {
    const n = Math.round(count * DENSITY_BURST[this.density]);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 110;
      this.particles.push({
        wx,
        wy,
        wz,
        px: 0,
        py: -30,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 90,
        color: Math.random() < 0.35 ? '#ffffff' : color,
        size: 2 + Math.random() * 3,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
      });
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  /** 바닥에서 퍼지는 고리 (희귀 이상 획득 강조). 최소 연출에서는 생략 */
  AddRing(wx: number, wy: number, wz: number, color: string, radius: number = 46): void {
    if (this.density === 'minimal') {
      return;
    }
    this.rings.push({ wx, wy, wz, color, age: 0, life: 0.75, radius });
    if (this.rings.length > MAX_RINGS) {
      this.rings.shift();
    }
  }

  Clear(): void {
    this.floats.length = 0;
    this.particles.length = 0;
    this.rings.length = 0;
  }

  Update(dt: number): void {
    for (const f of this.floats) {
      if (f.delay > 0) {
        f.delay -= dt;
      } else {
        f.age += dt;
      }
    }
    CompactAlive(this.floats);
    for (const p of this.particles) {
      p.age += dt;
      p.vy += 260 * dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
    }
    CompactAlive(this.particles);
    for (const r of this.rings) {
      r.age += dt;
    }
    CompactAlive(this.rings);
  }

  /** 화면 좌표계(ctx 는 dpr 만 적용된 상태)에서 그린다 */
  Draw(ctx: CanvasRenderingContext2D, camera: Camera): void {
    const view_w = ctx.canvas.clientWidth || ctx.canvas.width;
    const view_h = ctx.canvas.clientHeight || ctx.canvas.height;

    // 고리: 바닥 원근에 맞춘 납작한 타원이 퍼지며 사라진다
    for (const r of this.rings) {
      const b = WorldToScreen(r.wx, r.wy, r.wz);
      const v = camera.BoardToView(b.x, b.y);
      const k = r.age / r.life;
      const rad = r.radius * (0.25 + k * 0.75) * Math.min(1.4, Math.max(0.7, camera.zoom));
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.ellipse(v.x, v.y, rad, rad * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.particles) {
      const b = WorldToScreen(p.wx, p.wy, p.wz);
      const v = camera.BoardToView(b.x, b.y);
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(v.x + p.px, v.y + p.py, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const f of this.floats) {
      if (f.delay > 0) {
        continue;
      }
      const b = WorldToScreen(f.wx, f.wy, f.wz);
      const v = camera.BoardToView(b.x, b.y);
      if (v.x < -OFFSCREEN_SKIP || v.x > view_w + OFFSCREEN_SKIP || v.y < -OFFSCREEN_SKIP || v.y > view_h + OFFSCREEN_SKIP) {
        continue; // 스팟이 화면 밖 멀리 있으면 그리지 않는다 (가장자리로 끌어오면 오히려 헷갈림)
      }
      const k = f.age / f.life;
      let rise: number;
      let pop: number;
      if (f.emphasis) {
        // 강조: 크게 튀어나온 뒤 잠시 머물다 위로 사라진다
        rise = 52 + k * 30;
        pop = k < 0.1 ? 0.5 + (k / 0.1) * 0.8 : k < 0.2 ? 1.3 - ((k - 0.1) / 0.1) * 0.3 : 1;
      } else {
        rise = 34 + k * 46;
        pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.4 : 1;
      }
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const font_px = Math.round(f.size * pop);
      ctx.font = `900 ${font_px}px ${UI_FONT}`;
      const icon = f.icon_url ? GetImage(f.icon_url) : null;
      const icon_size = icon ? font_px * 1.3 : 0;
      const gap = icon ? 3 : 0;
      const text_w = ctx.measureText(f.text).width;
      const total_w = icon_size + gap + text_w;
      // 화면 밖으로 나가지 않게 안쪽으로 밀어 넣는다
      const cx = Math.min(view_w - SCREEN_MARGIN - total_w / 2, Math.max(SCREEN_MARGIN + total_w / 2, v.x));
      const cy = Math.min(view_h - SCREEN_MARGIN - font_px, Math.max(SCREEN_MARGIN + font_px, v.y - rise));
      const left = cx - total_w / 2;
      if (icon) {
        ctx.drawImage(icon, left, cy - icon_size / 2, icon_size, icon_size);
      }
      const tx = left + icon_size + gap + text_w / 2;
      ctx.lineWidth = f.emphasis ? 5 : 4;
      ctx.strokeStyle = 'rgba(60,40,20,0.55)';
      ctx.strokeText(f.text, tx, cy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, tx, cy);
    }
    ctx.globalAlpha = 1;
  }
}
