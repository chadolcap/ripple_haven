import './styles.css';
import { GAME_CONFIG } from './config/gameConfig';
import type { Rect } from './core/camera';
import { PointerInput } from './core/input';
import type { Vec2 } from './core/iso';
import type { OfflineReport, TilePos } from './core/types';
import { FindSpotAtTile, GetStandZ, IsWalkable } from './core/world';
import { ALMANAC_MILESTONES } from './data/almanac';
import { DECOR_MAP } from './data/decor';
import { ITEM_MAP, RARITY_INFO } from './data/items';
import { SPOT_MAP } from './data/spots';
import { UPGRADE_DEFS } from './data/upgrades';
import { DescribeBonus } from './game/bonusSystem';
import { Caretaker } from './game/caretaker';
import { FindDecorAt, GetDecorCenter, GetFootprintSize, IsDecorTile, type DecorEditState, type Rotation } from './game/decorSystem';
import { Game, HELPER_NAME, type GameEvent } from './game/game';
import { ApplyOfflineProgress } from './game/offline';
import { ClearSave, LoadSave, WriteSave } from './game/save';
import { EffectLayer } from './render/effects';
import { Renderer } from './render/renderer';
import { FormatNumber } from './ui/format';
import { Hud } from './ui/hud';
import { HelperIconUrl, ItemIconUrl, LoadAssets, UiIconUrl, UpgradeIconUrl } from './render/assets';

/**
 * 부트스트랩 & 메인 루프
 *   로드 → 오프라인 보상 → 입력/HUD 연결 → (갱신 → 이벤트 연출 → 렌더) 반복
 */
async function Boot(): Promise<void> {
  // PNG 에셋을 모두 불러온 뒤 시작
  const missing = await LoadAssets();
  if (missing.length > 0) {
    console.warn(`[assets] 누락된 이미지 ${missing.length}개 — tools/sprite-export.html 로 생성하세요`, missing);
  }
  document.getElementById('loading')?.remove();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const boot_now = Date.now();

  const save = LoadSave(boot_now);
  const boot_report = ApplyOfflineProgress(save, boot_now);
  const game = new Game(save);
  const renderer = new Renderer(canvas);
  const effects = new EffectLayer();
  const caretaker = new Caretaker(GAME_CONFIG.caretaker.home_tile);

  const DoSave = (): boolean => WriteSave(game.save, Date.now());

  // 꾸미기 모드 편집 상태 — 렌더러(고스트 표시)와 HUD(꾸미기 바)가 같은 객체를 읽는다
  const decor_edit: DecorEditState = { active: false, placing: null, selected_uid: null };
  renderer.decor_edit = decor_edit;

  const hud = new Hud(game, {
    OnUnlockSpot: (id) => {
      game.UnlockSpot(id);
    },
    OnToggleAuto: (id) => game.ToggleAuto(id, Date.now()),
    OnBuyUpgrade: (id) => {
      game.BuyUpgrade(id);
    },
    OnCloseSpotCard: () => SelectSpot(null),
    OnFitView: () => renderer.FitToView(GetViewRect()),
    OnSaveNow: DoSave,
    OnReset: () => {
      const now = Date.now();
      ClearSave();
      game.Reset(now);
      WriteSave(game.save, now);
      caretaker.ResetTo(GAME_CONFIG.caretaker.home_tile);
      effects.Clear();
      SelectSpot(null);
      SetDecorMode(false);
      hud.Refresh();
      hud.ShowToast('새로운 쉼터에서 다시 시작해요', 'good', { icon: UiIconUrl('sprout') });
    },
    OnToggleDecorMode: () => SetDecorMode(!decor_edit.active),
    OnDecorPick: (decor_id, buy) => {
      if (buy && !game.BuyDecor(decor_id)) {
        return;
      }
      // 화면 가운데 타일에서 배치를 시작한다
      const view = GetViewRect();
      const w = renderer.PickWorld(view.x + view.w / 2, view.y + view.h / 2);
      decor_edit.selected_uid = null;
      decor_edit.placing = { decor_id, uid: null, col: 0, row: 0, rotation: 0 };
      MoveGhostTo(w ?? { x: GAME_CONFIG.caretaker.home_tile.col + 0.5, y: GAME_CONFIG.caretaker.home_tile.row + 0.5 });
      SyncDecor();
    },
    OnDecorSell: (decor_id) => {
      const refund = game.SellDecor(decor_id);
      if (refund > 0) {
        hud.PulseGold();
      }
      SyncDecor();
    },
    OnDecorRotate: RotateDecor,
    OnDecorConfirm: ConfirmPlacing,
    OnDecorCancel: CancelDecor,
    OnDecorMove: () => {
      const placed = game.save.placed_decorations.find((p) => p.uid === decor_edit.selected_uid);
      if (placed) {
        decor_edit.placing = { decor_id: placed.decor_id, uid: placed.uid, col: placed.col, row: placed.row, rotation: placed.rotation };
        decor_edit.selected_uid = null;
      }
      SyncDecor();
    },
    OnDecorRetrieve: () => {
      if (decor_edit.selected_uid) {
        game.RetrieveDecor(decor_edit.selected_uid);
        decor_edit.selected_uid = null;
      }
      SyncDecor();
    },
  });

  // ── 꾸미기 모드 ──

  function SyncDecor(): void {
    hud.SetDecorState(decor_edit);
  }

  function SetDecorMode(on: boolean): void {
    decor_edit.active = on;
    decor_edit.placing = null;
    decor_edit.selected_uid = null;
    if (on) {
      SelectSpot(null);
    }
    SyncDecor();
  }

  /** 커서(연속 월드 좌표)가 footprint 중심에 오도록 기준 타일을 정한다 */
  function GhostAnchor(w: Vec2): TilePos | null {
    const p = decor_edit.placing;
    const def = p ? DECOR_MAP[p.decor_id] : null;
    if (!p || !def) {
      return null;
    }
    const size = GetFootprintSize(def, p.rotation);
    return { col: Math.round(w.x - size.w / 2), row: Math.round(w.y - size.h / 2) };
  }

  function MoveGhostTo(w: Vec2): void {
    const anchor = GhostAnchor(w);
    if (anchor && decor_edit.placing) {
      decor_edit.placing.col = anchor.col;
      decor_edit.placing.row = anchor.row;
    }
  }

  function RotateDecor(): void {
    const p = decor_edit.placing;
    if (p) {
      p.rotation = ((p.rotation + 1) % 4) as Rotation;
    } else if (decor_edit.selected_uid) {
      const placed = game.save.placed_decorations.find((d) => d.uid === decor_edit.selected_uid);
      if (placed) {
        game.MoveDecor(placed.uid, placed.col, placed.row, ((placed.rotation + 1) % 4) as Rotation);
      }
    }
    SyncDecor();
  }

  function ConfirmPlacing(): void {
    const p = decor_edit.placing;
    if (!p) {
      return;
    }
    if (p.uid) {
      if (game.MoveDecor(p.uid, p.col, p.row, p.rotation)) {
        decor_edit.placing = null;
        decor_edit.selected_uid = p.uid;
      }
    } else if (game.PlaceDecor(p.decor_id, p.col, p.row, p.rotation, Date.now())) {
      decor_edit.placing = null;
    }
    SyncDecor();
  }

  /** 배치 취소 (이동 중이면 원래 자리 유지) 또는 선택 해제 */
  function CancelDecor(): void {
    if (decor_edit.placing) {
      const uid = decor_edit.placing.uid;
      decor_edit.placing = null;
      decor_edit.selected_uid = uid;
    } else {
      decor_edit.selected_uid = null;
    }
    SyncDecor();
  }

  function HandleDecorTap(vx: number, vy: number): void {
    const w = renderer.PickWorld(vx, vy);
    if (!decor_edit.placing) {
      const picked = renderer.PickDecor(game, vx, vy);
      if (picked || !w) {
        decor_edit.selected_uid = picked;
        SyncDecor();
        return;
      }
    }
    if (!w) {
      return;
    }
    if (decor_edit.placing) {
      // PC 는 호버로 고스트가 이미 따라와 있으므로 클릭 = 확정, 터치는 첫 탭 이동 → 같은 자리 재탭 확정
      const anchor = GhostAnchor(w);
      if (anchor && anchor.col === decor_edit.placing.col && anchor.row === decor_edit.placing.row) {
        ConfirmPlacing();
      } else {
        MoveGhostTo(w);
      }
      return;
    }
    const hit = FindDecorAt(game.save, { col: Math.floor(w.x), row: Math.floor(w.y) });
    decor_edit.selected_uid = renderer.PickDecor(game, vx, vy) ?? hit?.uid ?? null;
    SyncDecor();
  }

  window.addEventListener('keydown', (e) => {
    if (!decor_edit.active || e.repeat) {
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      RotateDecor();
    } else if (e.key === 'Escape') {
      CancelDecor();
    } else if (e.key === 'Enter') {
      ConfirmPlacing();
    }
  });

  /** HUD 에 가려지지 않는 보드 표시 영역 */
  function GetViewRect(): Rect {
    const top = document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? 0;
    const bottom = document.getElementById('hud-bottom')?.getBoundingClientRect().top ?? window.innerHeight;
    return { x: 0, y: top, w: window.innerWidth, h: Math.max(120, bottom - top) };
  }

  function HandleResize(): void {
    renderer.Resize();
    renderer.FitToView(GetViewRect());
  }

  function SelectSpot(id: string | null): void {
    renderer.selected_spot_id = id;
    hud.SelectSpot(id);
  }

  function HandleTap(vx: number, vy: number): void {
    if (decor_edit.active) {
      HandleDecorTap(vx, vy);
      return;
    }
    const now = Date.now();
    const tile = renderer.PickTile(vx, vy);
    let spot_id = renderer.PickMarker(vx, vy);
    if (!spot_id && tile) {
      spot_id = FindSpotAtTile(tile);
    }
    if (spot_id) {
      SelectSpot(spot_id);
      const def = SPOT_MAP[spot_id];
      if (game.GetSpot(spot_id).unlocked) {
        game.TapSpot(spot_id, now);
        caretaker.MoveToSpot(def);
      }
      hud.Refresh();
      return;
    }
    SelectSpot(null);
    if (tile && IsWalkable(tile.col, tile.row) && !IsDecorTile(game.save, tile)) {
      caretaker.MoveToTile(tile);
    }
  }

  new PointerInput(canvas, {
    OnTap: HandleTap,
    OnHover: (vx, vy) => {
      renderer.hover_tile = renderer.PickTile(vx, vy);
      if (decor_edit.active) {
        // 꾸미기 모드: 배치 중이면 고스트가 커서를 따라온다
        const w = decor_edit.placing ? renderer.PickWorld(vx, vy) : null;
        if (w) {
          MoveGhostTo(w);
        }
        const over_decor = renderer.PickDecor(game, vx, vy) || (renderer.hover_tile && FindDecorAt(game.save, renderer.hover_tile));
        canvas.style.cursor = decor_edit.placing ? 'crosshair' : over_decor ? 'pointer' : 'grab';
        return;
      }
      const over_spot = renderer.PickMarker(vx, vy) || (renderer.hover_tile && FindSpotAtTile(renderer.hover_tile));
      canvas.style.cursor = over_spot ? 'pointer' : 'grab';
    },
    OnHoverEnd: () => {
      renderer.hover_tile = null;
    },
    OnPan: (dx, dy) => {
      renderer.camera.Pan(dx, dy);
      renderer.ClampCamera(GetViewRect());
    },
    OnZoom: (factor, vx, vy) => {
      renderer.camera.ZoomAt(factor, vx, vy, GAME_CONFIG.camera.min_zoom, GAME_CONFIG.camera.max_zoom);
      renderer.ClampCamera(GetViewRect());
    },
  });

  /** 게임 이벤트 → 연출(플로팅 텍스트/파티클/토스트) */
  function HandleEvent(ev: GameEvent): void {
    const SpotAnchor = (spot_id: string) => {
      const def = SPOT_MAP[spot_id];
      return { x: def.tile.col + 0.5, y: def.tile.row + 0.5, z: GetStandZ(def.tile.col, def.tile.row) };
    };
    switch (ev.type) {
      case 'loot': {
        const item = ITEM_MAP[ev.item_id];
        const rarity = RARITY_INFO[item.rarity];
        const p = SpotAnchor(ev.spot_id);
        effects.AddFloat(p.x, p.y, p.z, `+${FormatNumber(ev.gold)}`, '#ffd54a', ev.auto ? 15 : 18, 0, UiIconUrl('coin'));
        effects.AddFloat(p.x, p.y, p.z, item.name, item.rarity === 'common' ? '#ffffff' : rarity.color, ev.auto ? 13 : 15, 0.18, ItemIconUrl(item.id));
        if (item.rarity !== 'common') {
          effects.AddBurst(p.x, p.y, p.z, rarity.color, item.rarity === 'rare' ? 14 : 28);
          hud.ShowToast(`${rarity.label}! ${item.name} 획득`, 'good', { color: rarity.color, icon: ItemIconUrl(item.id) });
        } else if (!ev.auto) {
          effects.AddBurst(p.x, p.y, p.z, '#ffe08a', 6);
        }
        if (ev.is_new) {
          hud.ShowToast(`새로 발견! ${item.name}`, 'good', { icon: UiIconUrl('new') });
        }
        hud.PulseGold();
        break;
      }
      case 'boost': {
        const p = SpotAnchor(ev.spot_id);
        effects.AddFloat(p.x, p.y, p.z, `-${ev.seconds.toFixed(1)}s`, '#ffffff', 13, 0, UiIconUrl('boost'));
        break;
      }
      case 'ready': {
        const p = SpotAnchor(ev.spot_id);
        effects.AddBurst(p.x, p.y, p.z, '#ffffff', 5);
        break;
      }
      case 'unlock': {
        const p = SpotAnchor(ev.spot_id);
        effects.AddBurst(p.x, p.y, p.z, '#ffd54a', 30);
        hud.ShowToast(`${SPOT_MAP[ev.spot_id].name} 개방!`, 'good', { icon: UiIconUrl('unlock') });
        break;
      }
      case 'upgrade': {
        const def = UPGRADE_DEFS.find((d) => d.id === ev.upgrade_id);
        hud.ShowToast(`${def?.name ?? ''} Lv.${ev.level}`, 'good', { icon: UpgradeIconUrl(ev.upgrade_id) });
        break;
      }
      case 'helper': {
        const def = SPOT_MAP[ev.spot_id];
        const helper = HELPER_NAME[def.helper];
        if (ev.on) {
          const p = SpotAnchor(ev.spot_id);
          effects.AddBurst(p.x, p.y, p.z, '#7cc24e', 16);
          hud.ShowToast(`${helper.name}가 ${def.name}에서 일을 돕기 시작했어요`, 'good', { icon: HelperIconUrl(def.helper) });
        } else {
          hud.ShowToast(`${helper.name} 도우미가 쉬러 갔어요`, 'info', { icon: HelperIconUrl(def.helper) });
        }
        break;
      }
      case 'milestone': {
        const m = ALMANAC_MILESTONES.find((x) => x.id === ev.milestone_id);
        if (m) {
          hud.ShowToast(`도감 보상 「${m.name}」 달성! ${DescribeBonus(m.bonus_type, m.bonus_value, m.bonus_target)}`, 'good', { color: '#ec9a17', icon: UiIconUrl('trophy') });
          effects.AddBurst(caretaker.x, caretaker.y, caretaker.z, '#ffd54a', 36);
        }
        hud.Refresh();
        break;
      }
      case 'decor': {
        const def = DECOR_MAP[ev.decor_id];
        const placed = ev.uid ? game.save.placed_decorations.find((p) => p.uid === ev.uid) : null;
        if (placed && (ev.action === 'place' || ev.action === 'move' || ev.action === 'rotate')) {
          const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
          effects.AddBurst(c.x, c.y, GetStandZ(placed.col, placed.row), '#ffe08a', ev.action === 'place' ? 22 : 8);
        }
        if (ev.action === 'buy') {
          hud.ShowToast(`${def.name} 구매! 놓을 자리를 골라 주세요`, 'good', { icon: UiIconUrl('shop') });
        } else if (ev.action === 'place') {
          hud.ShowToast(`${def.name} 배치 · ${DescribeBonus(def.bonus_type, def.bonus_value, def.bonus_target)}`, 'good', { icon: UiIconUrl(`bonus_${def.bonus_type}`) });
        } else if (ev.action === 'retrieve') {
          hud.ShowToast(`${def.name}을(를) 보관함으로 회수했어요`, 'info', { icon: UiIconUrl('retrieve') });
        } else if (ev.action === 'sell') {
          hud.ShowToast(`${def.name} 판매`, 'info', { icon: UiIconUrl('coin') });
        }
        hud.Refresh();
        break;
      }
      case 'toast':
        hud.ShowToast(ev.text, ev.tone);
        break;
    }
  }

  function PresentOfflineReport(report: OfflineReport | null): void {
    if (!report) {
      return;
    }
    if (report.spot_count > 0 && report.gold > 0) {
      hud.ShowOfflineModal(report);
      hud.PulseGold();
    } else if (report.spot_count === 0) {
      hud.ShowToast('동물 도우미를 배치하면 자리를 비운 동안에도 수집해요', 'info', { icon: UiIconUrl('tip') });
    }
  }

  // ── 저장 / 복귀 처리 ──
  window.setInterval(() => {
    if (!document.hidden) {
      DoSave();
    }
  }, GAME_CONFIG.save.autosave_interval_ms);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      DoSave();
    } else {
      // 백그라운드에서 돌아오면 그 사이를 오프라인 시간으로 정산
      const report = ApplyOfflineProgress(game.save, Date.now());
      PresentOfflineReport(report);
      DoSave();
      hud.Refresh();
    }
  });
  window.addEventListener('pagehide', () => {
    DoSave();
  });
  window.addEventListener('resize', HandleResize);

  // ── 메인 루프 ──
  let last_frame = performance.now();
  function Frame(ts: number): void {
    const dt = Math.min(0.1, (ts - last_frame) / 1000);
    last_frame = ts;
    const now = Date.now();

    game.Update(now);
    for (const ev of game.DrainEvents()) {
      HandleEvent(ev);
    }
    caretaker.Update(dt);
    effects.Update(dt);
    renderer.Render(game, caretaker, effects, now);
    hud.Update(now);
    requestAnimationFrame(Frame);
  }

  HandleResize();
  hud.Refresh();
  PresentOfflineReport(boot_report);
  DoSave();
  requestAnimationFrame(Frame);
}

Boot().catch((err: unknown) => {
  console.error('[boot] 시작 실패', err);
});
