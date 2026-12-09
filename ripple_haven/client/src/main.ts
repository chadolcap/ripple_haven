import './styles.css';
import { SoundEngine, type SfxName } from './audio/soundEngine';
import { BAG_BALANCE } from './config/balance';
import { ClampTimeScale, DEBUG_CONFIG, DEBUG_ENABLED, ReadDebugParams } from './config/debugConfig';
import { GAME_CONFIG } from './config/gameConfig';
import type { Rect } from './core/camera';
import { PointerInput } from './core/input';
import type { Vec2 } from './core/iso';
import type { SaveState, ShopType, TilePos } from './core/types';
import { FindSpotAtTile, GetStandZ, IsWalkable } from './core/world';
import { DECOR_MAP } from './data/decor';
import { FEED_MAP } from './data/feeds';
import { ITEM_MAP, RARITY_INFO } from './data/items';
import { SPOT_KIND_INFO, SPOT_MAP } from './data/spots';
import { GetStationCenter, SHOP_TYPES, STATION_MAP } from './data/stations';
import { DEFAULT_SHOP_EVENTS } from './data/shopEvents';
import { UPGRADE_DEFS } from './data/upgrades';
import { ALMANAC_REWARD_MAP } from './game/almanacSystem';
import { DescribeBonus, DescribeDecorBonus, GetFinalStats } from './game/bonusSystem';
import { Caretaker } from './game/caretaker';
import { Peddler } from './game/peddler';
import { FindDecorAt, GetDecorCenter, GetFootprintSize, IsDecorTile, type DecorEditState, type DecorHandle, type Rotation } from './game/decorSystem';
import { Game, HELPER_NAME, type GameEvent } from './game/game';
import { CountSleepingHelpers, GetHelperSpot, GetSpotHelper, HELPER_ORDER } from './game/helperSystem';
import { GetBagCount, GetShopItems } from './game/inventorySystem';
import { GrantItem, RollLoot } from './game/lootSystem';
import { PreviewUpgrade } from './game/upgradePreview';
import { ClaimOfflineReward, ComputeOfflineProgress, type OfflineResult } from './game/offline';
import {
  ClearSave,
  CreateDefaultSave,
  GetAutoBackupInfo,
  LoadSave,
  ReadAutoBackup,
  WriteAutoBackup,
  WriteSave,
  type LoadStatus,
} from './game/save';
import { EffectLayer } from './render/effects';
import { Renderer } from './render/renderer';
import { FormatDuration, FormatNumber } from './ui/format';
import { Hud } from './ui/hud';
import { LoadSettings, SaveSettings } from './ui/settings';
import { AssetUrl, HelperIconUrl, ItemIconUrl, LoadAssets, UiIconUrl, UpgradeIconUrl } from './render/assets';
import { EventScheduleService, FormatRemain, LocalDateKey, LocalDefaultSource } from './services/eventSchedule';

/**
 * 부트스트랩 & 메인 루프
 *   로드 → 오프라인 보상 → 입력/HUD 연결 → (갱신 → 이벤트 연출 → 렌더) 반복
 */
/**
 * 버전 확인 — 서버의 version.json(캐시 없이)과 지금 실행 중인 코드의 GAME_CONFIG.version 을 비교한다.
 * 다르면 브라우저가 예전 index.html·JS 를 캐시에서 띄운 것이므로,
 * 캐시 저장소(Cache Storage)·서비스 워커를 지우고 주소에 ?v=새버전 을 붙여 새로 불러온다.
 * 무한 새로고침을 막으려고 같은 버전으로는 한 번만 시도한다 (sessionStorage).
 * 반환값 true = 새로고침을 시작했으니 부팅을 멈출 것
 */
async function CheckNewVersion(): Promise<boolean> {
  const reload_key = 'rh_reload_for_version';
  let remote_ver = '';
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      return false; // version.json 이 없는 환경(파일로 직접 열기 등)은 그냥 진행
    }
    remote_ver = String(((await res.json()) as { version?: unknown }).version ?? '');
  } catch {
    return false; // 오프라인 등 — 지금 버전으로 진행
  }
  if (!remote_ver || remote_ver === GAME_CONFIG.version) {
    sessionStorage.removeItem(reload_key);
    return false;
  }
  if (sessionStorage.getItem(reload_key) === remote_ver) {
    console.warn(`[version] 새 버전 ${remote_ver} 을 받으려 했지만 여전히 ${GAME_CONFIG.version} 입니다 — 서버 캐시 설정을 확인하세요`);
    return false;
  }
  sessionStorage.setItem(reload_key, remote_ver);
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (err) {
    console.warn('[version] 캐시 삭제 실패', err);
  }
  const url = new URL(location.href);
  url.searchParams.set('v', remote_ver); // 주소가 달라져 브라우저가 index.html 을 새로 받는다
  location.replace(url.toString());
  return true;
}

/**
 * 브라우저 확대 막기 (모바일)
 * iOS Safari 는 viewport 의 user-scalable=no 를 무시하고, 상단 UI·팝업 위에서 두 손가락을 벌리면 페이지 전체가 확대된다.
 * 확대된 뒤 손가락이 캔버스에 닿으면 게임 줌이 동작을 가져가서 브라우저 축소로 되돌릴 수 없었다.
 * - gesture* : iOS 전용 핀치 이벤트 → 취소
 * - touchmove 2손가락 : 캔버스 밖(HUD·팝업)에서의 핀치 → 취소 (캔버스 핀치는 게임 줌이 처리)
 * - ctrl+휠 : PC 트랙패드 핀치 → 브라우저 확대만 취소 (게임 휠 줌은 그대로)
 * - 그래도 확대됐으면(visualViewport.scale > 1) viewport 설정을 다시 써서 1배로 되돌린다
 */
function PreventBrowserZoom(): void {
  const cancel = (e: Event): void => {
    e.preventDefault();
  };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, cancel, { passive: false });
  }
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && (e.target as Element | null)?.id !== 'game-canvas') {
      e.preventDefault();
    }
  }, { passive: false });
  document.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
    }
  }, { passive: false });

  const vv = window.visualViewport;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (vv && meta) {
    const base_content = meta.content;
    vv.addEventListener('resize', () => {
      if (vv.scale > 1.01) {
        // 같은 값을 다시 넣으면 무시되는 브라우저가 있어, 잠깐 다른 값을 거쳐 다시 적용한다
        meta.content = `${base_content}, minimum-scale=1`;
        requestAnimationFrame(() => {
          meta.content = base_content;
        });
      }
    });
  }
}

async function Boot(): Promise<void> {
  PreventBrowserZoom();
  if (await CheckNewVersion()) {
    return;
  }
  // PNG 에셋을 모두 불러온 뒤 시작
  const missing = await LoadAssets();
  if (missing.length > 0) {
    console.warn(`[assets] 누락된 이미지 ${missing.length}개 — tools/sprite-export.html 로 생성하세요`, missing);
  }
  document.getElementById('loading')?.remove();
  // 좌측 상단 제목 아래 버전 표기 (값은 GAME_CONFIG.version)
  const ver_el = document.getElementById('brand-ver');
  if (ver_el) {
    ver_el.textContent = `ver ${GAME_CONFIG.version}`;
  }
  // index.html 에 직접 적힌 아이콘도 ?v=버전 주소로 바꿔, 버전이 바뀌면 새 그림을 받게 한다
  document.querySelectorAll<HTMLImageElement>('img[src^="./assets/"]').forEach((img) => {
    img.src = AssetUrl(img.getAttribute('src')!.slice('./assets/'.length));
  });

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const boot_now = Date.now();

  // 로드 실패·손상·저장소 사용 불가여도 예외 없이 폴백 세이브로 시작한다
  const load = LoadSave(boot_now);
  const boot_offline = ComputeOfflineProgress(load.save, boot_now);
  const game = new Game(load.save);
  if (boot_offline.status === 'short') {
    // 오프라인 정산 기준(30초) 미만의 새로고침·재접속: 그 사이 진행을 그대로 보충
    game.Catchup(boot_offline.away_sec, boot_now);
  }
  // 상점 고가 이벤트 일정 — 지금은 기본 일정(data/shopEvents.ts). 서버 연동 때 소스만 ApiScheduleSource 로 바꾼다
  const shop_events = new EventScheduleService();
  const default_events = new LocalDefaultSource(DEFAULT_SHOP_EVENTS);
  const event_load = await shop_events.Load(default_events);
  if (event_load.rejected > 0) {
    console.warn(`[events] 형식이 잘못된 일정 ${event_load.rejected}개를 건너뛰었습니다`);
  }

  const renderer = new Renderer(canvas);
  renderer.get_shop_status = (shop, now) => shop_events.GetStatus(shop, now);
  const effects = new EffectLayer();
  // 소리·연출 설정 (세이브와 별도 저장) + 사운드 엔진 — 첫 사용자 입력 이후에만 소리가 난다
  let client_settings = LoadSettings();
  const sound = new SoundEngine(client_settings);
  sound.InstallUnlock(window);
  effects.SetDensity(client_settings.fx_density);
  const caretaker = new Caretaker(GAME_CONFIG.caretaker.home_tile);
  // 거북이 보부상 — 가끔 바다에서 찾아와 장식 전용 꾸미기를 판다 (방문 상태는 세이브하지 않는 연출)
  const peddler = new Peddler();
  renderer.peddler = peddler;

  // ── 저장 (실패해도 게임은 계속, 경고는 1분에 한 번) ──
  let last_write_warn = 0;
  let last_backup_at = boot_now;
  const DoSave = (): boolean => {
    const now = Date.now();
    const status = WriteSave(game.save, now);
    if (status !== 'ok') {
      if (now - last_write_warn > 60_000) {
        last_write_warn = now;
        const text = status === 'quota'
          ? '저장 공간이 부족해 저장하지 못했어요. 설정 > 데이터 백업으로 파일을 보관해 주세요'
          : '저장하지 못했어요. 이 브라우저에서는 진행이 유지되지 않을 수 있어요';
        hud.ShowToast(text, 'warn', { icon: UiIconUrl('warning') });
      }
      return false;
    }
    // 주기적 자동 백업. 단, 하루 안에 만든 초기화·복원 직전 백업은 덮어쓰지 않는다 (되돌리기 기회 보존)
    if (now - last_backup_at >= GAME_CONFIG.save.backup_interval_ms) {
      last_backup_at = now;
      const info = GetAutoBackupInfo();
      const protected_slot = info && (info.reason === 'reset' || info.reason === 'restore') && now - info.saved_at < 24 * 3600 * 1000;
      if (!protected_slot) {
        WriteAutoBackup(game.save, now, 'periodic');
      }
    }
    return true;
  };

  /** 세이브 교체 (초기화·복원) 후 화면·연출 상태를 모두 맞춘다 */
  function ApplyNewSave(next: SaveState): void {
    const now = Date.now();
    game.ReplaceSave(next);
    // 복원한 백업의 last_saved_at 을 지금으로 바꿔 저장 → 백업 이후 시간이 오프라인 보상이 되지 않는다
    WriteSave(game.save, now);
    caretaker.ResetTo(GAME_CONFIG.caretaker.home_tile);
    effects.Clear();
    SelectSpot(null);
    SetDecorMode(false);
    hud.Refresh();
    if (game.save.pending_offline) {
      hud.ShowOfflineModal(game.save.pending_offline);
    }
  }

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
      // 안전장치: 초기화 직전 데이터를 자동 백업 슬롯에 보관 (설정에서 되돌리기 가능)
      WriteAutoBackup(game.save, now, 'reset');
      ClearSave();
      ApplyNewSave(CreateDefaultSave(now));
      hud.ShowToast('새로운 쉼터에서 다시 시작해요', 'good', { icon: UiIconUrl('sprout') });
    },
    OnClaimReward: (reward_id) => {
      game.ClaimAlmanacReward(reward_id, Date.now());
    },
    OnSettingsChange: (next) => {
      client_settings = next;
      SaveSettings(next);
      sound.SetSettings(next);
      effects.SetDensity(next.fx_density);
    },
    OnClaimOffline: () => {
      const claim = ClaimOfflineReward(game.save, Date.now());
      if (!claim) {
        return;
      }
      const parts = [`가방 +${FormatNumber(claim.stored)}개`];
      if (claim.legacy_gold > 0) {
        parts.push(`이전 식당 수익 +${FormatNumber(claim.legacy_gold)}`);
      }
      if (claim.overflow > 0) {
        parts.push(`넘친 ${FormatNumber(claim.overflow)}개 +${FormatNumber(claim.overflow_gold)}`);
      }
      hud.ShowToast(`오프라인 보상 · ${parts.join(' · ')}`, 'good', { icon: UiIconUrl(claim.gold > 0 ? 'coin' : 'bag') });
      sound.Play('reward');
      for (const id of claim.new_items) {
        hud.ShowToast(`새로 발견! ${ITEM_MAP[id].name}`, 'good', { icon: UiIconUrl('new') });
      }
      for (const id of claim.milestones) {
        HandleEvent({ type: 'milestone', milestone_id: id });
      }
      effects.AddBurst(caretaker.x, caretaker.y, caretaker.z, '#ffd54a', 24);
      hud.PulseGold();
      DoSave();
      hud.Refresh();
      // 오프라인 보상 모달 때문에 미뤄 둔 「오늘의 상점 이벤트」 알림
      window.setTimeout(PresentEventNotice, 450);
    },
    OnRestoreSave: (next) => {
      WriteAutoBackup(game.save, Date.now(), 'restore');
      ApplyNewSave(next);
      hud.ShowToast('백업으로 복원했어요', 'good', { icon: UiIconUrl('restore') });
    },
    OnRestoreAutoBackup: () => {
      const now = Date.now();
      const backup = ReadAutoBackup(now);
      if (!backup) {
        hud.ShowToast('자동 백업을 읽지 못했어요', 'warn', { icon: UiIconUrl('warning') });
        return;
      }
      // 지금 데이터와 자리를 바꿔 보관 → 잘못 되돌려도 한 번 더 되돌릴 수 있다
      WriteAutoBackup(game.save, now, 'restore');
      ApplyNewSave(backup);
      hud.ShowToast('자동 백업 시점으로 되돌렸어요', 'good', { icon: UiIconUrl('restore') });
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
    // 생선가게 · 잡화점 · 이벤트 타임 (12차)
    OnOpenStation: (id) => OpenStation(id),
    OnSellItems: (shop, list) => {
      const now = Date.now();
      game.SellToShop(shop, list, shop_events.GetMultiplier(shop, now), now);
    },
    GetShopStatus: (shop) => shop_events.GetStatus(shop, Date.now()),
    GetTodayEvents: () => shop_events.GetTodayEvents(Date.now()),
    OnEventNoticeSeen: () => {
      game.save.eventNotice.seen_date = LocalDateKey(shop_events.Now(Date.now()));
      DoSave();
    },
    OnPeddlerBuy: (decor_id) => {
      if (!peddler.IsOpen()) {
        hud.ClosePeddler();
        hud.ShowToast('거북이 보부상이 벌써 떠났어요', 'info', { icon: UiIconUrl('turtle') });
        return;
      }
      if (game.BuyDecor(decor_id)) {
        hud.PulseGold();
        hud.SayPeddler('done');
      } else {
        hud.SayPeddler('poor');
      }
    },
    GetPeddlerRemainSec: () => peddler.GetStayRemain(),
    // 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
    OnFeedHelper: (helper, from, id) => {
      if (game.FeedHelper(helper, from, id).ok) {
        DoSave();
      }
    },
    OnBuyFeed: (feed_id) => {
      if (!peddler.IsOpen()) {
        hud.ClosePeddler();
        hud.ShowToast('거북이 보부상이 벌써 떠났어요', 'info', { icon: UiIconUrl('turtle') });
        return;
      }
      if (game.BuyFeed(feed_id)) {
        hud.PulseGold();
        hud.SayPeddler('done');
        hud.ShowToast(`${FEED_MAP[feed_id]?.name ?? '사료'}를 먹이 보관함에 넣었어요`, 'good', { icon: UiIconUrl('turtle_feed') });
        DoSave();
      } else {
        hud.SayPeddler('poor');
      }
    },
    OnMoveFeed: (item_id, count, to) => {
      const moved = game.MoveFeed(item_id, count, to, Date.now());
      const name = ITEM_MAP[item_id]?.name ?? '';
      if (moved > 0) {
        hud.ShowToast(to === 'storage' ? `${name} ${moved}개를 먹이 보관함에 넣었어요` : `${name} ${moved}개를 가방으로 보냈어요`, 'good', { icon: to === 'storage' ? UiIconUrl('feed') : UiIconUrl('bag') });
        DoSave();
      } else {
        hud.ShowToast(to === 'storage' ? '먹이 보관함이 가득 찼어요' : '가방이 가득 찼어요', 'warn', { icon: UiIconUrl('warning') });
      }
    },
  });
  hud.SetClientSettings(client_settings);

  // ── 꾸미기 모드 ──

  // 꾸미기 창을 거치지 않고 맵에서 배치된 아이템을 눌러 들어온 편집 — 선택이 끝나면(완료·회수·선택 해제) 꾸미기 모드를 닫는다
  let decor_from_map = false;

  function SyncDecor(): void {
    if (decor_from_map && decor_edit.active && !decor_edit.placing && !decor_edit.selected_uid) {
      SetDecorMode(false);
      return;
    }
    hud.SetDecorState(decor_edit);
  }

  function SetDecorMode(on: boolean): void {
    decor_from_map = false;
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

  /**
   * 끌어서 이동 (터치·마우스 공통)
   * - 배치·이동 중: 고스트 footprint 위에서 누르고 끌면 고스트가 따라온다
   * - 배치된 데코 위에서 누르고 끌면 바로 이동 상태로 바뀐다
   * - 놓으면 그 자리에 확정. 놓을 수 없는 자리면 고스트가 남아 다시 옮기거나 취소할 수 있다
   * offset = 누른 지점 → footprint 중심 거리 (끌기 시작할 때 데코가 손가락 위치로 튀지 않도록)
   */
  let decor_drag: { offset: Vec2; pick_uid: string | null; moving: boolean; button?: boolean } | null = null; // button = 회전·완료 아이콘을 누른 채 (끌어도 아무것도 안 함)

  /** 연속 월드 좌표 w 가 고스트 footprint(약간의 여유 포함) 안인지 */
  function IsOnGhost(w: Vec2): boolean {
    const p = decor_edit.placing;
    const def = p ? DECOR_MAP[p.decor_id] : null;
    if (!p || !def) {
      return false;
    }
    const size = GetFootprintSize(def, p.rotation);
    const m = 0.35;
    return w.x >= p.col - m && w.x <= p.col + size.w + m && w.y >= p.row - m && w.y <= p.row + size.h + m;
  }

  function FootprintCenter(decor_id: string, col: number, row: number, rotation: Rotation): Vec2 {
    const size = GetFootprintSize(DECOR_MAP[decor_id], rotation);
    return { x: col + size.w / 2, y: row + size.h / 2 };
  }

  function HandleDecorDragStart(vx: number, vy: number): boolean {
    decor_drag = null;
    if (!decor_edit.active) {
      return false; // 일반 모드는 항상 카메라 팬
    }
    // 원 위의 조작 아이콘: 누르면 카메라가 움직이지 않게 잡는다 (떼면 탭으로 처리). 이동 아이콘은 끌어서 옮긴다
    const handle = renderer.PickDecorHandle(vx, vy);
    if (handle) {
      const target = decor_edit.placing ?? game.save.placed_decorations.find((d) => d.uid === decor_edit.selected_uid) ?? null;
      const hw = renderer.PickWorld(vx, vy);
      if (handle === 'move' && target && hw) {
        const c = FootprintCenter(target.decor_id, target.col, target.row, target.rotation);
        decor_drag = { offset: { x: c.x - hw.x, y: c.y - hw.y }, pick_uid: decor_edit.placing ? null : decor_edit.selected_uid, moving: false };
      } else {
        decor_drag = { offset: { x: 0, y: 0 }, pick_uid: null, moving: false, button: true };
      }
      return true;
    }
    const w = renderer.PickWorld(vx, vy);
    if (!w) {
      return false;
    }
    const p = decor_edit.placing;
    if (p) {
      if (!IsOnGhost(w)) {
        return false; // 고스트 밖을 끌면 카메라 팬
      }
      const c = FootprintCenter(p.decor_id, p.col, p.row, p.rotation);
      decor_drag = { offset: { x: c.x - w.x, y: c.y - w.y }, pick_uid: null, moving: false };
      return true;
    }
    const uid = renderer.PickDecor(game, vx, vy);
    const placed = uid ? game.save.placed_decorations.find((d) => d.uid === uid) : null;
    if (!placed) {
      return false;
    }
    const c = FootprintCenter(placed.decor_id, placed.col, placed.row, placed.rotation);
    decor_drag = { offset: { x: c.x - w.x, y: c.y - w.y }, pick_uid: placed.uid, moving: false };
    return true;
  }

  function HandleDecorDragMove(vx: number, vy: number): void {
    const d = decor_drag;
    if (!d || d.button) {
      return;
    }
    if (!d.moving) {
      d.moving = true;
      if (d.pick_uid) {
        // 배치된 데코를 끌기 시작 → 이동 상태로 전환 (원래 자리는 비워 보이고 고스트가 따라온다)
        const placed = game.save.placed_decorations.find((p) => p.uid === d.pick_uid);
        if (placed) {
          decor_edit.placing = { decor_id: placed.decor_id, uid: placed.uid, col: placed.col, row: placed.row, rotation: placed.rotation };
          decor_edit.selected_uid = null;
          SyncDecor();
        }
      }
      canvas.style.cursor = 'grabbing';
    }
    const w = renderer.PickWorld(vx, vy);
    if (w && decor_edit.placing) {
      MoveGhostTo({ x: w.x + d.offset.x, y: w.y + d.offset.y });
    }
  }

  function HandleDecorDragEnd(cancelled: boolean): void {
    const d = decor_drag;
    decor_drag = null;
    if (!d?.moving || !decor_edit.placing) {
      return;
    }
    // 놓아도 바로 확정하지 않는다 — 원 위의 완료 아이콘(또는 Enter)으로 확정
    if (cancelled) {
      CancelDecor();
    }
    SyncDecor();
  }

  /** 원 위의 조작 아이콘 탭 */
  function HandleDecorHandle(handle: DecorHandle): void {
    if (handle === 'rotate') {
      RotateDecor();
    } else if (handle === 'confirm') {
      if (decor_edit.placing) {
        ConfirmPlacing(); // 놓을 수 없으면 이유 안내 후 고스트 유지
        if (!decor_edit.placing) {
          decor_edit.selected_uid = null; // 확정하면 원을 닫는다
          SyncDecor();
        }
      } else {
        CancelDecor(); // 선택 해제
      }
    } else if (handle === 'retrieve') {
      // 회수: 바로 꾸미기 보관함으로 (보관함에서 새로 꺼내 배치 중이면 배치 취소 = 보관함에 그대로)
      const uid = decor_edit.placing ? decor_edit.placing.uid : decor_edit.selected_uid;
      decor_edit.placing = null;
      decor_edit.selected_uid = null;
      if (uid) {
        game.RetrieveDecor(uid);
      }
      SyncDecor();
    } else if (!decor_edit.placing) {
      // 이동: 선택한 데코를 들어 올린다 (이후 끌거나 놓을 칸을 탭)
      const placed = game.save.placed_decorations.find((p) => p.uid === decor_edit.selected_uid);
      if (placed) {
        decor_edit.placing = { decor_id: placed.decor_id, uid: placed.uid, col: placed.col, row: placed.row, rotation: placed.rotation };
        decor_edit.selected_uid = null;
        SyncDecor();
      }
    } else {
      hud.ShowToast('이동 아이콘을 끌거나, 놓을 칸을 탭하세요', 'info', { icon: UiIconUrl('move') });
    }
  }

  function HandleDecorTap(vx: number, vy: number): void {
    const handle = renderer.PickDecorHandle(vx, vy);
    if (handle) {
      HandleDecorHandle(handle);
      return;
    }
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
      // 탭한 칸으로 고스트를 옮긴다 (확정은 원 위의 완료 아이콘)
      MoveGhostTo(w);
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

  /**
   * HUD 에 가려지지 않는 보드 표시 영역
   * 메뉴가 세로로 서 있으면(모바일 가로 모드 — 화면 오른쪽) 오른쪽을 비우고, 아니면 아래쪽을 비운다
   */
  function GetViewRect(): Rect {
    const top = document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? 0;
    const nav = document.getElementById('hud-bottom')?.getBoundingClientRect();
    if (nav && nav.height > nav.width) {
      return { x: 0, y: top, w: Math.max(160, nav.left), h: Math.max(120, window.innerHeight - top) };
    }
    const bottom = nav?.top ?? window.innerHeight;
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

  /** 상점(생선가게·잡화점) 열기 — 운영자가 앞까지 걸어가고 모달이 열린다 */
  // 2026-12-07: 상점을 눌러도 운영자는 움직이지 않고 창만 연다 (예전: caretaker.MoveToTile(STATION_MAP[id].approach))
  function OpenStation(id: ShopType): void {
    if (decor_edit.active) {
      SetDecorMode(false);
    }
    SelectSpot(null);
    hud.ShowStation(id);
  }

  /** 거북이 보부상 상점 열기 — 머무는 동안만. 운영자가 옆 칸까지 걸어간다 */
  function OpenPeddler(): void {
    if (decor_edit.active) {
      SetDecorMode(false);
    }
    SelectSpot(null);
    if (!peddler.IsOpen()) {
      hud.ShowToast(peddler.phase === 'leave' ? '거북이 보부상이 바다로 돌아가는 중이에요' : '거북이 보부상이 자리를 잡는 중이에요. 잠시만요!', 'info', { icon: UiIconUrl('turtle') });
      return;
    }
    // 거북이 옆 칸 중 걸어갈 수 있고 운영자와 가장 가까운 칸
    const pc = Math.floor(peddler.x);
    const pr = Math.floor(peddler.y);
    let best: TilePos | null = null;
    let best_d = Infinity;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const tile = { col: pc + dc, row: pr + dr };
      if (!IsWalkable(tile.col, tile.row) || IsDecorTile(game.save, tile) || FindSpotAtTile(tile)) {
        continue;
      }
      const d = Math.hypot(tile.col + 0.5 - caretaker.x, tile.row + 0.5 - caretaker.y);
      if (d < best_d) {
        best_d = d;
        best = tile;
      }
    }
    if (best) {
      caretaker.MoveToTile(best);
    }
    hud.ShowPeddler();
  }

  /** 상점 위 연출 기준점 (지붕 위쪽) */
  function StationAnchor(id: ShopType): { x: number; y: number; z: number } {
    const def = STATION_MAP[id];
    const c = GetStationCenter(def);
    return { x: c.x, y: c.y, z: GetStandZ(def.origin.col, def.origin.row) + 2.6 };
  }

  function HandleTap(vx: number, vy: number): void {
    if (decor_edit.active) {
      HandleDecorTap(vx, vy);
      return;
    }
    const now = Date.now();
    const tile = renderer.PickTile(vx, vy);
    let spot_id = renderer.PickMarker(vx, vy) ?? renderer.PickChopTree(vx, vy);
    if (!spot_id && renderer.PickPeddler(vx, vy)) {
      OpenPeddler();
      return;
    }
    if (!spot_id) {
      const station = renderer.PickStation(vx, vy);
      if (station) {
        OpenStation(station);
        return;
      }
    }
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
    // 배치된 꾸미기를 누르면 꾸미기 모드로 들어가 그 아이템을 선택 → 꾸미기 바에 회전·이동·회수 버튼
    const decor_uid = renderer.PickDecor(game, vx, vy) ?? (tile ? FindDecorAt(game.save, tile)?.uid ?? null : null);
    if (decor_uid) {
      SetDecorMode(true);
      decor_from_map = true;
      decor_edit.selected_uid = decor_uid;
      SyncDecor();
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
      if (decor_drag?.moving) {
        return; // 끌기 중에는 고스트 위치를 끌기 처리만 정한다
      }
      if (decor_edit.active) {
        // 꾸미기 모드: 고스트는 커서를 따라오지 않는다 (원 위의 아이콘을 누르러 가면 원이 따라와 버리므로)
        // 옮기기는 끌기 · 이동 아이콘 끌기 · 놓을 칸 탭
        const handle = renderer.PickDecorHandle(vx, vy);
        renderer.hover_handle = handle;
        const picked = decor_edit.placing || handle ? null : renderer.PickDecor(game, vx, vy);
        const over_decor = picked || (renderer.hover_tile && FindDecorAt(game.save, renderer.hover_tile));
        renderer.hover_decor_uid = picked === decor_edit.selected_uid ? null : picked; // 이름 말풍선 (선택한 데코는 원과 겹치지 않게 생략)
        const w = decor_edit.placing ? renderer.PickWorld(vx, vy) : null;
        canvas.style.cursor = handle === 'move' ? 'grab' : handle ? 'pointer' : w && IsOnGhost(w) ? 'move' : decor_edit.placing ? 'crosshair' : over_decor ? 'move' : 'grab';
        return;
      }
      const over_marker = renderer.PickMarker(vx, vy) ?? renderer.PickChopTree(vx, vy);
      const over_peddler = !over_marker && renderer.PickPeddler(vx, vy);
      const over_station = over_marker || over_peddler ? null : renderer.PickStation(vx, vy);
      const over_spot = over_marker || (renderer.hover_tile && FindSpotAtTile(renderer.hover_tile));
      renderer.hover_station = over_station;
      renderer.hover_peddler = over_peddler;
      // 스팟 마커가 우선 — 마커·거점 위가 아닐 때만 꾸미기 이름 말풍선
      renderer.hover_decor_uid = over_marker || over_station || over_peddler ? null : renderer.PickDecor(game, vx, vy);
      canvas.style.cursor = over_spot || over_station || over_peddler || renderer.hover_decor_uid ? 'pointer' : 'grab';
    },
    OnHoverEnd: () => {
      renderer.hover_handle = null;
      renderer.hover_tile = null;
      renderer.hover_decor_uid = null;
      renderer.hover_station = null;
      renderer.hover_peddler = false;
    },
    OnPan: (dx, dy) => {
      renderer.camera.Pan(dx, dy);
      renderer.ClampCamera(GetViewRect());
    },
    OnZoom: (factor, vx, vy) => {
      renderer.camera.ZoomAt(factor, vx, vy, GAME_CONFIG.camera.min_zoom, GAME_CONFIG.camera.max_zoom);
      renderer.ClampCamera(GetViewRect());
    },
    OnDragStart: HandleDecorDragStart,
    OnDragMove: HandleDecorDragMove,
    OnDragEnd: (_vx, _vy, cancelled) => HandleDecorDragEnd(cancelled),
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
        const density = effects.GetDensity();
        const special = item.rarity !== 'common';
        // 자동 수령한 일반 아이템은 자주 나오므로 연출 밀도에 따라 줄인다 (줄임: 이름만, 최소: 없음)
        // 12차: 수령물은 가방으로 → 아이템 이름 + 「가방」. 가방이 가득 차 바로 팔았을 때만 골드
        const quiet = ev.auto && !special && !ev.is_new;
        if (!(quiet && density === 'minimal')) {
          effects.AddFloat(p.x, p.y, p.z, ev.stored > 0 ? `${item.name} +1` : item.name, special ? rarity.color : '#ffffff', ev.auto ? 14 : 16, 0, ItemIconUrl(item.id));
          if (ev.gold > 0 && !(quiet && density === 'reduced')) {
            effects.AddFloat(p.x, p.y, p.z, `+${FormatNumber(ev.gold)} (가방 가득)`, '#ffb36b', ev.auto ? 12 : 14, 0.18, UiIconUrl('coin'));
          }
        }
        if (ev.gold > 0) {
          sound.Play('coin', 0.85);
        } else {
          sound.Play('gather', ev.auto ? 1.18 : 1.3);
        }
        if (special) {
          // 희귀 이상: 등급 라벨 + 파티클 + 바닥 고리 + 전용 효과음 (전설은 화면 가장자리 번짐까지)
          const label = item.rarity === 'rare' ? 'RARE!' : item.rarity === 'epic' ? 'EPIC!' : 'LEGEND!';
          effects.AddLabel(p.x, p.y, p.z, label, rarity.color, item.rarity === 'legendary' ? 26 : 21, { delay: 0.05 });
          effects.AddBurst(p.x, p.y, p.z, rarity.color, item.rarity === 'rare' ? 14 : item.rarity === 'epic' ? 28 : 44);
          effects.AddRing(p.x, p.y, p.z, rarity.color, item.rarity === 'legendary' ? 72 : item.rarity === 'epic' ? 56 : 42);
          sound.Play(item.rarity as SfxName);
          if (item.rarity === 'legendary') {
            hud.Flash(rarity.color);
          }
        } else if (!ev.auto) {
          effects.AddBurst(p.x, p.y, p.z, '#ffe08a', 6);
        }
        if (ev.is_new) {
          effects.AddLabel(p.x, p.y, p.z, '신규 도감!', '#8fe6ff', 17, { delay: special ? 0.5 : 0.12, icon_url: UiIconUrl('new') });
          sound.Play('new_entry');
        }
        // 희귀 이상이거나 새로 발견하면 토스트 하나로 합쳐 알리고, 도감 바로가기를 붙인다
        if (special || ev.is_new) {
          const text = special && ev.is_new
            ? `${rarity.label}! ${item.name} — 새로 발견!`
            : special
              ? `${rarity.label}! ${item.name} 획득`
              : `새로 발견! ${item.name}`;
          hud.ShowToast(text, 'good', {
            color: special ? rarity.color : undefined,
            icon: ItemIconUrl(item.id),
            action: { label: '도감 보기', on: () => hud.ShowAlmanac(item.id) },
          });
        }
        if (ev.gold > 0) {
          hud.PulseGold();
        }
        break;
      }
      case 'start': {
        // 수동 시작만 연출 (자동 사이클은 조용히 이어진다)
        if (!ev.auto) {
          const p = SpotAnchor(ev.spot_id);
          const kind = SPOT_MAP[ev.spot_id].kind;
          const START_FX = {
            fishing: { text: '캐스팅!', burst: '#9fe3f5', sfx: 'cast' },
            gathering: { text: '채집 시작!', burst: '#bfe89a', sfx: 'gather' },
            chopping: { text: '나무 베기!', burst: '#e3b47a', sfx: 'chop' },
          } as const;
          const fx = START_FX[kind];
          effects.AddFloat(p.x, p.y, p.z, fx.text, '#ffffff', 14, 0, UiIconUrl(SPOT_KIND_INFO[kind].icon));
          effects.AddBurst(p.x, p.y, p.z, fx.burst, 8);
          sound.Play(fx.sfx);
        }
        break;
      }
      case 'boost': {
        const p = SpotAnchor(ev.spot_id);
        if (ev.instant) {
          effects.AddFloat(p.x, p.y, p.z, '즉시 완료!', '#ffe08a', 15, 0, UiIconUrl('boost'));
          effects.AddBurst(p.x, p.y, p.z, '#ffe08a', 12);
          sound.Play('instant');
        } else {
          effects.AddFloat(p.x, p.y, p.z, `-${ev.seconds.toFixed(1)}s`, '#ffffff', 13, 0, UiIconUrl('boost'));
          sound.Play('boost');
        }
        break;
      }
      case 'ready': {
        const p = SpotAnchor(ev.spot_id);
        effects.AddBurst(p.x, p.y, p.z, '#ffffff', 5);
        // 자동 도우미 스팟은 곧 알아서 수령하므로 소리 없이, 직접 하는 스팟만 「뽀글」
        if (!game.GetSpot(ev.spot_id)?.auto) {
          sound.Play('ready');
        }
        break;
      }
      case 'unlock': {
        const p = SpotAnchor(ev.spot_id);
        effects.AddBurst(p.x, p.y, p.z, '#ffd54a', 30);
        effects.AddRing(p.x, p.y, p.z, '#ffd54a', 60);
        effects.AddLabel(p.x, p.y, p.z, '개방!', '#ffe08a', 20);
        sound.Play('unlock');
        hud.ShowToast(`${SPOT_MAP[ev.spot_id].name} 개방!`, 'good', { icon: UiIconUrl('unlock') });
        break;
      }
      case 'upgrade': {
        const def = UPGRADE_DEFS.find((d) => d.id === ev.upgrade_id);
        // 레벨업으로 실제로 바뀐 숫자를 함께 보여 준다 (예: 연못 6.2초 → 5.9초)
        const preview = PreviewUpgrade(game.save, ev.upgrade_id, ev.level - 1);
        hud.ShowToast(`${def?.name ?? ''} Lv.${ev.level}${preview ? ` · ${preview.change}` : ''}`, 'good', { icon: UpgradeIconUrl(ev.upgrade_id) });
        hud.PulseGold();
        // 운영자 머리 위에 레벨업 라벨
        effects.AddLabel(caretaker.x, caretaker.y, caretaker.z, `LEVEL UP! Lv.${ev.level}`, '#ffe08a', 17, { icon_url: UpgradeIconUrl(ev.upgrade_id) });
        effects.AddBurst(caretaker.x, caretaker.y, caretaker.z, '#ffe08a', 14);
        sound.Play('levelup');
        break;
      }
      case 'helper': {
        const def = SPOT_MAP[ev.spot_id];
        const helper_id = GetSpotHelper(game.save, ev.spot_id);
        const helper = HELPER_NAME[helper_id];
        if (ev.on) {
          const p = SpotAnchor(ev.spot_id);
          effects.AddBurst(p.x, p.y, p.z, '#7cc24e', 16);
          hud.ShowToast(`${helper.name}가 ${def.name}에서 일을 돕기 시작했어요`, 'good', { icon: HelperIconUrl(helper_id) });
        } else {
          hud.ShowToast(`${helper.name} 도우미가 쉬러 갔어요`, 'info', { icon: HelperIconUrl(helper_id) });
        }
        break;
      }
      case 'helper_sleep': {
        // 일하는 시간을 다 써서 잠듦 — 알림에서 바로 먹이 주기 창으로
        const helper = HELPER_NAME[ev.helper];
        hud.ShowToast(`${helper.name}가 ${SPOT_MAP[ev.spot_id]?.name ?? ''}에서 잠들었어요`, 'info', {
          icon: HelperIconUrl(ev.helper),
          action: { label: '먹이 주기', on: () => hud.ShowFeedModal(ev.helper) },
        });
        hud.Refresh();
        break;
      }
      case 'helper_feed': {
        const helper = HELPER_NAME[ev.helper];
        const spot_id = GetHelperSpot(game.save, ev.helper);
        if (spot_id) {
          const p = SpotAnchor(spot_id);
          effects.AddBurst(p.x, p.y, p.z, '#ffd27a', 18);
        }
        hud.ShowToast(`${helper.name}가 깨어났어요 · ${FormatDuration(ev.work_sec)} 일해요`, 'good', { icon: HelperIconUrl(ev.helper) });
        sound.Play('levelup');
        hud.Refresh();
        break;
      }
      case 'milestone': {
        // 달성 알림만 — 보너스는 도감 「수집 보상」 탭에서 받아야 적용된다
        const m = ALMANAC_REWARD_MAP[ev.milestone_id];
        if (m) {
          const what = m.kind === 'set' ? '세트 완성' : '달성';
          hud.ShowToast(`도감 보상 「${m.name}」 ${what}!`, 'good', {
            color: '#ec9a17',
            icon: UiIconUrl('trophy'),
            action: { label: '받으러 가기', on: () => hud.ShowAlmanacRewards() },
          });
          effects.AddBurst(caretaker.x, caretaker.y, caretaker.z, '#ffd54a', 24);
          sound.Play('reward');
        }
        hud.Refresh();
        break;
      }
      case 'reward_claim': {
        for (const id of ev.reward_ids) {
          const m = ALMANAC_REWARD_MAP[id];
          if (m) {
            hud.ShowToast(`「${m.name}」 보상 적용 · ${DescribeBonus(m.bonus_type, m.bonus_value, m.bonus_target)}`, 'good', { color: '#ec9a17', icon: UiIconUrl(`bonus_${m.bonus_type}`) });
          }
        }
        effects.AddBurst(caretaker.x, caretaker.y, caretaker.z, '#ffd54a', 36);
        effects.AddRing(caretaker.x, caretaker.y, caretaker.z, '#ffd54a', 60);
        sound.Play('reward');
        DoSave();
        hud.Refresh();
        break;
      }
      case 'decor': {
        const def = DECOR_MAP[ev.decor_id];
        const placed = ev.uid ? game.save.placed_decorations.find((p) => p.uid === ev.uid) : null;
        if (placed && (ev.action === 'place' || ev.action === 'move' || ev.action === 'rotate')) {
          const c = GetDecorCenter(def, placed.col, placed.row, placed.rotation);
          effects.AddBurst(c.x, c.y, GetStandZ(placed.col, placed.row), '#ffe08a', ev.action === 'place' ? 22 : 8);
          sound.Play('decor', ev.action === 'place' ? 1 : 1.2);
        }
        if (ev.action === 'buy') {
          // 보부상 장식은 상점 창에서 사서 보관함으로 — 바로 배치하지 않는다
          hud.ShowToast(def.peddler ? `${def.name} 구매! 꾸미기 보관함에 넣었어요` : `${def.name} 구매! 놓을 자리를 골라 주세요`, 'good', { icon: UiIconUrl(def.peddler ? 'storage' : 'shop') });
        } else if (ev.action === 'place') {
          hud.ShowToast(`${def.name} 배치 · ${DescribeDecorBonus(def)}`, 'good', { icon: UiIconUrl(def.peddler ? 'decor' : `bonus_${def.bonus_type}`) });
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
        if (ev.tone === 'warn') {
          sound.Play('warn');
        }
        break;
      // ── 12차: 가방 · 생선가게 · 잡화점 ──
      case 'bag_full': {
        // 2026-12-07: 알림은 가방이 가득 찰 때 한 번만 — 그 뒤로는 가방 버튼의 「가득」 배지로만 알린다 (빈칸이 생기면 다시 알림)
        if (bag_full_notified) {
          hud.PulseGold(); // 알림 없이 골드만 반짝
          break;
        }
        bag_full_notified = true;
        // 넘친 품목이 많은 쪽 상점으로 안내 (가방 속 수량 기준)
        const fish_n = Object.entries(game.save.inventory).filter(([id]) => ITEM_MAP[id]?.category === 'fish').reduce((a, [, n]) => a + n, 0);
        const target: ShopType = fish_n * 2 >= GetBagCount(game.save) ? 'fish' : 'general';
        hud.ShowToast(`가방이 가득 차서 넘친 수확을 ${Math.round(BAG_BALANCE.overflow_sell_ratio * 100)}% 값에 팔았어요 (+${FormatNumber(ev.gold)})`, 'warn', {
          icon: UiIconUrl('bag'),
          action: { label: `${STATION_MAP[target].name} 가기`, on: () => OpenStation(target) },
        });
        sound.Play('warn');
        hud.PulseGold();
        break;
      }
      case 'shop_sell': {
        const def = STATION_MAP[ev.shop];
        const p = StationAnchor(ev.shop);
        const event = ev.multiplier > 1;
        effects.AddFloat(p.x, p.y, p.z, `+${FormatNumber(ev.gold)}`, event ? '#ffcf3f' : '#ffd54a', event ? 22 : 20, 0, UiIconUrl('coin'));
        effects.AddBurst(p.x, p.y, p.z - 1.2, event ? '#ffcf3f' : '#ffd54a', Math.min(36, (event ? 16 : 8) + ev.count));
        if (event) {
          effects.AddLabel(p.x, p.y, p.z + 0.4, `이벤트 ×${ev.multiplier}!`, '#ffe08a', 18, { icon_url: UiIconUrl('event_on') });
          effects.AddRing(p.x, p.y, p.z - 2.2, '#ffd54a', 60);
        }
        renderer.CheerStation(ev.shop, Date.now());
        sound.Play('coin');
        sound.Play('reward', event ? 1.25 : 1.1);
        const left = Object.keys(GetShopItems(game.save, ev.shop)).length;
        hud.SayStation(ev.shop, left === 0 ? 'empty' : 'done');
        hud.ShowToast(`${def.name} ${FormatNumber(ev.count)}개 판매 · +${FormatNumber(ev.gold)} 골드${event ? ` (이벤트 보너스 +${FormatNumber(ev.event_bonus)})` : ''}`, 'good', {
          icon: UiIconUrl(def.icon),
          color: event ? '#f5c542' : undefined,
        });
        hud.PulseGold();
        hud.Refresh();
        break;
      }
    }
  }

  /** 오프라인 정산 결과 안내 + 받지 않은 보상이 있으면 모달 (지급은 「받기」 때) */
  function PresentOffline(result: OfflineResult): void {
    if (result.status === 'clock_back') {
      hud.ShowToast('기기 시간이 바뀌어 이번 오프라인 보상은 건너뛰었어요', 'warn', { icon: UiIconUrl('warning') });
    } else if (result.status === 'no_helpers') {
      hud.ShowToast('동물 도우미를 배치하면 자리를 비운 동안에도 수집해요', 'info', { icon: UiIconUrl('tip') });
    }
    // 자리를 비운 동안 일하는 시간을 다 써서 잠든 도우미 안내
    const sleeping = CountSleepingHelpers(game.save);
    if (sleeping > 0 && result.status !== 'short') {
      hud.ShowToast(`잠든 도우미 ${sleeping}마리 · 먹이를 주면 다시 일해요`, 'info', { icon: UiIconUrl('sleep') });
    }
    const pending = game.save.pending_offline;
    if (pending && (result.added || !hud.IsOfflineModalOpen())) {
      hud.ShowOfflineModal(pending);
    }
  }

  /**
   * 오늘의 상점 이벤트 알림 (입장 시)
   * - 오늘 처음 접속: 모달 (오늘 일정 · 진행 여부 · 남은 시간) → 「확인」 하면 eventNotice.seen_date = 오늘
   * - 오늘 이미 확인함: 토스트 한 줄 (진행 중이면 남은 시간, 아니면 다음 이벤트)
   * - 다른 모달(오프라인 보상)이 열려 있으면 그 모달을 닫은 뒤 다시 부른다
   */
  function PresentEventNotice(): void {
    const now = Date.now();
    const today = shop_events.GetTodayEvents(now);
    if (today.length === 0 || hud.IsModalOpen()) {
      return;
    }
    if (game.save.eventNotice.seen_date !== LocalDateKey(shop_events.Now(now))) {
      hud.ShowEventNotice();
      sound.Play('ready');
      return;
    }
    const active = today.find((e) => e.phase === 'active');
    const next = today.find((e) => e.phase === 'upcoming');
    if (active) {
      hud.ShowToast(`${STATION_MAP[active.def.shopType].name} 고가 매입 중 · 단가 ×${active.def.priceMultiplier} · ${FormatRemain(active.remain_sec)} 남음`, 'good', {
        icon: UiIconUrl('event_on'),
        color: '#f5c542',
        action: { label: '가기', on: () => OpenStation(active.def.shopType) },
      });
    } else if (next) {
      hud.ShowToast(`오늘의 이벤트 · ${STATION_MAP[next.def.shopType].name} ${next.def.startTime}~${next.def.endTime} 단가 ×${next.def.priceMultiplier}`, 'info', {
        icon: UiIconUrl('event_time'),
      });
    }
  }

  /** 이벤트 시작·종료 감시 (1초마다) — 바뀌는 순간 토스트·효과음, 열린 상점 모달은 HUD 가 알아서 다시 그린다 */
  const event_was_on: Record<ShopType, boolean> = { fish: false, general: false };
  function WatchShopEvents(): void {
    const now = Date.now();
    for (const shop of SHOP_TYPES) {
      const st = shop_events.GetStatus(shop, now);
      const on = st.multiplier > 1;
      if (on === event_was_on[shop]) {
        continue;
      }
      event_was_on[shop] = on;
      const def = STATION_MAP[shop];
      if (on) {
        const p = StationAnchor(shop);
        effects.AddLabel(p.x, p.y, p.z + 0.4, `고가 매입 ×${st.multiplier}!`, '#ffe08a', 20, { icon_url: UiIconUrl('event_on') });
        effects.AddRing(p.x, p.y, p.z - 2.2, '#ffd54a', 64);
        sound.Play('unlock');
        hud.ShowToast(`${def.name} 고가 매입 시작! 단가 ×${st.multiplier}${st.active ? ` · ${st.active.def.endTime}까지` : ''}`, 'good', {
          icon: UiIconUrl('event_on'),
          color: '#f5c542',
          action: { label: '팔러 가기', on: () => OpenStation(shop) },
        });
      } else {
        hud.ShowToast(`${def.name} 이벤트가 끝났어요. 지금부터는 평소 단가예요`, 'info', { icon: UiIconUrl('event_time') });
      }
      hud.Refresh();
    }
  }

  /** 로드 상태 안내 (손상 복구·저장소 사용 불가) */
  function PresentLoadStatus(status: LoadStatus): void {
    if (status === 'recovered') {
      hud.ShowToast('세이브를 읽지 못해 자동 백업에서 복구했어요', 'warn', { icon: UiIconUrl('restore') });
    } else if (status === 'reset_corrupt') {
      hud.ShowToast('세이브가 손상되어 새로 시작해요. 원본은 설정 > 데이터 백업에 보관돼 있어요', 'warn', { icon: UiIconUrl('warning') });
    } else if (status === 'storage_unavailable') {
      hud.ShowToast('이 브라우저에서는 저장할 수 없어요 (사생활 보호 모드 등)', 'warn', { icon: UiIconUrl('warning') });
    }
  }

  // ── 저장 / 복귀 처리 ──
  window.setInterval(() => {
    if (!document.hidden) {
      DoSave();
    }
  }, GAME_CONFIG.save.autosave_interval_ms);

  // 버튼을 누르면 작은 「톡」 소리 (HUD 와 사운드를 직접 묶지 않고 문서 단위로 처리)
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement | null)?.closest('button')) {
      sound.Play('ui');
    }
  });

  document.addEventListener('visibilitychange', () => {
    sound.SetHidden(document.hidden);
    if (document.hidden) {
      DoSave();
    } else {
      // 백그라운드에서 돌아오면 그 사이를 오프라인 시간으로 정산 (짧으면 진행만 보충)
      const now = Date.now();
      const result = ComputeOfflineProgress(game.save, now);
      if (result.status === 'short') {
        game.Catchup(result.away_sec, now);
      }
      // 숨김 동안 멈춰 있던 rAF 의 첫 프레임 dt 가 위 보충과 겹치지 않도록 프레임 시계를 맞춘다
      last_frame = performance.now();
      PresentOffline(result);
      DoSave(); // 받지 않은 보상(pending_offline)도 함께 저장 → 받기 전에 닫아도 유지
      hud.Refresh();
    }
  });
  window.addEventListener('pagehide', () => {
    DoSave();
  });
  window.addEventListener('resize', HandleResize);
  // 모바일 회전: resize 가 화면 배치가 끝나기 전에 와서 캔버스가 예전(가로) 크기로 남아 맵이 눌려 그려지는 경우가 있다
  // → 캔버스의 실제 크기가 바뀐 뒤(ResizeObserver)와 회전 직후 조금 뒤에 다시 맞춘다
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => HandleResize()).observe(canvas);
  }
  window.addEventListener('orientationchange', () => {
    setTimeout(HandleResize, 300);
  });

  // ── 디버그 (개발 서버 전용 — config/debugConfig.ts) ──
  let time_scale = 1;
  if (DEBUG_ENABLED) {
    const params = ReadDebugParams(location.search);
    time_scale = params.time_scale;
    if (params.grant_gold > 0) {
      game.save.gold += params.grant_gold;
    }
    // 이벤트 타임 시뮬레이션: ?event=fish|general|all (×배율은 ?eventMul=2, 기본 1.5) · ?clock=14:05 (가상의 현재 시각)
    for (const shop of params.force_event) {
      shop_events.SetDebugForce(shop, params.event_multiplier);
    }
    if (params.event_clock) {
      shop_events.SetDebugClock(params.event_clock, Date.now());
    }
    if (params.time_scale !== 1 || params.grant_gold > 0 || params.force_event.length > 0 || params.event_clock) {
      // 새로고침할 때 반복 지급되지 않도록 주소창에서 지운다
      history.replaceState(null, '', location.pathname + location.hash);
      const extra = [
        params.grant_gold > 0 ? `골드 +${FormatNumber(params.grant_gold)}` : '',
        params.force_event.length ? `이벤트 강제 ${params.force_event.join('·')} ×${params.event_multiplier}` : '',
        params.event_clock ? `가상 시각 ${params.event_clock}` : '',
      ].filter(Boolean);
      hud.ShowToast(`[디버그] 배속 ×${time_scale}${extra.length ? ` · ${extra.join(' · ')}` : ''}`, 'info');
    }
    // 칸 좌표 표시 (수정 요청 위치를 좌표로 말하기 위해): ?coords=1|0, 키보드 C, rh_debug.coords() — 새로고침해도 유지
    const COORDS_KEY = 'rh_debug_coords';
    const SetCoords = (on: boolean): string => {
      renderer.show_tile_coords = on;
      try {
        localStorage.setItem(COORDS_KEY, on ? '1' : '0');
      } catch {
        // 저장소를 못 써도 이번 접속 동안은 표시된다
      }
      return `칸 좌표 표시 ${on ? '켬' : '끔'}`;
    };
    // 로컬 실행(개발 서버)에서는 기본으로 켠다 — 직접 끈 경우('0' 저장)에만 꺼진 상태로 시작
    const coords_param = new URLSearchParams(location.search).get('coords');
    SetCoords(coords_param !== null ? coords_param === '1' : localStorage.getItem(COORDS_KEY) !== '0');
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || decor_edit.active || target?.closest('input, textarea, select')) {
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        hud.ShowToast(`[디버그] ${SetCoords(!renderer.show_tile_coords)} (C 키)`, 'info');
      }
    });
    (window as unknown as Record<string, unknown>).rh_debug = {
      coords: (on?: boolean) => SetCoords(on ?? !renderer.show_tile_coords),
      speed: (v: number) => {
        time_scale = ClampTimeScale(Number(v) || 1);
        return `배속 ×${time_scale}`;
      },
      // 도우미 재우기 (먹이 주기 확인용): rh_debug.sleep() / rh_debug.sleep('rabbit')
      sleep: (helper?: string) => {
        for (const h of HELPER_ORDER) {
          if (!helper || helper === h) {
            const hs = game.save.helpers[h];
            hs.started = true;
            hs.work_left_sec = 0;
          }
        }
        hud.Refresh();
        return `잠든 도우미 ${CountSleepingHelpers(game.save)}마리`;
      },
      // 도우미 일하는 시간을 초 단위로 맞추기: rh_debug.work(5) → 5초 뒤 잠듦
      work: (sec: number) => {
        for (const h of HELPER_ORDER) {
          const hs = game.save.helpers[h];
          if (hs.started) {
            hs.work_left_sec = Math.max(0, Number(sec) || 0);
          }
        }
        hud.Refresh();
        return `일하는 시간 ${sec}초`;
      },
      // 거북이 보부상 바로 부르기: rh_debug.peddler()
      peddler: () => {
        peddler.CallNow();
        return `보부상 상태: ${peddler.phase}`;
      },
      gold: (v: number) => {
        game.save.gold += Math.max(0, Math.floor(Number(v) || 0));
        hud.Refresh();
        return `골드 ${FormatNumber(game.save.gold)}`;
      },
      skip: (sec: number) => {
        const s = Math.max(0, Math.min(DEBUG_CONFIG.max_skip_sec, Number(sec) || 0));
        game.Catchup(s, Date.now());
        game.DrainEvents(); // 몰아서 쌓인 연출 이벤트는 버린다
        hud.Refresh();
        return `${s}초 진행`;
      },
      sfx: (name: SfxName) => {
        sound.Play(name);
        return sound.GetState();
      },
      audio: () => sound.GetState(),
      // 가방에 아이템 n개 (열린 스팟의 드롭 풀에서 무작위) — 상점 확인용
      fill: (n: number) => {
        const now = Date.now();
        const spots = Object.values(SPOT_MAP).filter((d) => game.save.spots[d.id]?.unlocked);
        for (let i = 0; i < Math.max(0, Math.min(500, Math.floor(Number(n) || 0))); i++) {
          const def = spots[i % spots.length];
          GrantItem(game.save, RollLoot(def.loot_table), 1, now);
        }
        hud.Refresh();
        return `가방 ${GetBagCount(game.save)}/${game.save.bagCapacity}`;
      },
      // 이벤트 타임 강제: rh_debug.event('fish', 2) / rh_debug.event('all') / rh_debug.event(null) = 해제
      event: (shop: ShopType | 'all' | null, mul: number = 1.5) => {
        const list = shop === 'all' || shop === null ? SHOP_TYPES : [shop];
        for (const sh of list) {
          shop_events.SetDebugForce(sh, shop === null ? null : Number(mul) || 1.5);
        }
        WatchShopEvents();
        return shop_events.GetDebug();
      },
      // 가상의 현재 시각 (이벤트 계산에만 적용): rh_debug.clock('14:05') / rh_debug.clock(null) = 실제 시각
      clock: (time: string | null) => {
        const ok = shop_events.SetDebugClock(time, Date.now());
        WatchShopEvents();
        return ok ? shop_events.GetTodayEvents(Date.now()).map((e) => `${e.def.shopType} ${e.def.startTime}~${e.def.endTime} ${e.phase}`) : "형식: 'HH:MM'";
      },
      // 오늘의 이벤트 알림 다시 보기 (확인 기록 지우고 표시)
      notice: () => {
        game.save.eventNotice.seen_date = '';
        PresentEventNotice();
        return '알림 표시';
      },
      report: () => {
        const save = game.save;
        const fish = GetFinalStats(save, 'fishing');
        const gather = GetFinalStats(save, 'gathering');
        console.table({
          골드: FormatNumber(save.gold),
          누적수익: FormatNumber(save.total_earned),
          업그레이드: JSON.stringify(save.upgrades),
          도감: `${game.GetCollection().found}/${game.GetCollection().total}`,
          '낚시 시간·판매가·희귀': `×${fish.duration_mul.toFixed(2)} · ×${fish.value_mul.toFixed(2)} · +${Math.round(fish.luck * 100)}%`,
          '채집 시간·판매가·희귀': `×${gather.duration_mul.toFixed(2)} · ×${gather.value_mul.toFixed(2)} · +${Math.round(gather.luck * 100)}%`,
          배속: time_scale,
        });
      },
    };
    // 도우미 남은 시간 맞추기 (임시 테스트용): ?work=60 → 일을 시작한 동물 모두 60초. 반복되지 않게 주소창에서 지운다
    const work_param = new URLSearchParams(location.search).get('work');
    if (work_param !== null) {
      const sec = Math.max(0, Number(work_param) || 0);
      const rh_debug = (window as unknown as { rh_debug: { work: (sec: number) => string } }).rh_debug;
      rh_debug.work(sec);
      WriteSave(game.save, Date.now());
      history.replaceState(null, '', location.pathname + location.hash);
      hud.ShowToast(`[디버그] 도우미 남은 시간 ${sec}초`, 'info');
    }
    // 보유한 도우미 남은 시간 1분으로 줄이기 (임시 테스트용, 2026-12-04) — 이 브라우저에서 한 번만 실행된다
    // 일을 시작한 동물 중 1분보다 많이 남은 동물만 줄인다 (잠든 동물은 그대로 잠든 채)
    const SHORTEN_KEY = 'rh_debug_helper_1min_done';
    if (localStorage.getItem(SHORTEN_KEY) === null) {
      let shortened = 0;
      for (const h of HELPER_ORDER) {
        const hs = game.save.helpers[h];
        if (hs.started && hs.work_left_sec > 60) {
          hs.work_left_sec = 60;
          shortened += 1;
        }
      }
      WriteSave(game.save, Date.now());
      localStorage.setItem(SHORTEN_KEY, '1');
      hud.Refresh();
      hud.ShowToast(`[디버그] 보유 도우미 ${shortened}마리 남은 시간을 1분으로 줄였어요`, 'info');
    }
  }

  // ── 메인 루프 ──
  let last_frame = performance.now();
  let last_event_check = 0;
  let bag_full_notified = false; // 「가방이 가득 차서…」 알림을 이번에 가득 찬 동안 이미 띄웠는지
  function Frame(ts: number): void {
    const raw_dt = Math.max(0, (ts - last_frame) / 1000);
    const dt = Math.min(0.1, raw_dt); // 연출용 (캐릭터·이펙트)
    last_frame = ts;
    const now = Date.now();

    if (time_scale === 1) {
      game.Update(now, raw_dt); // 스팟 타이머는 실제 경과를 누적 (내부에서 max_step_sec 로 제한)
    } else {
      game.Catchup(Math.min(raw_dt, 1) * time_scale, now); // 디버그 배속: 작은 간격으로 나눠 진행
    }
    for (const ev of game.DrainEvents()) {
      HandleEvent(ev);
    }
    if (now - last_event_check >= 1000) {
      last_event_check = now;
      WatchShopEvents();
      if (bag_full_notified && game.GetBagFree() > 0) {
        bag_full_notified = false; // 팔거나 옮겨 빈칸이 생기면 다음에 가득 찰 때 다시 알린다
      }
    }
    caretaker.Update(dt);
    const peddler_ev = peddler.Update(dt, hud.IsPeddlerOpen());
    if (peddler_ev === 'arrived') {
      hud.ShowToast('거북이 보부상이 찾아왔어요! 거북이를 눌러 장식을 구경해 보세요', 'good', { icon: UiIconUrl('turtle') });
    } else if (peddler_ev === 'leaving') {
      hud.ClosePeddler();
      hud.ShowToast('거북이 보부상이 바다로 떠나요. 다음에 또 만나요!', 'info', { icon: UiIconUrl('turtle') });
    }
    effects.Update(dt);
    renderer.Render(game, caretaker, effects, now);
    hud.Update(now);
    requestAnimationFrame(Frame);
  }

  HandleResize();
  hud.Refresh();
  PresentLoadStatus(load.status);
  PresentOffline(boot_offline);
  // 입장 시 이벤트 상태를 먼저 맞춰 두고(시작 토스트가 중복되지 않게) 오늘의 이벤트를 알린다
  for (const shop of SHOP_TYPES) {
    event_was_on[shop] = shop_events.GetMultiplier(shop, Date.now()) > 1;
  }
  PresentEventNotice();
  DoSave();
  requestAnimationFrame(Frame);
}

Boot().catch((err: unknown) => {
  console.error('[boot] 시작 실패', err);
});
