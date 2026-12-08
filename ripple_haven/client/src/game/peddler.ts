import { GAME_CONFIG } from '../config/gameConfig';
import type { TilePos } from '../core/types';
import { GetStandZ, GetTile, IsWaterTile } from '../core/world';

/**
 * 거북이 보부상 (2026-12-03) — 가끔 바다에서 기어 올라와 잠시 머물다 떠나는 NPC
 * - away   : 섬에 없음. 타이머가 끝나면 무작위 경로로 찾아온다
 * - arrive : 바다 → 모래사장으로 기어 오는 중
 * - stay   : 머무는 중 (이때만 보부상 상점이 열린다). 근처 칸을 느릿느릿 오간다
 * - leave  : 다시 바다로 돌아가는 중
 * 방문 상태는 화면 연출이라 세이브에 넣지 않는다 (다시 접속하면 처음부터 다시 센다)
 * 수치는 config/gameConfig.ts 의 GAME_CONFIG.peddler
 */

export type PeddlerPhase = 'away' | 'arrive' | 'stay' | 'leave';

/** 방문 경로 — path[0] = 바다 시작점, 마지막 = 머무는 자리. wander = 머무는 동안 오가는 칸 */
interface PeddlerRoute {
  path: TilePos[];
  wander: TilePos[];
}

// 좌표는 data/mapLayout.ts 의 MAP_ROWS 기준. 스팟·서는 칸·소품을 피한 모래사장
const ROUTES: PeddlerRoute[] = [
  // 남쪽 모래사장: 먼바다 (7,15) → 얕은 물 (7,13) → 모래 (7,12) → (7,11)
  { path: [{ col: 7, row: 15 }, { col: 7, row: 13 }, { col: 7, row: 12 }, { col: 7, row: 11 }], wander: [{ col: 6, row: 11 }, { col: 8, row: 12 }, { col: 7, row: 11 }] },
  // 서쪽 해안: 먼바다 (-1,10) → 얕은 물 (2,10) → 모래 (3,10) → (5,10). 바위 해안 (2,9) 마커와 겹치지 않게 한 칸 더 안쪽에 머문다
  { path: [{ col: -1, row: 10 }, { col: 2, row: 10 }, { col: 3, row: 10 }, { col: 5, row: 10 }], wander: [{ col: 6, row: 11 }, { col: 5, row: 11 }, { col: 5, row: 10 }] },
  // 2026-12-08 오른쪽(동쪽) 해안까지 이동 범위를 넓힘
  // 동쪽 해안: 먼바다 (17,7) → 얕은 물 (14,7) → 잔디 (13,7) → (11,7). 침엽수 숲 (13,6) · 꽃 덤불 (13,8) 서는 칸 사이로 올라와 안쪽에 머문다
  { path: [{ col: 17, row: 7 }, { col: 14, row: 7 }, { col: 13, row: 7 }, { col: 11, row: 7 }], wander: [{ col: 10, row: 7 }, { col: 11, row: 8 }, { col: 10, row: 6 }, { col: 11, row: 7 }] },
  // 남동쪽 해안: 먼바다 (16,11) → 얕은 물 (13,11) → 잔디 (12,11) → (11,10). 나무 부두 (12,12)~(12,13) 위쪽으로 올라온다
  { path: [{ col: 16, row: 11 }, { col: 13, row: 11 }, { col: 12, row: 11 }, { col: 11, row: 10 }], wander: [{ col: 10, row: 10 }, { col: 12, row: 10 }, { col: 11, row: 9 }, { col: 11, row: 10 }] },
];

export class Peddler {
  phase: PeddlerPhase = 'away';
  x = 0;
  y = 0;
  z = 0;
  facing: 1 | -1 = -1;
  moving = false;
  private timer: number; // away: 다음 방문까지 / stay: 떠날 때까지 (초)
  private route: PeddlerRoute = ROUTES[0];
  private waypoints: { x: number; y: number }[] = [];
  private wander_timer = 0;
  private hold_extra = 0; // 상점이 열려 있어 떠나기를 미룬 시간 (초)

  constructor() {
    this.timer = GAME_CONFIG.peddler.first_visit_sec;
  }

  /** 지금 상점을 열 수 있는지 */
  IsOpen(): boolean {
    return this.phase === 'stay';
  }

  IsVisible(): boolean {
    return this.phase !== 'away';
  }

  /** 지금 서 있는 칸이 물인지 (헤엄치는 모습으로 그린다) */
  IsSwimming(): boolean {
    const tile = GetTile(Math.floor(this.x), Math.floor(this.y));
    return IsWaterTile(tile);
  }

  /** 다음 방문까지 남은 초 (away 일 때만 의미가 있다) */
  GetAwayRemain(): number {
    return this.phase === 'away' ? this.timer : 0;
  }

  /** 떠나기까지 남은 초 (stay 일 때만 의미가 있다, 상점 창 표시용) */
  GetStayRemain(): number {
    return this.phase === 'stay' ? this.timer : 0;
  }

  /** 개발·확인용: 바로 찾아오게 한다 */
  CallNow(): void {
    if (this.phase === 'away') {
      this.timer = 0;
    }
  }

  /**
   * hold = 보부상 상점 창이 열려 있음 → 손님이 보고 있는 동안은 떠나지 않는다 (최대 hold_max_sec)
   * 반환: 이번 프레임에 일어난 변화 ('arrived' = 자리 잡음, 'leaving' = 떠나기 시작) — main 이 알림을 띄운다
   */
  Update(dt: number, hold: boolean): 'arrived' | 'leaving' | null {
    const cfg = GAME_CONFIG.peddler;
    let event: 'arrived' | 'leaving' | null = null;
    if (this.phase === 'away') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.StartVisit();
      }
      return null;
    }
    if (this.phase === 'stay') {
      if (hold && this.hold_extra < cfg.hold_max_sec) {
        this.hold_extra += dt;
      } else {
        this.timer -= dt;
      }
      if (this.timer <= 0) {
        this.phase = 'leave';
        // 지금 자리 → 머무는 자리 → 왔던 길을 거꾸로
        this.waypoints = [...this.route.path].reverse().map((t) => ({ x: t.col + 0.5, y: t.row + 0.5 }));
        event = 'leaving';
      } else {
        this.wander_timer -= dt;
        if (this.wander_timer <= 0 && this.waypoints.length === 0) {
          this.wander_timer = cfg.wander_every_sec * (0.7 + Math.random() * 0.6);
          const next = this.route.wander[Math.floor(Math.random() * this.route.wander.length)];
          this.waypoints = [{ x: next.col + 0.5, y: next.row + 0.5 }];
        }
      }
    }
    // 경로를 따라 기어간다 (물에서는 헤엄이라 조금 빠르다)
    this.moving = false;
    if (this.waypoints.length > 0) {
      const target = this.waypoints[0];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      const speed = this.IsSwimming() ? cfg.swim_speed : cfg.crawl_speed;
      const step = speed * dt;
      if (dist <= step || dist < 0.001) {
        this.x = target.x;
        this.y = target.y;
        this.waypoints.shift();
      } else {
        this.moving = true;
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
        const screen_dx = dx - dy;
        if (Math.abs(screen_dx) > 0.01) {
          this.facing = screen_dx >= 0 ? 1 : -1;
        }
      }
    }
    // 높이: 물은 수면, 땅은 지면 (경계에서 부드럽게)
    const col = Math.floor(this.x);
    const row = Math.floor(this.y);
    const target_z = this.IsSwimming() ? -0.6 : GetStandZ(col, row);
    this.z += (target_z - this.z) * Math.min(1, dt * 6);

    if (this.waypoints.length === 0) {
      if (this.phase === 'arrive') {
        this.phase = 'stay';
        this.timer = cfg.stay_sec;
        this.hold_extra = 0;
        this.wander_timer = cfg.wander_every_sec;
        event = 'arrived';
      } else if (this.phase === 'leave') {
        this.phase = 'away';
        this.timer = cfg.interval_min_sec + Math.random() * (cfg.interval_max_sec - cfg.interval_min_sec);
      }
    }
    return event;
  }

  private StartVisit(): void {
    this.route = ROUTES[Math.floor(Math.random() * ROUTES.length)];
    const start = this.route.path[0];
    this.x = start.col + 0.5;
    this.y = start.row + 0.5;
    this.z = -0.6;
    this.waypoints = this.route.path.slice(1).map((t) => ({ x: t.col + 0.5, y: t.row + 0.5 }));
    this.phase = 'arrive';
  }
}
