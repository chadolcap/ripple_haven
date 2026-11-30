import { GAME_CONFIG } from '../config/gameConfig';
import type { SpotDef, TilePos } from '../core/types';
import { GetStandZ } from '../core/world';

/** 운영자(플레이어 아바타) — 탭한 스팟/타일로 걸어가 작업 모션을 취한다 */
export class Caretaker {
  x: number;
  y: number;
  z: number;
  private target_x: number;
  private target_y: number;
  walking = false;
  facing: 1 | -1 = 1;
  focus_spot: SpotDef | null = null;

  constructor(tile: TilePos) {
    this.x = this.target_x = tile.col + 0.5;
    this.y = this.target_y = tile.row + 0.5;
    this.z = GetStandZ(tile.col, tile.row);
  }

  ResetTo(tile: TilePos): void {
    this.x = this.target_x = tile.col + 0.5;
    this.y = this.target_y = tile.row + 0.5;
    this.z = GetStandZ(tile.col, tile.row);
    this.focus_spot = null;
    this.walking = false;
  }

  MoveToSpot(def: SpotDef): void {
    this.focus_spot = def;
    this.target_x = def.stand_tile.col + 0.5;
    this.target_y = def.stand_tile.row + 0.5;
  }

  MoveToTile(tile: TilePos): void {
    this.focus_spot = null;
    this.target_x = tile.col + 0.5;
    this.target_y = tile.row + 0.5;
  }

  /** 목적지에 도착해 해당 스팟을 바라보고 있는지 */
  IsWorkingAt(spot_id: string): boolean {
    return !this.walking && this.focus_spot?.id === spot_id;
  }

  Update(dt: number): void {
    const dx = this.target_x - this.x;
    const dy = this.target_y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = GAME_CONFIG.caretaker.move_speed * dt;
    if (dist > 0.01) {
      this.walking = true;
      const k = Math.min(1, step / dist);
      this.x += dx * k;
      this.y += dy * k;
      // 화면상 수평 이동 방향(wx - wy)으로 좌우를 결정
      const screen_dx = dx - dy;
      if (Math.abs(screen_dx) > 0.01) {
        this.facing = screen_dx >= 0 ? 1 : -1;
      }
    } else {
      this.walking = false;
      if (this.focus_spot) {
        const fx = this.focus_spot.tile.col + 0.5 - this.x;
        const fy = this.focus_spot.tile.row + 0.5 - this.y;
        const screen_dx = fx - fy;
        if (Math.abs(screen_dx) > 0.01) {
          this.facing = screen_dx >= 0 ? 1 : -1;
        }
      }
    }
    // 높이는 부드럽게 보간 (모래↔잔디↔부두 경계에서 튀지 않도록)
    const target_z = GetStandZ(Math.floor(this.x), Math.floor(this.y));
    this.z += (target_z - this.z) * Math.min(1, dt * 10);
  }
}
