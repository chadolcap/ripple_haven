import { Clamp, type Vec2 } from './iso';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 보드 좌표 ↔ 화면(CSS px) 좌표 변환을 담당하는 2D 카메라 */
export class Camera {
  offset_x = 0;
  offset_y = 0;
  zoom = 1;

  BoardToView(bx: number, by: number): Vec2 {
    return { x: bx * this.zoom + this.offset_x, y: by * this.zoom + this.offset_y };
  }

  ViewToBoard(vx: number, vy: number): Vec2 {
    return { x: (vx - this.offset_x) / this.zoom, y: (vy - this.offset_y) / this.zoom };
  }

  Pan(dx: number, dy: number): void {
    this.offset_x += dx;
    this.offset_y += dy;
  }

  /** 화면의 (vx, vy) 지점을 고정한 채로 확대/축소 */
  ZoomAt(factor: number, vx: number, vy: number, min_zoom: number, max_zoom: number): void {
    const anchor = this.ViewToBoard(vx, vy);
    this.zoom = Clamp(this.zoom * factor, min_zoom, max_zoom);
    this.offset_x = vx - anchor.x * this.zoom;
    this.offset_y = vy - anchor.y * this.zoom;
  }

  /** bounds(보드 좌표)가 view(화면 좌표) 영역 안에 꽉 차게 들어오도록 맞춤 */
  FitRect(bounds: Rect, view: Rect, padding: number, min_zoom: number, max_zoom: number): void {
    const avail_w = Math.max(50, view.w - padding * 2);
    const avail_h = Math.max(50, view.h - padding * 2);
    this.zoom = Clamp(Math.min(avail_w / bounds.w, avail_h / bounds.h), min_zoom, max_zoom);
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    this.offset_x = view.x + view.w / 2 - cx * this.zoom;
    this.offset_y = view.y + view.h / 2 - cy * this.zoom;
  }

  /** 화면 중앙이 보드 범위 밖으로 나가지 않도록 제한 (섬을 잃어버리지 않게) */
  ClampCenter(bounds: Rect, view: Rect): void {
    const center = this.ViewToBoard(view.x + view.w / 2, view.y + view.h / 2);
    const cx = Clamp(center.x, bounds.x, bounds.x + bounds.w);
    const cy = Clamp(center.y, bounds.y, bounds.y + bounds.h);
    this.offset_x += (center.x - cx) * this.zoom;
    this.offset_y += (center.y - cy) * this.zoom;
  }
}
