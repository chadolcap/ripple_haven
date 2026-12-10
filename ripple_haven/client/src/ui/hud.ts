import { GAME_CONFIG } from '../config/gameConfig';
import type { BonusTarget, BonusType, DecorDef, HelperSpecies, ItemCategory, ItemDef, OfflineReport, Rarity, SaveState, ShopType, SpotKind, UpgradeId } from '../core/types';
import { BAG_BALANCE } from '../config/balance';
import { NPC_LINES, STATION_DEFS, STATION_MAP } from '../data/stations';
import { GetBagCount, GetBagFree, GetBasePrice, GetItemShop, GetSellPrice, GetShopItems, GetShopValue } from '../game/inventorySystem';
import { FormatRemain, type ShopEventStatus, type TodayEvent } from '../services/eventSchedule';
import { BackupFileName, ExportBackupText, ParseBackupText, type BackupPreview } from '../game/backup';
import { GetOfflineCapHours } from '../game/offline';
import { GetAutoBackupInfo, ReadCorruptOriginal } from '../game/save';
import { ALMANAC_MILESTONES, ALMANAC_SETS } from '../data/almanac';
import { BONUS_INFO, DECOR_DEFS, DECOR_SELL_REFUND } from '../data/decor';
import { FEED_DEFS, IsEdibleItem } from '../data/feeds';
import { ITEM_DEFS, ITEM_MAP, RARITY_INFO } from '../data/items';
import { ITEM_CATEGORY_LABEL, SPOT_DEFS, SPOT_KIND_INFO, SPOT_MAP } from '../data/spots';
import { UPGRADE_DEFS } from '../data/upgrades';
import {
  CountClaimable,
  CountUnseen,
  FormatProgress,
  GetAlmanacEntry,
  GetAlmanacProgress,
  IsDiscovered,
  GetRewardProgress,
  GetRewardState,
  IsUnseen,
  MarkAllSeen,
  MarkSeen,
} from '../game/almanacSystem';
import { GetDropChances } from '../game/lootSystem';
import { DescribeBonus, DescribeDecorBonus, FormatBonusPct, GetBonusBreakdown, GetBonuses, GetFinalStats, GetSpotLuck, GetSpotValueMul, SumBonuses } from '../game/bonusSystem';
import { GetDecorLockSpot, GetFootprintSize, type DecorEditState } from '../game/decorSystem';
import {
  CountEdibleInBag,
  CountSleepingHelpers,
  GetFeedOptions,
  GetFeedStorageFree,
  GetFeedStorageItemCount,
  GetHelperSpot,
  GetHelperState,
  GetItemFeedSec,
  GetSpotHelper,
  HELPER_ORDER,
  IsHelperAsleep,
  type FeedFrom,
} from '../game/helperSystem';
import { HELPER_ENERGY_BALANCE } from '../config/balance';
import { HELPER_NAME, type Game } from '../game/game';
import { CharacterSpriteKey, DecorSpriteId, HelperIconUrl, ItemIconUrl, SpriteUrl, UiIconUrl, UpgradeIconUrl } from '../render/assets';
import { GetSpotDuration, GetSpotProgress, GetSpotRemainingSec } from '../game/spotSystem';
import { DescribeUpgradeEffect, GetAutoDelaySec, GetUpgradeCost, GetUpgradeLockSpot, GetValueMul, UpgradeLockText } from '../game/upgradeSystem';
import { PreviewUpgrade } from '../game/upgradePreview';
import { EscapeHtml, FormatDuration, FormatNumber } from './format';
import { FX_DENSITY_LABEL, VOLUME_STEPS, type ClientSettings, type FxDensity } from './settings';

/**
 * DOM 기반 HUD
 * - 상단: 골드 / 도감 수집률 / 화면 맞춤 / 설정
 * - 하단: 메뉴(업그레이드, 가방, 도감, 꾸미기)
 * - 스팟 카드, 서랍 패널, 모달(오프라인·설정·도감·생선가게·잡화점·오늘의 이벤트), 꾸미기 바, 토스트
 */
export interface HudCallbacks {
  OnUnlockSpot(id: string): void;
  OnToggleAuto(id: string): void;
  OnBuyUpgrade(id: UpgradeId): void;
  OnCloseSpotCard(): void;
  OnFitView(): void;
  OnSaveNow(): boolean;
  OnReset(): void;
  // 오프라인 보상 / 백업
  OnClaimOffline(): void;
  OnClaimReward(reward_id: string | null): void; // 도감 보상 수령 (null = 모두 받기)
  OnSettingsChange(next: ClientSettings): void; // 소리·연출 설정 변경 (저장·적용은 main)
  OnRestoreSave(save: SaveState): void; // 백업 파일·붙여넣기로 복원
  OnRestoreAutoBackup(): void; // 자동 백업 슬롯으로 되돌리기
  // 꾸미기
  OnToggleDecorMode(): void;
  OnDecorPick(decor_id: string, buy: boolean): void; // 보관함에서 꺼내 배치 시작 (buy = 구매 후 배치)
  OnDecorSell(decor_id: string): void;
  OnDecorRotate(): void;
  OnDecorConfirm(): void;
  OnDecorCancel(): void;
  OnDecorMove(): void;
  OnDecorRetrieve(): void;
  // 생선가게 · 잡화점 · 이벤트 타임 (12차)
  OnOpenStation(id: ShopType): void; // 가방 서랍 등에서 상점 열기 (운영자가 걸어가고 모달을 연다)
  OnSellItems(shop: ShopType, list: Record<string, number> | null): void; // null = 그 상점 취급 품목 전부
  GetShopStatus(shop: ShopType): ShopEventStatus; // 지금 이벤트 상태 (EventScheduleService — HUD 는 시계·일정을 모른다)
  GetTodayEvents(): TodayEvent[]; // 오늘 일정 (입장 알림용)
  OnEventNoticeSeen(): void; // 「오늘의 상점 이벤트」 확인 → 세이브에 오늘 날짜 기록
  // 거북이 보부상 (2026-12-03)
  OnPeddlerBuy(decor_id: string): void; // 장식 구매 → 보관함
  GetPeddlerRemainSec(): number; // 보부상이 떠나기까지 남은 초 (표시용)
  // 동물 도우미 일하는 시간 · 먹이 (2026-12-04)
  OnFeedHelper(helper: HelperSpecies, from: FeedFrom, id: string): void; // 잠든 동물에게 먹이 1개
  OnBuyFeed(feed_id: string): void; // 보부상 사료 구매 → 먹이 보관함
  OnMoveFeed(item_id: string, count: number, to: 'storage' | 'bag'): void; // 가방 ↔ 먹이 보관함
}

/** 거북이 보부상 대사 */
const PEDDLER_LINES = {
  greet: ['느릿느릿… 먼바다에서 예쁜 장식을 가져왔어요.', '천천히 구경하세요~ 서두를 거 없어요.', '등짐이 무거워서 조금 쉬어 갈게요.'],
  done: ['좋은 안목이에요~ 보관함에 넣어 뒀어요.', '섬이 한결 예뻐지겠네요.', '고마워요~ 등짐이 조금 가벼워졌어요.'],
  poor: ['골드가 조금 모자라네요~ 다음에 또 올게요.', '천천히 모아서 오세요. 기다릴게요~'],
};

function PickLine(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)] ?? '';
}

type AlmanacTab = 'all' | ItemCategory | 'rewards';

const ALMANAC_TAB_LABEL: Record<AlmanacTab, string> = {
  all: '전체',
  fish: '어종',
  gather: '채집물',
  wood: '목재',
  rewards: '수집 보상',
};

const CATEGORY_KIND: Record<ItemCategory, SpotKind> = {
  fish: 'fishing',
  gather: 'gathering',
  wood: 'chopping',
};

type PanelId = 'upgrade' | 'bag' | 'helper';

interface ModalButton {
  label: string;
  action: string;
  tone?: 'primary' | 'danger' | 'plain';
}

/** PNG 아이콘 <img> 태그 */
function Img(url: string, cls: string = 'ico-img'): string {
  return `<img class="${cls}" src="${url}" alt="" draggable="false">`;
}

export interface ToastOptions {
  color?: string; // 테두리 색 (등급 색 등)
  icon?: string; // 앞에 붙는 PNG 아이콘 URL
  action?: { label: string; on: () => void }; // 오른쪽 버튼 (예: 「도감 보기」) — 있으면 조금 더 오래 보인다
}

function Q<T extends HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) {
    throw new Error(`HUD 요소를 찾을 수 없습니다: ${sel}`);
  }
  return el;
}

/** 스팟 상태 표시 (IDLE / WORKING / COLLECTED=READY) */
const PHASE_LABEL = {
  IDLE: '대기',
  WORKING: '진행 중',
  COLLECTED: '수령 가능',
} as const;

export class Hud {
  private el_gold = Q<HTMLSpanElement>('#gold-value');
  private el_gold_chip = Q<HTMLDivElement>('#chip-gold');
  private el_card = Q<HTMLElement>('#spot-card');
  private el_drawer = Q<HTMLElement>('#drawer');
  private el_drawer_title = Q<HTMLSpanElement>('#drawer-title');
  private el_drawer_body = Q<HTMLDivElement>('#drawer-body');
  private el_nav = Q<HTMLElement>('#hud-bottom');
  private el_modal = Q<HTMLDivElement>('#modal-layer');
  private el_toasts = Q<HTMLDivElement>('#toast-layer');
  private el_decor = Q<HTMLElement>('#decor-bar');

  private selected_spot_id: string | null = null;
  private card_opened_at = 0; // 스팟 카드를 열거나 마지막으로 누른 시각 — GAME_CONFIG.spot.card_auto_close_ms 뒤 자동으로 닫는다
  private open_panel: PanelId | null = null;
  private card_key = '';
  private drawer_key = '';
  private decor_key = '';
  private decor_tab: 'func' | 'deco' = 'func'; // 꾸미기 창 분류 탭 — 기능형(보너스) / 장식형(보부상 장식 전용)
  private last_tick = 0;
  private modal_handler: ((action: string) => boolean | void) | null = null;
  private decor_state: DecorEditState | null = null;
  private almanac_tab: AlmanacTab = 'all';
  private almanac_rarity: Rarity | 'all' = 'all'; // 도감 등급 필터
  private almanac_scroll = 0; // 상세 → 도감 복귀 시 스크롤 위치
  private last_badge_key = ''; // 도감 배지 상태 (변경 시에만 DOM 갱신)
  private last_bag_badge = ''; // 가방 배지 상태
  private last_helper_badge = ''; // 도우미 배지 상태 (잠든 동물 수)
  private station_open: ShopType | null = null; // 열린 상점 모달
  private station_key = ''; // 상점 모달 내용 상태 (바뀌면 다시 그림)
  private station_line = ''; // 주인 대사
  private shop_selected = new Set<string>(); // 「선택 판매」 체크
  private event_notice_open = false; // 오늘의 상점 이벤트 모달이 열려 있는지
  private peddler_open = false; // 거북이 보부상 상점 모달이 열려 있는지
  private peddler_line = ''; // 보부상 대사
  private peddler_key = ''; // 보부상 모달 내용 키 (골드·보유 수가 바뀌면 다시 그림)

  constructor(private game: Game, private cb: HudCallbacks) {
    this.el_nav.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) {
        return;
      }
      if (btn.dataset.panel) {
        if (this.decor_state?.active) {
          this.cb.OnToggleDecorMode(); // 다른 메뉴를 열면 꾸미기 모드 종료
        }
        this.TogglePanel(btn.dataset.panel as PanelId);
      } else if (btn.dataset.open === 'almanac') {
        this.ShowAlmanac();
      } else if (btn.dataset.open === 'decor') {
        this.TogglePanel(null);
        this.cb.OnToggleDecorMode();
      }
    });

    this.el_decor.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) {
        return;
      }
      const d = btn.dataset;
      if (d.decorTab) {
        this.decor_tab = d.decorTab === 'deco' ? 'deco' : 'func';
        this.decor_key = '';
      } else if (d.decorBuy) {
        this.cb.OnDecorPick(d.decorBuy, true);
      } else if (d.decorPlace) {
        this.cb.OnDecorPick(d.decorPlace, false);
      } else if (d.decorSell) {
        const sell_def = DECOR_DEFS.find((def) => def.id === d.decorSell);
        if (sell_def?.peddler) {
          this.ShowDecorSellConfirm(sell_def); // 장식형은 보부상이 올 때만 다시 살 수 있어 한 번 더 묻는다
        } else {
          this.cb.OnDecorSell(d.decorSell);
        }
      } else {
        switch (d.decorAction) {
          case 'rotate':
            this.cb.OnDecorRotate();
            break;
          case 'confirm':
            this.cb.OnDecorConfirm();
            break;
          case 'cancel':
            this.cb.OnDecorCancel();
            break;
          case 'move':
            this.cb.OnDecorMove();
            break;
          case 'retrieve':
            this.cb.OnDecorRetrieve();
            break;
          case 'done':
            this.cb.OnToggleDecorMode();
            break;
        }
      }
      this.RefreshDecor();
    });
    Q<HTMLButtonElement>('#btn-settings').addEventListener('click', () => this.ShowSettingsModal());
    Q<HTMLButtonElement>('#btn-sound').addEventListener('click', () => {
      // 빠른 음소거: 효과음·배경음을 함께 끄고 켠다
      const s = this.client_settings;
      const on = !(s.sfx || s.music);
      this.ApplyClientSettings({ ...s, sfx: on, music: on });
    });
    Q<HTMLButtonElement>('#btn-fit').addEventListener('click', () => this.cb.OnFitView());

    this.el_card.addEventListener('click', (e) => {
      this.card_opened_at = Date.now(); // 카드를 만지는 동안은 자동으로 닫지 않도록 다시 센다
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
      if (!btn || btn.disabled || !this.selected_spot_id) {
        return;
      }
      const id = this.selected_spot_id;
      if (btn.dataset.action === 'unlock') {
        this.cb.OnUnlockSpot(id);
      } else if (btn.dataset.action === 'auto') {
        this.cb.OnToggleAuto(id);
      } else if (btn.dataset.action === 'feed') {
        this.ShowFeedModal(GetSpotHelper(this.game.save, id));
        return;
      } else if (btn.dataset.action === 'close') {
        this.cb.OnCloseSpotCard();
      }
      this.Refresh();
    });

    this.el_drawer.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) {
        return;
      }
      if (btn.dataset.action === 'close-drawer') {
        this.TogglePanel(null);
      } else if (btn.dataset.station) {
        this.cb.OnOpenStation(btn.dataset.station as ShopType);
      } else if (btn.dataset.upgrade) {
        this.cb.OnBuyUpgrade(btn.dataset.upgrade as UpgradeId);
        this.Refresh();
      } else if (btn.dataset.feedMove) {
        // 가방 ↔ 먹이 보관함 (전부 = 옮길 수 있는 만큼)
        const count = btn.dataset.count === 'all' ? Number.MAX_SAFE_INTEGER : 1;
        this.cb.OnMoveFeed(btn.dataset.feedMove, count, btn.dataset.to === 'bag' ? 'bag' : 'storage');
        this.Refresh();
      } else if (btn.dataset.assignSpot) {
        // 도우미 패널에서 쉬는 동물 다시 배치
        this.cb.OnToggleAuto(btn.dataset.assignSpot);
        this.Refresh();
      } else if (btn.dataset.feedHelper) {
        this.ShowFeedModal(btn.dataset.feedHelper as HelperSpecies);
      } else if (btn.dataset.openPanel) {
        this.TogglePanel(btn.dataset.openPanel as PanelId);
      }
    });

    this.el_modal.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-modal-action]');
      if (!btn) {
        return;
      }
      const action = btn.dataset.modalAction as string;
      const keep_open = this.modal_handler ? this.modal_handler(action) === false : false;
      if (!keep_open) {
        this.CloseModal();
      }
    });

    // 복원 모달: 파일을 고르면 내용을 입력란에 채운다
    this.el_modal.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.id !== 'restore-file' || !input.files || input.files.length === 0) {
        return;
      }
      const file = input.files[0];
      if (file.size > 2_000_000) {
        this.SetRestoreMessage('파일이 너무 커요. 올바른 백업 파일인지 확인해 주세요.', true);
        return;
      }
      file.text().then((text) => {
        const area = this.el_modal.querySelector<HTMLTextAreaElement>('#restore-text');
        if (area) {
          area.value = text;
        }
        this.SetRestoreMessage(`「${file.name}」을(를) 불러왔어요. 「확인 후 복원」을 눌러 주세요.`, false);
      }).catch(() => this.SetRestoreMessage('파일을 읽지 못했어요.', true));
    });
  }

  // ── 공개 API ──

  SelectSpot(id: string | null): void {
    this.selected_spot_id = id;
    this.card_opened_at = Date.now();
    this.card_key = '';
    if (id && this.open_panel && window.matchMedia('(max-width: 899px)').matches) {
      // 모바일에서는 스팟 카드와 서랍이 겹치지 않도록 서랍을 닫는다
      this.TogglePanel(null);
    }
    this.Update(Date.now(), true);
  }

  /** 상태 변화 직후 즉시 다시 그리기 */
  Refresh(): void {
    this.card_key = '';
    this.drawer_key = '';
    this.Update(Date.now(), true);
  }

  /** 매 프레임 호출 — 내부적으로 약 10Hz 로 갱신 */
  Update(now: number, force: boolean = false): void {
    if (!force && now - this.last_tick < 100) {
      return;
    }
    this.last_tick = now;
    const save = this.game.save;
    this.el_gold.textContent = FormatNumber(save.gold);
    if (this.selected_spot_id && now - this.card_opened_at >= GAME_CONFIG.spot.card_auto_close_ms) {
      this.cb.OnCloseSpotCard(); // 사용자가 닫지 않은 스팟 카드는 일정 시간 뒤 자동으로 닫는다 (main 에서 맵 선택도 함께 해제)
    }
    this.UpdateCard(now);
    this.UpdateDrawer();
    this.UpdateDecorBar();
    this.UpdateAlmanacBadge();
    this.UpdateBagBadge();
    this.UpdateHelperBadge();
    this.UpdateStationModal();
    this.UpdatePeddlerModal();
  }

  /** 꾸미기 모드 상태 전달 (main 에서 상태가 바뀔 때마다 호출) */
  SetDecorState(state: DecorEditState): void {
    this.decor_state = state;
    document.body.classList.toggle('decor-mode', state.active);
    this.el_nav.querySelector<HTMLButtonElement>('button[data-open="decor"]')?.classList.toggle('active', state.active);
    this.RefreshDecor();
  }

  RefreshDecor(): void {
    this.decor_key = '';
    this.UpdateDecorBar();
  }

  // ── 생선가게 · 잡화점 · 이벤트 타임 (12차) ──

  /** 상점 모달 열기 */
  ShowStation(id: ShopType): void {
    const def = STATION_MAP[id];
    const lines = NPC_LINES[id];
    const status = this.cb.GetShopStatus(id);
    const has_items = Object.keys(GetShopItems(this.game.save, id)).length > 0;
    this.station_line = PickLine(status.multiplier > 1 ? lines.event : has_items ? lines.greet : lines.empty);
    this.shop_selected.clear();
    this.ShowModal(UiIconUrl(def.icon), def.name, this.RenderStation(id), [{ label: '닫기', action: 'close', tone: 'primary' }], (action) => this.HandleStationAction(id, action), 'modal-wide station-modal');
    this.station_open = id;
    this.station_key = this.StationKey(id);
  }

  /** 판매 직후 주인 대사를 바꾼다 */
  SayStation(id: ShopType, kind: 'done' | 'empty' | 'greet' | 'event'): void {
    if (this.station_open === id) {
      this.station_line = PickLine(NPC_LINES[id][kind]);
      this.station_key = '';
    }
  }

  // ── 거북이 보부상 (2026-12-03) ──

  /** 보부상 상점 모달 열기 — 장식 전용 꾸미기를 판다 (산 장식은 꾸미기 보관함으로) */
  ShowPeddler(): void {
    this.peddler_line = PickLine(PEDDLER_LINES.greet);
    this.ShowModal(UiIconUrl('turtle'), '거북이 보부상', this.RenderPeddler(), [{ label: '닫기', action: 'close', tone: 'primary' }], (action) => {
      if (action.startsWith('buy:')) {
        this.cb.OnPeddlerBuy(action.slice(4));
        this.decor_tab = 'deco'; // 다음에 꾸미기 창을 열면 산 장식이 있는 「장식형」 탭부터 보여 준다
        return false;
      }
      if (action.startsWith('feed:')) {
        this.cb.OnBuyFeed(action.slice(5));
        return false;
      }
    }, 'modal-wide peddler-modal');
    this.peddler_open = true;
    this.peddler_key = '';
  }

  /** 구매 직후 대사·목록 갱신 */
  SayPeddler(kind: 'done' | 'poor'): void {
    if (!this.peddler_open) {
      return;
    }
    this.peddler_line = PickLine(PEDDLER_LINES[kind]);
    this.UpdatePeddlerModal(); // 대사가 키에 들어 있어 목록과 함께 다시 그린다
  }

  IsPeddlerOpen(): boolean {
    return this.peddler_open;
  }

  /** 보부상이 떠날 때 열려 있던 창을 닫는다 */
  ClosePeddler(): void {
    if (this.peddler_open) {
      this.CloseModal();
    }
  }

  /** 열린 보부상 모달 — 남은 시간 글자는 매 틱, 목록은 골드·보유 수가 바뀔 때만 다시 그린다 */
  private UpdatePeddlerModal(): void {
    if (!this.peddler_open) {
      return;
    }
    const save = this.game.save;
    const key = [
      ...DECOR_DEFS.filter((d) => d.peddler).map((d) => `${save.gold >= d.cost}:${save.decor_inventory[d.id] ?? 0}`),
      ...FEED_DEFS.map((f) => `${save.gold >= f.cost}:${save.feed_storage[f.id] ?? 0}`),
      save.placed_decorations.length,
      this.peddler_line,
    ].join('|');
    if (key !== this.peddler_key) {
      this.peddler_key = key;
      const body = this.el_modal.querySelector<HTMLDivElement>('.modal-body');
      const scroll = body?.scrollTop ?? 0;
      this.SetModalBody(this.RenderPeddler());
      if (body) {
        body.scrollTop = scroll;
      }
      return;
    }
    const el = this.el_modal.querySelector<HTMLElement>('[data-role="peddler-remain"]');
    if (el) {
      el.textContent = FormatRemain(Math.max(0, Math.ceil(this.cb.GetPeddlerRemainSec())));
    }
  }

  private RenderPeddler(): string {
    const save = this.game.save;
    const npc = `
      <div class="npc-talk">
        <span class="npc-face">${Img(SpriteUrl(CharacterSpriteKey('turtle', 'idle')), 'npc-portrait wide')}</span>
        <div class="npc-bubble"><b>거북이 보부상 느림보</b><span>${EscapeHtml(this.peddler_line)}</span></div>
      </div>`;
    const rows = DECOR_DEFS.filter((d) => d.peddler).map((def) => {
      const size = GetFootprintSize(def, 0);
      const owned = save.decor_inventory[def.id] ?? 0;
      const placed = save.placed_decorations.filter((p) => p.decor_id === def.id).length;
      const have = owned + placed > 0 ? ` · 보유 ${owned + placed}` : '';
      return `
        <li class="shop-row peddler-row">
          <span class="peddler-thumb"><img src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false"></span>
          <span class="shop-name"><b>${EscapeHtml(def.name)}</b><small>${size.w}×${size.h}칸${have}</small><small class="muted">${EscapeHtml(def.desc)}</small></span>
          <span class="shop-btns">
            <button class="btn btn-buy mini" data-modal-action="buy:${def.id}" ${save.gold >= def.cost ? '' : 'disabled'}>${Img(UiIconUrl('coin'))} ${FormatNumber(def.cost)}</button>
          </span>
        </li>`;
    }).join('');
    // 2026-12-04: 동물 도우미 먹이 — 산 사료는 먹이 보관함으로
    const feed_rows = FEED_DEFS.map((f) => {
      const have = save.feed_storage[f.id] ?? 0;
      return `
        <li class="shop-row peddler-row">
          <span class="peddler-thumb">${Img(UiIconUrl(f.icon))}</span>
          <span class="shop-name"><b>${EscapeHtml(f.name)}</b><small>먹이면 ${FormatDuration(f.work_sec)} 일해요${have > 0 ? ` · 보관함 ${have}` : ''}</small><small class="muted">${EscapeHtml(f.desc)}</small></span>
          <span class="shop-btns">
            <button class="btn btn-buy mini" data-modal-action="feed:${f.id}" ${save.gold >= f.cost ? '' : 'disabled'}>${Img(UiIconUrl('coin'))} ${FormatNumber(f.cost)}</button>
          </span>
        </li>`;
    }).join('');
    const remain = Math.max(0, Math.ceil(this.cb.GetPeddlerRemainSec()));
    return `${npc}
      <h4 class="peddler-sec">${Img(UiIconUrl('feed'))} 도우미 먹이</h4>
      <ul class="item-list shop-list">${feed_rows}</ul>
      <h4 class="peddler-sec">${Img(UiIconUrl('decor'))} 장식</h4>
      <ul class="item-list shop-list">${rows}</ul>
      <p class="muted small">사료는 「도우미」 메뉴의 먹이 보관함에 들어가요. 잠든 도우미에게 주면 가장 오래 일해요.<br>산 장식은 꾸미기 보관함에 들어가요. 꾸미기에서 꺼내 섬에 배치하세요. 보너스 없는 장식 전용 아이템이에요.<br>보부상은 가끔 바다에서 찾아와요 · <span data-role="peddler-remain">${FormatRemain(remain)}</span> 뒤 떠나요</p>`;
  }

  /** 열린 상점 모달 (없으면 null) — 이벤트 시작·종료 때 내용을 다시 그리기 위함 */
  GetOpenStation(): ShopType | null {
    return this.station_open;
  }

  private HandleStationAction(id: ShopType, action: string): boolean | void {
    if (action === 'close') {
      return;
    }
    const save = this.game.save;
    if (action === 'sell-all') {
      this.cb.OnSellItems(id, null);
      this.shop_selected.clear();
    } else if (action === 'sell-sel') {
      const list: Record<string, number> = {};
      for (const item_id of this.shop_selected) {
        if ((save.inventory[item_id] ?? 0) > 0) {
          list[item_id] = save.inventory[item_id];
        }
      }
      this.cb.OnSellItems(id, list);
      this.shop_selected.clear();
    } else if (action === 'sel-all') {
      Object.keys(GetShopItems(save, id)).forEach((item_id) => this.shop_selected.add(item_id));
    } else if (action === 'sel-none') {
      this.shop_selected.clear();
    } else if (action.startsWith('sel:')) {
      const item_id = action.slice(4);
      if (this.shop_selected.has(item_id)) {
        this.shop_selected.delete(item_id);
      } else {
        this.shop_selected.add(item_id);
      }
    } else if (action.startsWith('sell1:')) {
      this.cb.OnSellItems(id, { [action.slice(6)]: 1 });
    } else if (action.startsWith('sellall:')) {
      const item_id = action.slice(8);
      this.cb.OnSellItems(id, { [item_id]: save.inventory[item_id] ?? 0 });
    }
    this.RefreshStationBody(id);
    return false;
  }

  /** 상점 모달 본문을 다시 그린다 (스크롤 위치 유지) */
  private RefreshStationBody(id: ShopType): void {
    const body = this.el_modal.querySelector<HTMLDivElement>('.modal-body');
    const scroll = body?.scrollTop ?? 0;
    this.SetModalBody(this.RenderStation(id));
    if (body) {
      body.scrollTop = scroll;
    }
    this.station_key = this.StationKey(id);
  }

  /** 상점 모달 내용이 바뀌었는지 판단하는 키 (남은 시간 글자는 키 없이 매 틱 갱신) */
  private StationKey(id: ShopType): string {
    const save = this.game.save;
    const inv = Object.entries(save.inventory).map(([k, v]) => `${k}:${v}`).join(',');
    const st = this.cb.GetShopStatus(id);
    return `${id}|${inv}|${save.bagCapacity}|${[...this.shop_selected].join(',')}|${this.station_line}|${st.multiplier}|${st.active?.def.id ?? ''}|${st.next?.def.id ?? ''}`;
  }

  private UpdateStationModal(): void {
    if (this.event_notice_open) {
      this.UpdateEventNoticeTimes();
    }
    const id = this.station_open;
    if (!id) {
      return;
    }
    if (!this.el_modal.querySelector('.station-modal')) {
      this.station_open = null;
      return;
    }
    const key = this.StationKey(id);
    if (key !== this.station_key) {
      this.RefreshStationBody(id);
      return;
    }
    // 이벤트 남은 시간 · 시작까지 남은 시간 (글자만 바꾼다)
    const st = this.cb.GetShopStatus(id);
    const el = this.el_modal.querySelector<HTMLElement>('[data-role="event-remain"]');
    if (el) {
      el.textContent = st.active ? `${FormatRemain(st.active.remain_sec)} 남음` : st.next ? `${FormatRemain(st.next.remain_sec)} 뒤 시작` : '';
    }
  }

  private RenderStation(id: ShopType): string {
    const def = STATION_MAP[id];
    // 주인 얼굴 = 맵의 주인 캐릭터 그림(characters/{npc_species}_idle.png) 윗부분 (2026-12-09, 예전 이모지 아이콘 npc_icon 대신)
    const npc = `
      <div class="npc-talk">
        <span class="npc-face">${Img(SpriteUrl(CharacterSpriteKey(def.npc_species, 'idle')), 'npc-portrait')}</span>
        <div class="npc-bubble"><b>${EscapeHtml(def.npc_name)}</b><span>${EscapeHtml(this.station_line)}</span></div>
      </div>`;
    return npc + this.EventBanner(id) + this.RenderShop(id);
  }

  /** 이벤트 배너 — 진행 중(배율·남은 시간) / 다음 이벤트(시각·배율) / 오늘은 끝남 */
  private EventBanner(id: ShopType): string {
    const st = this.cb.GetShopStatus(id);
    if (st.multiplier > 1) {
      const title = st.active ? st.active.def.title : '고가 매입 (디버그)';
      const time = st.active ? `${st.active.def.startTime}~${st.active.def.endTime}` : '강제 진행';
      return `
        <div class="event-banner on">
          ${Img(UiIconUrl('event_on'))}
          <div><b>${EscapeHtml(title)} 진행 중 · 단가 ×${st.multiplier}</b><small>${time} · <span data-role="event-remain">${st.active ? `${FormatRemain(st.active.remain_sec)} 남음` : ''}</span></small></div>
        </div>`;
    }
    if (st.next) {
      return `
        <div class="event-banner">
          ${Img(UiIconUrl('event_time'))}
          <div><b>다음 이벤트 ${st.next.def.startTime}~${st.next.def.endTime} · 단가 ×${st.next.def.priceMultiplier}</b><small>${EscapeHtml(st.next.def.title)} · <span data-role="event-remain">${FormatRemain(st.next.remain_sec)} 뒤 시작</span></small></div>
        </div>`;
    }
    return `<div class="event-banner off">${Img(UiIconUrl('event_time'))}<div><b>오늘 이벤트는 끝났어요</b><small>평소 단가로 언제든 팔 수 있어요</small></div></div>`;
  }

  private BagMeter(): string {
    const save = this.game.save;
    const count = GetBagCount(save);
    const ratio = save.bagCapacity > 0 ? count / save.bagCapacity : 0;
    const tone = ratio >= 1 ? 'full' : ratio >= 0.8 ? 'warn' : '';
    return `
      <div class="bag-meter ${tone}">
        <span>${Img(UiIconUrl('bag'))} 가방 <b>${FormatNumber(count)}</b> / ${FormatNumber(save.bagCapacity)}</span>
        <div class="bar"><div class="bar-fill" style="width:${Math.round(Math.min(1, ratio) * 100)}%"></div></div>
      </div>`;
  }

  /** 상점 판매 목록 — 이 상점 취급 품목만. 이벤트 중이면 평소 단가에 줄을 긋고 이벤트 단가를 보여 준다 */
  private RenderShop(id: ShopType): string {
    const def = STATION_MAP[id];
    const save = this.game.save;
    const mul = this.cb.GetShopStatus(id).multiplier;
    const items = GetShopItems(save, id);
    const entries = Object.entries(items)
      .sort((a, b) => RARITY_INFO[ITEM_MAP[b[0]].rarity].order - RARITY_INFO[ITEM_MAP[a[0]].rarity].order || GetBasePrice(save, b[0]) - GetBasePrice(save, a[0]));
    let sel_count = 0;
    let sel_gold = 0;
    for (const item_id of this.shop_selected) {
      const n = items[item_id] ?? 0;
      sel_count += n;
      sel_gold += n * GetSellPrice(save, item_id, mul);
    }
    const total = GetShopValue(save, id, mul);
    const rows = entries.map(([item_id, n]) => {
      const item = ITEM_MAP[item_id];
      const rarity = RARITY_INFO[item.rarity];
      const price = GetSellPrice(save, item_id, mul);
      const base = GetBasePrice(save, item_id);
      const on = this.shop_selected.has(item_id);
      // 2026-12-09: 별도 「가격 / 개」 칸 대신 두 버튼에 받는 금액을 표시 (숫자만 있던 「전부」 버튼이 1개당 가격으로 읽히던 문제)
      //   이벤트 중이면 「1개」 버튼을 이벤트 색으로, 평소 가격은 title 로 보여 준다 (배율은 위 요약 줄의 ×N 태그)
      return `
        <li class="shop-row ${on ? 'selected' : ''}">
          <button class="sel-box" data-modal-action="sel:${item_id}" aria-pressed="${on}">${on ? '✓' : ''}</button>
          <span class="it-icon" style="border-color:${rarity.color}">${Img(ItemIconUrl(item_id))}</span>
          <span class="shop-name"><b>${EscapeHtml(item.name)}</b> ×${FormatNumber(n)}</span>
          <span class="shop-btns">
            <button class="btn btn-plain mini ${mul > 1 ? 'event' : ''}" data-modal-action="sell1:${item_id}" ${mul > 1 ? `title="평소 ${FormatNumber(base)}"` : ''}>1개 ${Img(UiIconUrl('coin'))}${FormatNumber(price)}</button>
            <button class="btn btn-primary mini" data-modal-action="sellall:${item_id}">전부 ${Img(UiIconUrl('coin'))}${FormatNumber(price * n)}</button>
          </span>
        </li>`;
    }).join('');
    const rec = save.shopState[id];
    return `
      ${this.BagMeter()}
      <div class="shop-summary">${def.category_label} ${FormatNumber(entries.reduce((a, [, n]) => a + n, 0))}개 · 예상 총액 ${Img(UiIconUrl('coin'))} <b>${FormatNumber(total)}</b>${mul > 1 ? ` <span class="event-tag">${Img(UiIconUrl('event_on'))}×${mul}</span>` : ''}</div>
      <div class="shop-actions">
        <button class="btn btn-claim" data-modal-action="sell-all" ${entries.length ? '' : 'disabled'}>${def.category_label} 모두 판매 · ${FormatNumber(total)}</button>
        <button class="btn btn-primary" data-modal-action="sell-sel" ${sel_count ? '' : 'disabled'}>선택 판매 ${sel_count ? `${FormatNumber(sel_count)}개 · ${FormatNumber(sel_gold)}` : ''}</button>
        <button class="btn btn-plain" data-modal-action="${this.shop_selected.size ? 'sel-none' : 'sel-all'}" ${entries.length ? '' : 'disabled'}>${this.shop_selected.size ? '선택 해제' : '전체 선택'}</button>
      </div>
      ${rows ? `<ul class="item-list shop-list">${rows}</ul>` : `<p class="muted">가방에 팔 물건이 없어요. <small>(${def.category_label})</small></p>`}
      <p class="muted small">단가 = 기본값 × 흥정 솜씨 · 꾸미기 · 도감 보너스${mul > 1 ? ` × 이벤트 ×${mul}` : ''}. 가방이 가득 찬 채로 수령하면 넘친 아이템은 평소 단가의 ${Math.round(BAG_BALANCE.overflow_sell_ratio * 100)}%로 바로 팔려요.</p>
      <div class="station-foot">
        <span>누적 판매 ${FormatNumber(rec.items_sold)}개 · ${Img(UiIconUrl('coin'))} ${FormatNumber(rec.total_sales)}${rec.event_sales > 0 ? ` (이벤트 보너스 ${FormatNumber(rec.event_sales)})` : ''}</span>
      </div>`;
  }

  /**
   * 오늘의 상점 이벤트 알림 (입장 시) — 오늘 일정과 진행 여부. 「확인」하면 오늘은 다시 모달로 띄우지 않는다
   * 오늘 일정이 하나도 없으면 띄우지 않고 false
   */
  ShowEventNotice(): boolean {
    const today = this.cb.GetTodayEvents();
    if (today.length === 0) {
      return false;
    }
    const rows = today.map((ev) => {
      const def = STATION_MAP[ev.def.shopType];
      const phase = ev.phase === 'active' ? '진행 중' : ev.phase === 'upcoming' ? '예정' : '종료';
      return `
        <li class="event-row ${ev.phase}">
          <span class="it-icon">${Img(UiIconUrl(def.icon))}</span>
          <span class="event-info"><b>${EscapeHtml(ev.def.title)}</b><small>${ev.def.startTime}~${ev.def.endTime} · 단가 ×${ev.def.priceMultiplier}</small></span>
          <span class="event-phase ${ev.phase}">${phase}<small data-event-id="${EscapeHtml(ev.def.id)}">${ev.phase === 'ended' ? '' : FormatRemain(ev.remain_sec)}</small></span>
        </li>`;
    }).join('');
    const active = today.filter((e) => e.phase === 'active');
    const lead = active.length
      ? `지금 <b>${active.map((e) => STATION_MAP[e.def.shopType].name).join(' · ')}</b>에서 고가 매입 중이에요!`
      : today.some((e) => e.phase === 'upcoming')
        ? '이벤트 시간에 팔면 평소보다 비싸게 팔 수 있어요.'
        : '오늘 이벤트는 모두 끝났어요. 내일 다시 열려요.';
    const body = `
      <p class="event-lead">${lead}</p>
      <ul class="item-list event-list">${rows}</ul>
      <p class="muted small">시간은 이 기기의 시계 기준이에요. 가방에 담아 두었다가 이벤트 시간에 팔아 보세요.</p>`;
    this.ShowModal(UiIconUrl('event_time'), '오늘의 상점 이벤트', body, [{ label: '확인', action: 'ack', tone: 'primary' }], () => {
      this.cb.OnEventNoticeSeen();
    });
    this.event_notice_open = true;
    return true;
  }

  /** 이벤트 알림 모달의 남은 시간 글자 갱신 */
  private UpdateEventNoticeTimes(): void {
    if (!this.el_modal.querySelector('[data-modal-action="ack"]')) {
      this.event_notice_open = false;
      return;
    }
    const today = this.cb.GetTodayEvents();
    this.el_modal.querySelectorAll<HTMLElement>('[data-event-id]').forEach((el) => {
      const ev = today.find((e) => e.def.id === el.dataset.eventId);
      el.textContent = ev && ev.phase !== 'ended' ? FormatRemain(ev.remain_sec) : '';
    });
  }

  /** 어떤 모달이든 열려 있는지 (입장 알림을 오프라인 보상 뒤로 미룰 때) */
  IsModalOpen(): boolean {
    return this.el_modal.childElementCount > 0;
  }

  // ── 동물 도우미 일하는 시간 · 먹이 (2026-12-04) ──

  /** 하단 「도우미」 버튼 배지: 잠든 동물 수 */
  private UpdateHelperBadge(): void {
    const sleeping = CountSleepingHelpers(this.game.save);
    const key = String(sleeping);
    if (key === this.last_helper_badge) {
      return;
    }
    this.last_helper_badge = key;
    const btn = this.el_nav.querySelector<HTMLButtonElement>('button[data-panel="helper"]');
    if (!btn) {
      return;
    }
    let badge = btn.querySelector<HTMLSpanElement>('.nav-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nav-badge helper-sleep';
      btn.appendChild(badge);
    }
    badge.hidden = sleeping <= 0;
    badge.textContent = `${sleeping}`;
  }

  /** 잠든 동물에게 먹이 주기 창 — 먹이 보관함 먼저, 그 아래 가방에서. 각각 일하는 시간 순서 */
  ShowFeedModal(helper: HelperSpecies): void {
    const save = this.game.save;
    const name = HELPER_NAME[helper].name;
    if (!IsHelperAsleep(save, helper)) {
      this.ShowToast(`${name}는 아직 일하는 중이에요. 잠들면 먹이를 줄 수 있어요`, 'info', { icon: HelperIconUrl(helper) });
      return;
    }
    const options = GetFeedOptions(save);
    const row = (o: (typeof options)[number]) => {
      const icon = o.rarity ? ItemIconUrl(o.id) : UiIconUrl(FEED_DEFS.find((f) => f.id === o.id)?.icon ?? 'feed');
      const color = o.rarity ? RARITY_INFO[o.rarity].color : '#e2a23b';
      const grade = o.rarity ? RARITY_INFO[o.rarity].label : '보부상';
      return `
        <li class="shop-row feed-row">
          <span class="feed-icon" style="border-color:${color}">${Img(icon)}</span>
          <span class="shop-name"><b>${EscapeHtml(o.name)}</b><small>${grade} · 보유 ${FormatNumber(o.count)}</small></span>
          <span class="shop-btns"><button class="btn btn-primary mini" data-modal-action="feed:${o.from}:${o.id}">${FormatDuration(o.work_sec)} 일하기</button></span>
        </li>`;
    };
    const storage = options.filter((o) => o.from === 'storage').map(row).join('');
    const bag = options.filter((o) => o.from === 'bag').map(row).join('');
    const body = options.length === 0
      ? `<p>먹이로 줄 수 있는 게 없어요.<br><small class="muted">물고기·들꽃·도토리·버섯 같은 아이템이나 보부상 특제 사료를 먹어요. 나무 부두와 꽃 덤불에서 바로 구할 수 있어요.</small></p>`
      : `
        <p class="muted small">${Img(HelperIconUrl(helper))} ${name}가 잠들었어요. 먹이 하나를 고르면 바로 깨어나 그만큼 일해요.</p>
        ${storage ? `<h4 class="peddler-sec">${Img(UiIconUrl('feed'))} 먹이 보관함</h4><ul class="item-list shop-list">${storage}</ul>` : ''}
        ${bag ? `<h4 class="peddler-sec">${Img(UiIconUrl('bag'))} 가방에서</h4><ul class="item-list shop-list">${bag}</ul>` : ''}`;
    this.ShowModal(UiIconUrl('feed'), `${name}에게 먹이 주기`, body, [{ label: '닫기', action: 'close', tone: 'plain' }], (action) => {
      if (action.startsWith('feed:')) {
        const [, from, id] = action.split(':');
        this.cb.OnFeedHelper(helper, from === 'bag' ? 'bag' : 'storage', id);
        this.Refresh();
      }
    }, 'modal-wide feed-modal');
  }

  /** 하단 「가방」 버튼 배지: 80% 이상이면 주황, 가득 차면 빨강 「가득」 */
  private UpdateBagBadge(): void {
    const save = this.game.save;
    const count = GetBagCount(save);
    const ratio = save.bagCapacity > 0 ? count / save.bagCapacity : 0;
    const key = ratio >= 1 ? 'full' : ratio >= 0.8 ? `warn${count}` : 'none';
    if (key === this.last_bag_badge) {
      return;
    }
    this.last_bag_badge = key;
    const btn = this.el_nav.querySelector<HTMLButtonElement>('button[data-panel="bag"]');
    if (!btn) {
      return;
    }
    let badge = btn.querySelector<HTMLSpanElement>('.nav-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nav-badge';
      btn.appendChild(badge);
    }
    badge.hidden = key === 'none';
    badge.textContent = ratio >= 1 ? '가득' : `${Math.round(ratio * 100)}%`;
    badge.classList.toggle('bag-full', ratio >= 1);
    badge.classList.toggle('bag-warn', ratio < 1);
  }

  /**
   * 도감 모달 열기. item_id 를 주면 바로 그 아이템 상세 모달로.
   * 상세 → 「도감으로」 돌아오면 탭·등급 필터·스크롤 위치가 그대로 유지된다.
   */
  ShowAlmanac(item_id: string | null = null): void {
    if (item_id && ITEM_MAP[item_id]) {
      this.ShowItemDetail(item_id);
      return;
    }
    const progress = GetAlmanacProgress(this.game.save);
    this.ShowModal(UiIconUrl('codex'), `도감 · ${FormatProgress(progress)}`, this.RenderAlmanac(), [{ label: '닫기', action: 'close', tone: 'primary' }], (action) => {
      const body = this.el_modal.querySelector<HTMLDivElement>('.modal-body');
      if (action.startsWith('tab:')) {
        this.almanac_tab = action.slice(4) as AlmanacTab;
        this.almanac_scroll = 0;
        this.SetModalBody(this.RenderAlmanac());
        return false;
      }
      if (action.startsWith('rarity:')) {
        this.almanac_rarity = action.slice(7) as Rarity | 'all';
        this.almanac_scroll = 0;
        this.SetModalBody(this.RenderAlmanac());
        return false;
      }
      if (action === 'claim-all' || action.startsWith('claim:')) {
        const body_scroll = body?.scrollTop ?? 0;
        this.cb.OnClaimReward(action === 'claim-all' ? null : action.slice(6));
        this.SetModalBody(this.RenderAlmanac());
        if (body) {
          body.scrollTop = body_scroll;
        }
        this.UpdateAlmanacBadge();
        return false;
      }
      if (action === 'seen-all') {
        MarkAllSeen(this.game.save);
        this.SetModalBody(this.RenderAlmanac());
        this.UpdateAlmanacBadge();
        return false;
      }
      if (action.startsWith('item:')) {
        this.almanac_scroll = body?.scrollTop ?? 0;
        this.ShowItemDetail(action.slice(5));
        return false;
      }
    }, 'modal-wide');
    const body = this.el_modal.querySelector<HTMLDivElement>('.modal-body');
    if (body && this.almanac_scroll > 0) {
      body.scrollTop = this.almanac_scroll;
    }
  }

  /** 도감의 「수집 보상」 탭을 바로 연다 (달성 알림의 「받으러 가기」) */
  ShowAlmanacRewards(): void {
    this.almanac_tab = 'rewards';
    this.almanac_scroll = 0;
    this.ShowAlmanac();
  }

  /** 현재 탭·등급 필터가 적용된 도감 목록 (상세에서 이전/다음 이동에도 사용) */
  private GetAlmanacList(): ItemDef[] {
    const tab = this.almanac_tab === 'rewards' ? 'all' : this.almanac_tab;
    return ITEM_DEFS.filter((i) => (tab === 'all' || i.category === tab) && (this.almanac_rarity === 'all' || i.rarity === this.almanac_rarity))
      .slice()
      .sort((a, b) => a.category.localeCompare(b.category) || RARITY_INFO[a.rarity].order - RARITY_INFO[b.rarity].order);
  }

  /** 아이템 상세 모달 — 열면 NEW 배지가 해제된다 */
  private ShowItemDetail(item_id: string): void {
    const item = ITEM_MAP[item_id];
    if (!item) {
      return;
    }
    const save = this.game.save;
    const was_new = IsUnseen(save, item_id);
    MarkSeen(save, item_id);
    this.UpdateAlmanacBadge();
    const list = this.GetAlmanacList();
    const idx = list.findIndex((i) => i.id === item_id);
    const prev = idx > 0 ? list[idx - 1] : null;
    const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    const found = IsDiscovered(save, item_id);
    const body = `
      ${this.RenderAlmanacDetail(item, was_new)}
      <div class="alm-nav">
        <button class="btn btn-plain" data-modal-action="${prev ? `item:${prev.id}` : 'noop'}" ${prev ? '' : 'disabled'}>◀ 이전</button>
        <span class="alm-nav-pos">${idx >= 0 ? `${idx + 1} / ${list.length}` : ''}</span>
        <button class="btn btn-plain" data-modal-action="${next ? `item:${next.id}` : 'noop'}" ${next ? '' : 'disabled'}>다음 ▶</button>
      </div>`;
    this.ShowModal(found ? ItemIconUrl(item_id) : UiIconUrl('unknown'), found ? item.name : '???', body, [
      { label: '← 도감으로', action: 'back', tone: 'plain' },
      { label: '닫기', action: 'close', tone: 'primary' },
    ], (action) => {
      if (action === 'back') {
        this.ShowAlmanac();
        return false;
      }
      if (action.startsWith('item:')) {
        this.ShowItemDetail(action.slice(5));
        return false;
      }
      if (action === 'noop') {
        return false;
      }
    }, 'modal-wide');
  }

  /** 하단 「도감」 버튼·상단 수집률 칩 배지 = 새로 발견(미확인) 수 + 수령 가능한 도감 보상 수 */
  private UpdateAlmanacBadge(): void {
    const unseen = CountUnseen(this.game.save);
    const claimable = CountClaimable(this.game.save);
    const badge_key = `${unseen}|${claimable}`;
    if (badge_key === this.last_badge_key) {
      return;
    }
    this.last_badge_key = badge_key;
    const total = unseen + claimable;
    const btn = this.el_nav.querySelector<HTMLButtonElement>('button[data-open="almanac"]');
    if (btn) {
      let badge = btn.querySelector<HTMLSpanElement>('.nav-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'nav-badge';
        btn.appendChild(badge);
      }
      badge.textContent = total > 9 ? '9+' : String(total);
      badge.hidden = total === 0;
      badge.classList.toggle('reward', claimable > 0);
      btn.title = claimable > 0 ? `받을 수 있는 수집 보상 ${claimable}개` : '';
    }
  }

  /** 화면 가장자리에 색이 번졌다 사라지는 연출 (전설 획득 등) */
  Flash(color: string): void {
    const el = document.createElement('div');
    el.className = 'screen-flash';
    el.style.setProperty('--flash', color);
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 1100);
  }

  // ── 소리 · 연출 설정 ──

  private client_settings: ClientSettings = { sfx: true, music: true, volume: 0.7, fx_density: 'full' };

  /** main 이 불러온 설정을 넘겨준다 (상단 소리 버튼 아이콘 갱신) */
  SetClientSettings(s: ClientSettings): void {
    this.client_settings = { ...s };
    const on = s.sfx || s.music;
    const btn = Q<HTMLButtonElement>('#btn-sound');
    btn.title = on ? '소리 끄기' : '소리 켜기';
    btn.classList.toggle('muted', !on);
    const img = btn.querySelector<HTMLImageElement>('img');
    if (img) {
      img.src = UiIconUrl(on ? 'sound_on' : 'sound_off');
    }
  }

  private ApplyClientSettings(next: ClientSettings): void {
    this.SetClientSettings(next);
    this.cb.OnSettingsChange(next);
  }

  private SoundSettingsHtml(): string {
    const s = this.client_settings;
    const Seg = (name: string, options: { value: string; label: string }[], current: string) =>
      `<div class="seg">${options
        .map((o) => `<button class="seg-btn ${o.value === current ? 'active' : ''}" data-modal-action="set:${name}:${o.value}">${o.label}</button>`)
        .join('')}</div>`;
    const OnOff = [{ value: 'on', label: '켜기' }, { value: 'off', label: '끄기' }];
    const vol_idx = VOLUME_STEPS.reduce((best, v, i) => (Math.abs(v.value - s.volume) < Math.abs(VOLUME_STEPS[best].value - s.volume) ? i : best), 0);
    return `
      <h3 class="settings-title">${Img(UiIconUrl('sound_on'))} 소리 · 연출</h3>
      <div class="settings-rows">
        <span>효과음</span>${Seg('sfx', OnOff, s.sfx ? 'on' : 'off')}
        <span>배경음</span>${Seg('music', OnOff, s.music ? 'on' : 'off')}
        <span>음량</span>${Seg('volume', VOLUME_STEPS.map((v, i) => ({ value: String(i), label: v.label })), String(vol_idx))}
        <span>연출</span>${Seg('fx', (Object.keys(FX_DENSITY_LABEL) as FxDensity[]).map((k) => ({ value: k, label: FX_DENSITY_LABEL[k] })), s.fx_density)}
      </div>
      <p class="muted">소리는 화면을 처음 누른 뒤부터 나와요 (브라우저 자동재생 정책). 연출 「줄임」은 자동 획득 연출을, 「최소」는 직접 조작과 희귀 이상만 보여 줘요.</p>`;
  }

  private HandleSettingAction(action: string): boolean {
    if (!action.startsWith('set:')) {
      return false;
    }
    const [, name, value] = action.split(':');
    const s = { ...this.client_settings };
    if (name === 'sfx') {
      s.sfx = value === 'on';
    } else if (name === 'music') {
      s.music = value === 'on';
    } else if (name === 'volume') {
      s.volume = VOLUME_STEPS[Number(value)]?.value ?? s.volume;
    } else if (name === 'fx' && value in FX_DENSITY_LABEL) {
      s.fx_density = value as FxDensity;
    }
    this.ApplyClientSettings(s);
    this.el_modal.querySelectorAll<HTMLButtonElement>(`[data-modal-action^="set:${name}:"]`).forEach((b) => {
      b.classList.toggle('active', b.dataset.modalAction === action);
    });
    return true;
  }

  PulseGold(): void {
    this.el_gold_chip.classList.remove('pulse');
    void this.el_gold_chip.offsetWidth; // 애니메이션 재시작
    this.el_gold_chip.classList.add('pulse');
  }

  ShowToast(text: string, tone: 'info' | 'warn' | 'good' = 'info', opt: ToastOptions = {}): void {
    const el = document.createElement('div');
    el.className = `toast toast-${tone}`;
    if (opt.color) {
      el.style.borderColor = opt.color;
    }
    el.innerHTML = `${opt.icon ? Img(opt.icon) : ''}<span>${EscapeHtml(text)}</span>`;
    if (opt.action) {
      const action = opt.action;
      const btn = document.createElement('button');
      btn.className = 'toast-action';
      btn.textContent = action.label;
      btn.addEventListener('click', () => {
        action.on();
        el.remove();
      });
      el.appendChild(btn);
      el.classList.add('has-action');
    }
    // 2026-12-07: 상단 정보(골드·도감 수·버튼, 모바일 세로 제목 칸)를 가리지 않게 그 아래에 띄우고, 한 번에 2개까지만 보인다
    let hud_bottom = 0;
    document.querySelectorAll<HTMLElement>('#hud-top > *').forEach((child) => {
      hud_bottom = Math.max(hud_bottom, child.getBoundingClientRect().bottom);
    });
    if (hud_bottom > 0) {
      this.el_toasts.style.top = `${Math.round(hud_bottom + 8)}px`;
    }
    this.el_toasts.appendChild(el);
    while (this.el_toasts.children.length > 2) {
      this.el_toasts.firstElementChild?.remove();
    }
    const life = opt.action ? 4200 : 2200;
    window.setTimeout(() => el.classList.add('out'), life);
    window.setTimeout(() => el.remove(), life + 400);
  }

  ShowOfflineModal(report: OfflineReport): void {
    const rows = Object.entries(report.items)
      .sort((a, b) => RARITY_INFO[ITEM_MAP[b[0]].rarity].order - RARITY_INFO[ITEM_MAP[a[0]].rarity].order)
      .map(([id, count]) => {
        const item = ITEM_MAP[id];
        const rarity = RARITY_INFO[item.rarity];
        return `<li><span class="it-icon">${Img(ItemIconUrl(id))}</span><span class="it-name">${EscapeHtml(item.name)}</span>
          <span class="rarity" style="background:${rarity.color}">${rarity.label}</span><b>×${FormatNumber(count)}</b></li>`;
      })
      .join('');
    const capped = report.elapsed_sec > report.capped_sec + 1;
    const now_cap = GetOfflineCapHours(this.game.save);
    const item_total = Object.values(report.items).reduce((a, b) => a + b, 0);
    const bag_free = GetBagFree(this.game.save);
    const overflow = Math.max(0, item_total - bag_free);
    const body = `
      <p class="offline-time">자리를 비운 시간 <b>${FormatDuration(report.elapsed_sec)}</b>
        ${capped ? `<br><small>최대 ${FormatDuration(report.capped_sec)}까지만 인정됐어요</small>` : ''}</p>
      <p class="offline-desc">${report.spot_count > 0 ? `동물 도우미 ${report.spot_count}마리가 열심히 일했어요!` : '쉼터가 조용히 영업했어요!'}
        <small>(오프라인 효율 ${Math.round((report.effective_sec / Math.max(1, report.capped_sec)) * 100)}%)</small></p>
      ${report.gold > 0 ? `<div class="offline-gold">${Img(UiIconUrl('coin'))} +${FormatNumber(report.gold)}</div>
      <p class="muted">이전 버전 스시 식당의 받지 않은 수익이에요</p>` : ''}
      ${rows ? `<h3 class="bag-title">${Img(UiIconUrl('bag'))} 가방에 담을 수확 ${FormatNumber(item_total)}개</h3><ul class="item-list">${rows}</ul>` : '<p class="muted">이번에는 수확이 없었어요.</p>'}
      ${overflow > 0 ? `<p class="bag-warn">가방 빈칸이 ${FormatNumber(bag_free)}칸이라 ${FormatNumber(overflow)}개는 평소 단가의 ${Math.round(BAG_BALANCE.overflow_sell_ratio * 100)}%로 바로 팔려요</p>` : ''}
      <p class="offline-cap">${Img(UiIconUrl('bonus_offline'))} 오프라인 보상은 최대 <b>${now_cap}시간</b>까지 인정돼요
        <br><small>「쉼터 정비」 업그레이드와 해먹 꾸미기로 늘릴 수 있어요</small></p>`;
    this.ShowModal(UiIconUrl('moon'), '다녀오셨군요!', body, [{ label: '받기', action: 'claim', tone: 'primary' }], (action) => {
      if (action === 'claim') {
        this.cb.OnClaimOffline();
      }
    });
  }

  /** 받지 않은 오프라인 보상 모달이 열려 있는지 (보상이 합산되면 다시 그리기 위함) */
  IsOfflineModalOpen(): boolean {
    return !!this.el_modal.querySelector('[data-modal-action="claim"]');
  }

  ShowSettingsModal(): void {
    const save = this.game.save;
    const auto = GetAutoBackupInfo();
    const corrupt = ReadCorruptOriginal();
    const reason_label: Record<string, string> = { reset: '초기화 직전', restore: '복원 직전', periodic: '자동 저장', recover: '복구 직전' };
    const body = `
      <dl class="stat-list">
        <dt>마지막 저장</dt><dd>${new Date(save.last_saved_at).toLocaleTimeString()}</dd>
        <dt>누적 획득 골드</dt><dd>${Img(UiIconUrl('coin'))} ${FormatNumber(save.total_earned)}</dd>
        <dt>플레이 시작</dt><dd>${new Date(save.created_at).toLocaleString()}</dd>
        <dt>오프라인 상한</dt><dd>${GetOfflineCapHours(save)}시간</dd>
      </dl>
      <p class="muted">게임은 5초마다, 그리고 창을 닫거나 전환할 때 자동 저장돼요.</p>
      ${this.SoundSettingsHtml()}
      <h3 class="settings-title">${Img(UiIconUrl('save'))} 데이터 백업</h3>
      <div class="settings-grid">
        <button class="btn btn-plain" data-modal-action="backup-copy">${Img(UiIconUrl('copy'))} 복사</button>
        <button class="btn btn-plain" data-modal-action="backup-download">${Img(UiIconUrl('download'))} 파일로 저장</button>
        <button class="btn btn-plain" data-modal-action="backup-restore">${Img(UiIconUrl('restore'))} 백업 불러오기</button>
      </div>
      ${auto ? `
      <div class="auto-backup">
        <span>자동 백업 · ${reason_label[auto.reason] ?? auto.reason} · ${new Date(auto.saved_at).toLocaleString()} · ${Img(UiIconUrl('coin'))} ${FormatNumber(auto.gold)}</span>
        <button class="btn btn-plain" data-modal-action="backup-auto">이 시점으로 되돌리기</button>
      </div>` : ''}
      ${corrupt ? `<p class="muted">읽지 못한 이전 세이브 원본이 보관되어 있어요. <button class="link-btn" data-modal-action="backup-corrupt">원본 내려받기</button></p>` : ''}`;
    this.ShowModal(UiIconUrl('settings'), '설정', body, [
      { label: '지금 저장', action: 'save', tone: 'plain' },
      { label: '데이터 초기화', action: 'reset', tone: 'danger' },
      { label: '닫기', action: 'close', tone: 'primary' },
    ], (action) => {
      if (this.HandleSettingAction(action)) {
        return false;
      }
      switch (action) {
        case 'save': {
          const ok = this.cb.OnSaveNow();
          this.ShowToast(ok ? '저장했어요' : '저장에 실패했어요', ok ? 'info' : 'warn', { icon: UiIconUrl(ok ? 'save' : 'warning') });
          break;
        }
        case 'reset':
          window.setTimeout(() => this.ShowResetConfirm(), 0);
          break;
        case 'backup-copy':
          this.CopyBackup();
          return false;
        case 'backup-download':
          this.DownloadText(ExportBackupText(this.game.save, Date.now()), BackupFileName(Date.now()));
          this.ShowToast('백업 파일을 저장했어요', 'good', { icon: UiIconUrl('download') });
          return false;
        case 'backup-restore':
          window.setTimeout(() => this.ShowRestoreModal(), 0);
          break;
        case 'backup-auto':
          window.setTimeout(() => this.ShowAutoBackupConfirm(), 0);
          break;
        case 'backup-corrupt':
          if (corrupt) {
            this.DownloadText(corrupt, `ripple_haven_corrupt_${Date.now()}.json`);
          }
          return false;
      }
    });
  }

  // ── 내부 ──

  // ── 백업 / 복원 ──

  private CopyBackup(): void {
    const text = ExportBackupText(this.game.save, Date.now());
    const Fallback = () => {
      // 클립보드 API 를 쓸 수 없는 환경(비보안 컨텍스트 등): 임시 입력란을 선택해 복사
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      area.remove();
      this.ShowToast(ok ? '백업을 복사했어요. 메모장 등에 붙여넣어 보관하세요' : '복사하지 못했어요. 「파일로 저장」을 이용해 주세요', ok ? 'good' : 'warn', { icon: UiIconUrl(ok ? 'copy' : 'warning') });
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => this.ShowToast('백업을 복사했어요. 메모장 등에 붙여넣어 보관하세요', 'good', { icon: UiIconUrl('copy') }))
        .catch(Fallback);
    } else {
      Fallback();
    }
  }

  private DownloadText(text: string, file_name: string): void {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private SetRestoreMessage(text: string, error: boolean): void {
    const el = this.el_modal.querySelector<HTMLParagraphElement>('#restore-msg');
    if (el) {
      el.textContent = text;
      el.classList.toggle('error', error);
    }
  }

  private ShowRestoreModal(): void {
    const body = `
      <p>백업 파일을 고르거나, 복사해 둔 백업 내용을 붙여넣어 주세요.</p>
      <input type="file" id="restore-file" accept=".json,application/json,text/plain">
      <textarea id="restore-text" class="restore-text" placeholder='{"app":"ripple_haven", ...}' spellcheck="false"></textarea>
      <p id="restore-msg" class="restore-msg"></p>`;
    this.ShowModal(UiIconUrl('restore'), '백업 불러오기', body, [
      { label: '취소', action: 'cancel', tone: 'plain' },
      { label: '확인 후 복원', action: 'check', tone: 'primary' },
    ], (action) => {
      if (action !== 'check') {
        return;
      }
      const text = this.el_modal.querySelector<HTMLTextAreaElement>('#restore-text')?.value ?? '';
      const result = ParseBackupText(text, Date.now());
      if (!result.ok) {
        this.SetRestoreMessage(result.error, true);
        return false;
      }
      window.setTimeout(() => this.ShowRestoreConfirm(result.save, result.preview), 0);
    });
  }

  private ShowRestoreConfirm(save: SaveState, preview: BackupPreview): void {
    const body = `
      <dl class="stat-list">
        <dt>골드</dt><dd>${Img(UiIconUrl('coin'))} ${FormatNumber(preview.gold)}</dd>
        <dt>도감</dt><dd>${preview.found} / ${preview.total}</dd>
        <dt>백업 속 마지막 저장</dt><dd>${preview.saved_at > 0 ? new Date(preview.saved_at).toLocaleString() : '-'}</dd>
        ${preview.exported_at ? `<dt>백업 만든 시각</dt><dd>${new Date(preview.exported_at).toLocaleString()}</dd>` : ''}
      </dl>
      <p>지금 데이터는 <b>자동 백업</b>에 보관한 뒤 이 백업으로 바꿔요.<br>
        <small>백업 이후 흐른 시간은 오프라인 보상으로 계산되지 않아요.</small></p>`;
    this.ShowModal(UiIconUrl('warning'), '이 백업으로 복원할까요?', body, [
      { label: '취소', action: 'cancel', tone: 'plain' },
      { label: '복원', action: 'confirm', tone: 'danger' },
    ], (action) => {
      if (action === 'confirm') {
        this.cb.OnRestoreSave(save);
      }
    });
  }

  private ShowAutoBackupConfirm(): void {
    const info = GetAutoBackupInfo();
    if (!info) {
      this.ShowToast('자동 백업이 없어요', 'warn', { icon: UiIconUrl('warning') });
      return;
    }
    this.ShowModal(UiIconUrl('restore'), '자동 백업으로 되돌리기', `<p>${new Date(info.saved_at).toLocaleString()} 시점(골드 ${FormatNumber(info.gold)})으로 되돌려요.<br>지금 데이터는 자동 백업과 자리를 바꿔 보관돼요.</p>`, [
      { label: '취소', action: 'cancel', tone: 'plain' },
      { label: '되돌리기', action: 'confirm', tone: 'danger' },
    ], (action) => {
      if (action === 'confirm') {
        this.cb.OnRestoreAutoBackup();
      }
    });
  }

  /** 장식형(보부상) 꾸미기 판매 확인 — 보관함의 1개를 판다 */
  private ShowDecorSellConfirm(def: DecorDef): void {
    const refund = Math.floor(def.cost * DECOR_SELL_REFUND);
    const body = `
      <p class="decor-sell-confirm">
        <img class="decor-sell-thumb" src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false"><br>
        <b>${EscapeHtml(def.name)}</b> 1개를 <b>${Img(UiIconUrl('coin'))} ${FormatNumber(refund)}</b>에 팔까요?<br>
        <small>장식형 아이템은 거북이 보부상이 찾아왔을 때만 다시 살 수 있어요.</small>
      </p>`;
    this.ShowModal(UiIconUrl('turtle'), '장식 판매', body, [
      { label: '취소', action: 'cancel', tone: 'plain' },
      { label: '판매', action: 'confirm', tone: 'danger' },
    ], (action) => {
      if (action === 'confirm') {
        this.cb.OnDecorSell(def.id);
        this.RefreshDecor();
      }
    });
  }

  private ShowResetConfirm(): void {
    this.ShowModal(UiIconUrl('warning'), '데이터 초기화', '<p>골드, 업그레이드, 도감 기록이 모두 사라져요.<br>정말 처음부터 시작할까요?<br><small>초기화 직전 데이터는 자동 백업에 보관되어, 설정에서 되돌릴 수 있어요.</small></p>', [
      { label: '취소', action: 'cancel', tone: 'plain' },
      { label: '초기화', action: 'confirm', tone: 'danger' },
    ], (action) => {
      if (action === 'confirm') {
        this.cb.OnReset();
      }
    });
  }

  private ShowModal(
    title_icon: string | null,
    title: string,
    body_html: string,
    buttons: ModalButton[],
    handler?: (action: string) => boolean | void,
    cls: string = '',
  ): void {
    this.modal_handler = handler ?? null;
    this.station_open = null;
    this.event_notice_open = false;
    this.peddler_open = false;
    const btns = buttons
      .map((b) => `<button class="btn btn-${b.tone ?? 'plain'}" data-modal-action="${b.action}">${EscapeHtml(b.label)}</button>`)
      .join('');
    this.el_modal.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal ${cls}" role="dialog" aria-modal="true">
          <h2>${title_icon ? Img(title_icon) : ''}${EscapeHtml(title)}</h2>
          <div class="modal-body">${body_html}</div>
          <div class="modal-actions">${btns}</div>
        </div>
      </div>`;
  }

  /** 열린 모달의 본문만 교체 (탭 전환 등 — 팝업 애니메이션을 다시 재생하지 않음) */
  private SetModalBody(body_html: string): void {
    const body = this.el_modal.querySelector<HTMLDivElement>('.modal-body');
    if (body) {
      body.innerHTML = body_html;
    }
  }

  private CloseModal(): void {
    this.el_modal.innerHTML = '';
    this.modal_handler = null;
    this.station_open = null;
    this.event_notice_open = false;
    this.peddler_open = false;
  }

  // ── 도감 ──

  private RenderAlmanac(): string {
    const save = this.game.save;
    const total = GetAlmanacProgress(save);
    const fish = GetAlmanacProgress(save, 'fish');
    const gather = GetAlmanacProgress(save, 'gather');
    const wood = GetAlmanacProgress(save, 'wood');
    const reward_ids = [...ALMANAC_MILESTONES.map((m) => m.id), ...ALMANAC_SETS.map((x) => x.id)];
    const claimed = reward_ids.filter((id) => GetRewardState(save, id) === 'claimed').length;
    const claimable = CountClaimable(save);
    const tab_count: Record<AlmanacTab, string> = {
      all: `${total.found}/${total.total}`,
      fish: `${fish.found}/${fish.total}`,
      gather: `${gather.found}/${gather.total}`,
      wood: `${wood.found}/${wood.total}`,
      rewards: `${claimed}/${reward_ids.length}`,
    };
    const tabs = (Object.keys(ALMANAC_TAB_LABEL) as AlmanacTab[])
      .map((tab) => {
        const dot = tab === 'rewards' && claimable > 0 ? `<span class="tab-dot">${claimable}</span>` : '';
        return `<button class="alm-tab ${tab === this.almanac_tab ? 'active' : ''}" data-modal-action="tab:${tab}">${ALMANAC_TAB_LABEL[tab]} <small>${tab_count[tab]}</small>${dot}</button>`;
      })
      .join('');
    const unseen = CountUnseen(save);
    const head = `
      <div class="alm-progress">
        <div class="alm-progress-label">수집률 <b>${FormatProgress(total)}</b>
          ${unseen > 0 ? `<span class="alm-new-info"><span class="alm-new">NEW</span> ${unseen}종 <button class="link-btn" data-modal-action="seen-all">모두 확인</button></span>` : ''}</div>
        <div class="bar"><div class="bar-fill gathering" style="width:${(total.ratio * 100).toFixed(1)}%"></div></div>
      </div>
      <div class="alm-tabs">${tabs}</div>`;

    if (this.almanac_tab === 'rewards') {
      return head + this.RenderAlmanacRewards();
    }
    // 등급 필터 (현재 탭 기준 수집 수)
    const in_tab = ITEM_DEFS.filter((i) => this.almanac_tab === 'all' || i.category === this.almanac_tab);
    const rarity_keys: (Rarity | 'all')[] = ['all', ...(Object.keys(RARITY_INFO) as Rarity[])];
    const chips = rarity_keys
      .map((r) => {
        const pool = r === 'all' ? in_tab : in_tab.filter((i) => i.rarity === r);
        if (pool.length === 0) {
          return '';
        }
        const got = pool.filter((i) => IsDiscovered(save, i.id)).length;
        const color = r === 'all' ? 'var(--ink-soft)' : RARITY_INFO[r].color;
        return `<button class="alm-chip ${this.almanac_rarity === r ? 'active' : ''}" style="--cc:${color}" data-modal-action="rarity:${r}">${r === 'all' ? '모든 등급' : RARITY_INFO[r].label} <small>${got}/${pool.length}</small></button>`;
      })
      .join('');
    const list = this.GetAlmanacList();
    const cells = list
      .map((item) => {
        const found = IsDiscovered(save, item.id);
        const rarity = RARITY_INFO[item.rarity];
        const entry = GetAlmanacEntry(save, item.id);
        return `
          <button class="alm-cell ${found ? '' : 'locked'}"
            style="--rc:${rarity.color};--ic:${found ? item.color : '#e8dfd0'}" data-modal-action="item:${item.id}">
            ${IsUnseen(save, item.id) ? '<span class="alm-new alm-new-corner">NEW</span>' : ''}
            <span class="alm-icon">${Img(ItemIconUrl(item.id))}</span>
            <span class="alm-name">${found ? EscapeHtml(item.name) : '???'}</span>
            <span class="alm-count">${found ? '×' + FormatNumber(entry.count) : rarity.label}</span>
          </button>`;
      })
      .join('');
    const grid = list.length > 0
      ? `<div class="alm-grid">${cells}</div>`
      : '<p class="muted alm-empty">이 조건에 맞는 아이템이 없어요.</p>';
    return `${head}<div class="alm-chips">${chips}</div>${grid}`;
  }

  /** 상세 본문: 미발견이면 실루엣 + 출현 장소·확률 힌트만 */
  private RenderAlmanacDetail(item: ItemDef, was_new: boolean): string {
    const save = this.game.save;
    const found = IsDiscovered(save, item.id);
    const entry = GetAlmanacEntry(save, item.id);
    const rarity = RARITY_INFO[item.rarity];
    const price = Math.max(1, Math.round(item.base_value * GetSpotValueMul(save, item.spot_type)));
    const Pct = (p: number) => (p <= 0 ? '-' : p < 0.001 ? '0.1% 미만' : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`);
    const spots = SPOT_DEFS.filter((d) => d.loot_table.some((l) => l.item_id === item.id))
      .map((d) => {
        const chance = GetDropChances(d.loot_table, GetSpotLuck(save, d.kind))[item.id] ?? 0;
        const locked = !this.game.GetSpot(d.id)?.unlocked;
        return `<li><span>${Img(UiIconUrl(SPOT_KIND_INFO[d.kind].icon))} ${EscapeHtml(d.name)}${locked ? ' <small>(잠김)</small>' : ''}</span><b>${Pct(chance)}</b></li>`;
      })
      .join('');
    const Time = (ts: number) => (ts > 0 ? new Date(ts).toLocaleString() : '-');
    return `
      <div class="alm-detail ${found ? '' : 'locked'}" style="--ic:${found ? item.color : '#e8dfd0'}">
        <div class="alm-detail-icon">${Img(ItemIconUrl(item.id))}</div>
        <div class="alm-detail-info">
          <div class="alm-detail-name">${found ? EscapeHtml(item.name) : '???'}
            <span class="rarity" style="background:${rarity.color}">${rarity.label}</span>
            ${was_new ? '<span class="alm-new">NEW</span>' : ''}</div>
          <div class="alm-detail-kind">${ITEM_CATEGORY_LABEL[item.category]} · ${SPOT_KIND_INFO[item.spot_type].label}에서 얻어요</div>
          <div class="alm-detail-desc">${found ? EscapeHtml(item.description) : '아직 만나지 못했어요. 아래 장소에서 찾아보세요!'}</div>
        </div>
      </div>
      ${found ? `
      <dl class="alm-detail-stats">
        <dt>획득 횟수</dt><dd>×${FormatNumber(entry.count)}</dd>
        <dt>현재 판매가</dt><dd>${Img(UiIconUrl('coin'))} ${FormatNumber(price)} <small>(기본 ${item.base_value})</small></dd>
        <dt>최초 획득</dt><dd>${Time(entry.first_acquired_at)}</dd>
        <dt>최근 획득</dt><dd>${Time(entry.last_acquired_at)}</dd>
      </dl>` : ''}
      <h3 class="alm-sub">출현 장소 · 현재 확률 <small>(도구·꾸미기·도감 보너스 반영)</small></h3>
      <ul class="alm-spots">${spots || '<li>-</li>'}</ul>`;
  }

  /** 수집 보상 탭: 받기 버튼 + 총 보너스 표 + 마일스톤 + 테마 세트 (미달성 → 받기 → 적용 중) */
  private RenderAlmanacRewards(): string {
    const save = this.game.save;
    const scope_label: Record<ItemCategory | 'all', string> = { all: '전체', ...ITEM_CATEGORY_LABEL };
    const Row = (id: string, name: string, cond: string, bonus: { type: BonusType; value: number; target: BonusTarget }, extra: string = '') => {
      const state = GetRewardState(save, id);
      const p = GetRewardProgress(save, id);
      const right = state === 'claimable'
        ? `<button class="btn btn-claim" data-modal-action="claim:${id}">받기</button>`
        : `<span class="alm-reward-state">${state === 'claimed' ? '적용 중' : `${Math.min(p.found, p.need)}/${p.need}`}</span>`;
      return `
        <div class="alm-reward ${state === 'claimed' ? 'done' : state}">
          <span class="alm-reward-icon">${Img(UiIconUrl(state === 'locked' ? `bonus_${bonus.type}` : 'trophy'))}</span>
          <div class="alm-reward-info">
            <div class="alm-reward-name">${EscapeHtml(name)}</div>
            <div class="alm-reward-cond">${cond}</div>
            <div class="alm-reward-cond"><b style="color:${BONUS_INFO[bonus.type].color}">${DescribeBonus(bonus.type, bonus.value, bonus.target)}</b></div>
            ${extra}
            <div class="bar"><div class="bar-fill gathering" style="width:${Math.min(100, Math.round((p.found / Math.max(1, p.need)) * 100))}%"></div></div>
          </div>
          ${right}
        </div>`;
    };
    const milestones = ALMANAC_MILESTONES.map((m) => {
      const need = GetRewardProgress(save, m.id).need;
      // 2026-12-09: 「전체 26종 수집」만으로는 몇 종 중 몇 종인지 알기 어려워 전체 수·비율을 함께 적는다
      //   예) 도감 전체 34종 중 26종 발견 (75%) / 도감 전체 34종 모두 발견 / 어종 13종 모두 발견
      const total = GetAlmanacProgress(save, m.category).total;
      const scope = m.category === 'all' ? `도감 전체 ${total}종` : `${scope_label[m.category]} ${total}종`;
      const cond = need >= total ? `${scope} 모두 발견` : `${scope} 중 ${need}종 발견 (${Math.round(m.ratio * 100)}%)`;
      return Row(m.id, m.name, cond, { type: m.bonus_type, value: m.bonus_value, target: m.bonus_target });
    }).join('');
    const sets = ALMANAC_SETS.map((set) => {
      const icons = set.items.filter((id) => ITEM_MAP[id]).map((id) => {
        const found = IsDiscovered(save, id);
        return `<span class="alm-set-item ${found ? '' : 'locked'}" title="${found ? EscapeHtml(ITEM_MAP[id].name) : '???'}">${Img(ItemIconUrl(id))}</span>`;
      }).join('');
      return Row(set.id, set.name, `${EscapeHtml(set.theme)} 세트`, { type: set.bonus_type, value: set.bonus_value, target: set.bonus_target }, `<div class="alm-set-items">${icons}</div>`);
    }).join('');
    const claimable = CountClaimable(save);
    const claim_all = claimable > 0
      ? `<button class="btn btn-claim wide" data-modal-action="claim-all">${Img(UiIconUrl('trophy'))} 받을 수 있는 보상 ${claimable}개 모두 받기</button>`
      : '';
    return `
      ${claim_all}
      <h3 class="alm-sub">현재 적용 중인 총 보너스 <small>(업그레이드 + 꾸미기 + 도감)</small></h3>
      ${this.TotalStatsHtml()}
      <h3 class="alm-sub">수집률 마일스톤 <small>달성 후 「받기」를 누르면 영구 적용돼요</small></h3>
      ${milestones}
      <h3 class="alm-sub">테마 세트 <small>세트 아이템을 모두 발견하면 받을 수 있어요</small></h3>
      ${sets}`;
  }

  /** 낚시·채집별 최종 수치와 출처(업그레이드·꾸미기·도감) 표 — 게임 로직과 같은 GetFinalStats 값 */
  private TotalStatsHtml(): string {
    const save = this.game.save;
    const Pct = (v: number) => `${Math.round(v * 100)}%`;
    const Cell = (v: string) => `<td>${v}</td>`;
    const SrcRow = (name: string, b: { speed: number; value: number; luck: number }) =>
      `<tr><th>${name}</th>${Cell(b.speed > 0 ? `−${Pct(b.speed)}` : '-')}${Cell(b.value > 0 ? `+${Pct(b.value)}` : '-')}${Cell(b.luck > 0 ? `+${Pct(b.luck)}` : '-')}</tr>`;
    const Card = (kind: SpotKind, label: string) => {
      const fs = GetFinalStats(save, kind);
      const src = GetBonusBreakdown(save, kind);
      const Max = (type: 'speed' | 'value' | 'luck') => (fs.raw[type] > fs.bonus[type] + 1e-9 ? ' <em>최대</em>' : '');
      return `
        <table class="stat-card">
          <thead><tr><th>${Img(UiIconUrl(SPOT_KIND_INFO[kind].icon))} ${label}</th>
            <th style="color:${BONUS_INFO.speed.color}">시간</th><th style="color:${BONUS_INFO.value.color}">판매가</th><th style="color:${BONUS_INFO.luck.color}">희귀</th></tr></thead>
          <tbody>
            <tr><th>업그레이드</th>${Cell(`×${fs.upgrade.duration_mul.toFixed(2)}`)}${Cell(`×${fs.upgrade.value_mul.toFixed(2)}`)}${Cell(fs.upgrade.luck > 0 ? `+${Pct(fs.upgrade.luck)}` : '-')}</tr>
            ${SrcRow('꾸미기', src.decor)}
            ${SrcRow('도감', src.almanac)}
            <tr class="total"><th>합계</th>${Cell(`×${fs.duration_mul.toFixed(2)}${Max('speed')}`)}${Cell(`×${fs.value_mul.toFixed(2)}${Max('value')}`)}${Cell(`+${Pct(fs.luck)}${Max('luck')}`)}</tr>
          </tbody>
        </table>`;
    };
    const fs = GetFinalStats(save, 'fishing');
    const extra = fs.offline_hours - GAME_CONFIG.offline.max_hours;
    return `
      <div class="stat-cards">${Card('fishing', '낚시')}${Card('gathering', '채집')}${Card('chopping', '벌목')}</div>
      <div class="stat-offline">오프라인 보상 최대 <b>${fs.offline_hours}시간</b>${extra > 0 ? ` <small>(기본 ${GAME_CONFIG.offline.max_hours} + 쉼터 정비·꾸미기 ${extra})</small>` : ''}</div>`;
  }

  // ── 꾸미기 바 ──

  private BonusSummaryHtml(): string {
    const save = this.game.save;
    const Line = (kind: SpotKind, label: string) => {
      const b = GetBonuses(save, kind);
      const raw = SumBonuses(save, kind);
      // 꾸미기 보너스만 표시 (2026-12-09) — 업그레이드 표의 「꾸미기」 줄과 같은 숫자. 도감 보너스는 업그레이드 표에서 따로 본다
      const decor = GetBonusBreakdown(save, kind).decor;
      // 오프라인 보너스는 스팟 종류와 무관하므로 아래에서 한 번만 표시
      const parts = (['speed', 'value', 'luck'] as const).map((type) => {
        // (최대): 상한은 꾸미기+도감 합계에 걸리므로, 합계가 상한을 넘으면 꾸미기를 더 놓아도 오르지 않는다는 뜻
        const capped = raw[type] > b[type] + 1e-9;
        return `<span style="color:${BONUS_INFO[type].color}">${BONUS_INFO[type].label} ${FormatBonusPct(type, decor[type])}${capped ? '(최대)' : ''}</span>`;
      });
      return `<span class="bonus-line"><b>${label}</b> ${parts.join(' ')}</span>`;
    };
    const offline = `<span class="bonus-line"><b>오프라인</b> <span style="color:${BONUS_INFO.offline.color}">최대 ${GetOfflineCapHours(save)}시간</span></span>`;
    return `${Line('fishing', '낚시')}${Line('gathering', '채집')}${Line('chopping', '벌목')}${offline}`;
  }

  private UpdateDecorBar(): void {
    const state = this.decor_state;
    if (!state?.active) {
      this.el_decor.classList.add('hidden');
      return;
    }
    const save = this.game.save;
    const placing = state.placing;
    const selected = state.selected_uid ? save.placed_decorations.find((p) => p.uid === state.selected_uid) ?? null : null;
    // 맵에서 아이템을 배치·이동·선택하는 동안에는 꾸미기 창을 숨겨 맵을 가리지 않는다 (조작은 아이템 둘레의 원 위 버튼으로)
    if (placing || selected) {
      this.el_decor.classList.add('hidden');
      this.decor_key = '';
      return;
    }
    this.el_decor.classList.remove('hidden');
    const key = [
      DECOR_DEFS.map((d) => (GetDecorLockSpot(save, d) ? 2 : save.gold >= d.cost ? 1 : 0)).join(''), // 2 = 스팟 잠김 (2026-12-09)
      JSON.stringify(save.decor_inventory),
      save.placed_decorations.length,
      this.decor_tab,
    ].join('|');
    if (key === this.decor_key) {
      return;
    }
    this.decor_key = key;

    // 배치·이동·선택 중에는 창을 숨기므로(위) 머리글은 항상 「꾸미기 모드」 안내
    const head = `
        <div class="decor-ctx">
          <div class="decor-ctx-text"><b>꾸미기 모드</b><br><small>아래에서 꾸미기를 고르거나, 배치된 꾸미기를 탭하면 둘레의 원에서 회전 · 이동 · 완료 · 회수할 수 있어요</small></div>
        </div>
        <div class="decor-btns"><button class="btn btn-primary" data-decor-action="done">완료</button></div>`;

    // 거북이 보부상 장식은 여기서 살 수 없다 — 보관함에 있거나 섬에 놓인 것만 보여 준다
    const visible = DECOR_DEFS.filter((def) => !def.peddler || (save.decor_inventory[def.id] ?? 0) > 0 || save.placed_decorations.some((p) => p.decor_id === def.id));
    // 분류 탭: 기능형 = 보너스가 있는 기존 꾸미기, 장식형 = 보부상에게 산 장식 전용
    const func_defs = visible.filter((def) => !def.peddler);
    const deco_defs = visible.filter((def) => def.peddler);
    const tabs = ([['func', '기능형', func_defs.length], ['deco', '장식형', deco_defs.length]] as const)
      .map(([tab, label, count]) => `<button class="alm-tab ${tab === this.decor_tab ? 'active' : ''}" data-decor-tab="${tab}">${label} <small>${count}</small></button>`)
      .join('');
    const cards = (this.decor_tab === 'deco' ? deco_defs : func_defs).map((def) => {
      const owned = save.decor_inventory[def.id] ?? 0;
      const placed = save.placed_decorations.filter((p) => p.decor_id === def.id).length;
      const size = GetFootprintSize(def, 0);
      const active = false; // 배치 중에는 창이 숨겨져 강조할 카드가 없다
      const lock_spot = def.peddler ? null : GetDecorLockSpot(save, def); // 보너스가 적용되는 스팟을 아직 하나도 열지 않음 (2026-12-09)
      const action = owned > 0
        ? `<button class="btn btn-auto-on" data-decor-place="${def.id}">${Img(UiIconUrl('storage'))} 배치 (${owned})</button>
           <button class="decor-sell" data-decor-sell="${def.id}" title="보관함의 1개를 판매">판매 +${FormatNumber(Math.floor(def.cost * DECOR_SELL_REFUND))}</button>`
        : def.peddler
          ? `<button class="btn btn-buy" disabled title="거북이 보부상이 찾아왔을 때 살 수 있어요">${Img(UiIconUrl('turtle'))} 보부상</button>`
          : lock_spot
            ? `<button class="btn btn-buy decor-locked" disabled title="${EscapeHtml(UpgradeLockText(lock_spot))}">${Img(UiIconUrl('lock'))} ${EscapeHtml(lock_spot)}</button>`
            : `<button class="btn btn-buy" data-decor-buy="${def.id}" ${save.gold >= def.cost ? '' : 'disabled'}>${Img(UiIconUrl('coin'))} ${FormatNumber(def.cost)}</button>`;
      return `
        <div class="decor-card ${active ? 'active' : ''}" title="${EscapeHtml(def.desc)}">
          <div class="decor-thumb"><img src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false"></div>
          <div class="decor-name">${EscapeHtml(def.name)}</div>
          <div class="decor-meta"><span style="color:${def.peddler ? '#8a7a64' : BONUS_INFO[def.bonus_type].color}">${DescribeDecorBonus(def)}</span><br>${size.w}×${size.h}칸${placed > 0 ? ` · 배치 ${placed}` : ''}${lock_spot && owned === 0 ? `<br><span class="up-locked">${EscapeHtml(UpgradeLockText(lock_spot))}</span>` : ''}</div>
          ${action}
        </div>`;
    }).join('');
    const empty = this.decor_tab === 'deco'
      ? `<p class="decor-empty muted small">${Img(UiIconUrl('turtle'))} 아직 장식이 없어요. 거북이 보부상이 바다에서 찾아오면 장식을 살 수 있어요.</p>`
      : '';

    this.el_decor.innerHTML = `
      <div class="decor-head">${head}</div>
      <div class="decor-bonus">${this.BonusSummaryHtml()}</div>
      <div class="alm-tabs decor-tabs">${tabs}</div>
      <div class="decor-list">${cards || empty}</div>`;
  }

  private TogglePanel(panel: PanelId | null): void {
    this.open_panel = panel && this.open_panel !== panel ? panel : null;
    this.el_drawer.classList.toggle('open', this.open_panel !== null);
    this.el_nav.querySelectorAll<HTMLButtonElement>('button[data-panel]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.panel === this.open_panel);
    });
    this.drawer_key = '';
    this.UpdateDrawer();
  }

  private UpdateCard(now: number): void {
    const id = this.selected_spot_id;
    if (!id) {
      this.el_card.classList.add('hidden');
      return;
    }
    const def = SPOT_MAP[id];
    const st = this.game.GetSpot(id);
    if (!def || !st) {
      this.el_card.classList.add('hidden');
      return;
    }
    this.el_card.classList.remove('hidden');
    const save = this.game.save;
    const usage = this.game.GetAutoUsage();
    const affordable = save.gold >= def.unlock_cost;
    const helper_id = GetSpotHelper(save, id); // 2026-12-04: 스팟 → 동물 배정표
    const helper_state = GetHelperState(save, helper_id);
    const asleep = IsHelperAsleep(save, helper_id);
    const key = [id, st.phase, st.unlocked, st.auto, usage.used, usage.total, affordable, st.pending_item_id, helper_id, asleep, helper_state.started].join('|');

    if (key !== this.card_key) {
      this.card_key = key;
      const helper = HELPER_NAME[helper_id];
      const kind_label = SPOT_KIND_INFO[def.kind].spot_label;
      const loot = def.loot_table
        .map((entry) => {
          const item = ITEM_MAP[entry.item_id];
          const found = IsDiscovered(save, entry.item_id);
          const color = RARITY_INFO[item.rarity].color;
          return `<span class="loot ${found ? '' : 'unknown'}" style="border-color:${color}" title="${found ? EscapeHtml(item.name) : '???'}">${Img(found ? ItemIconUrl(item.id) : UiIconUrl('unknown'))}</span>`;
        })
        .join('');

      let action_html = '';
      if (!st.unlocked) {
        action_html = `<button class="btn btn-primary wide" data-action="unlock" ${affordable ? '' : 'disabled'}>${Img(UiIconUrl('unlock'))} 잠금 해제 · ${Img(UiIconUrl('coin'))} ${FormatNumber(def.unlock_cost)}</button>`;
      } else {
        const can_assign = st.auto || usage.used < usage.total;
        action_html = `
          <button class="btn ${st.auto ? 'btn-auto-on' : 'btn-plain'} wide" data-action="auto" ${can_assign ? '' : 'disabled'}>
            ${Img(HelperIconUrl(helper_id))} ${st.auto ? (asleep ? `${helper.name} 도우미 잠듦 (해제)` : `${helper.name} 도우미 일하는 중 (해제)`) : `${helper.name} 도우미 배치`}
          </button>
          <div class="slot-info">자동 슬롯 ${usage.used}/${usage.total}${usage.total === 0 ? ' · 「동물 도우미」 업그레이드 필요' : !can_assign ? ' · 다른 스팟의 도우미를 해제하면 배치할 수 있어요' : ''}</div>
          ${asleep
            ? `<div class="helper-line asleep">${Img(UiIconUrl('sleep'))} <span>${helper.name}가 잠들었어요</span><button class="btn btn-primary mini" data-action="feed">${Img(UiIconUrl('feed'))} 먹이 주기</button></div>`
            : helper_state.started
              ? `<div class="helper-line">${Img(HelperIconUrl(helper_id))} <span>${helper.name} · 남은 일하는 시간 <b data-role="work-left"></b></span></div>`
              : `<div class="helper-line muted">${Img(HelperIconUrl(helper_id))} <span>처음 일하면 ${FormatDuration(HELPER_ENERGY_BALANCE.start_sec)} 일하고 잠들어요</span></div>`}`;
      }

      const pending = st.pending_item_id ? ITEM_MAP[st.pending_item_id] : null;
      const status_text = !st.unlocked
        ? '잠겨 있어요'
        : st.phase === 'COLLECTED' && pending
          ? `${Img(ItemIconUrl(pending.id))} ${EscapeHtml(pending.name)} — ${st.auto ? '도우미가 곧 수령 (탭: 즉시 수령)' : '탭해서 즉시 수령!'}`
          : st.phase === 'IDLE'
            ? `탭하면 바로 ${SPOT_KIND_INFO[def.kind].action}해요`
            : `탭: ${Math.round(GAME_CONFIG.spot.tap_boost_ratio * 100)}% 단축 · 막바지엔 즉시 완료`;

      this.el_card.innerHTML = `
        <div class="card-head">
          <span class="card-icon">${Img(UiIconUrl(SPOT_KIND_INFO[def.kind].icon))}</span>
          <div class="card-titles">
            <div class="card-title">${EscapeHtml(def.name)}</div>
            <div class="card-sub">${kind_label} · 1회 ${GetSpotDuration(def, save).toFixed(1)}초</div>
          </div>
          <button class="icon-btn small" data-action="close">✕</button>
        </div>
        <div class="card-status">
          <span class="phase phase-${st.unlocked ? st.phase.toLowerCase() : 'locked'}">${st.unlocked ? PHASE_LABEL[st.phase] : '잠김'}</span>
          ${st.auto && st.unlocked ? `<span class="phase phase-auto ${asleep ? 'asleep' : ''}">${Img(HelperIconUrl(helper_id))} ${asleep ? '잠듦' : '자동'}</span>` : ''}
          <span class="status-text">${status_text}</span>
          <span class="remain" data-role="remain"></span>
        </div>
        <div class="bar"><div class="bar-fill ${def.kind}" data-role="bar"></div></div>
        <div class="loot-row">${loot}</div>
        ${action_html}`;
    }

    // 진행 바 / 남은 시간은 매 틱 갱신
    const bar = this.el_card.querySelector<HTMLDivElement>('[data-role="bar"]');
    const remain = this.el_card.querySelector<HTMLSpanElement>('[data-role="remain"]');
    if (bar) {
      bar.style.width = `${Math.round(GetSpotProgress(st) * 100)}%`;
    }
    if (remain) {
      remain.textContent = st.phase === 'WORKING' ? `${GetSpotRemainingSec(st).toFixed(1)}s / ${st.duration.toFixed(1)}s` : '';
    }
    const work_left = this.el_card.querySelector<HTMLElement>('[data-role="work-left"]');
    if (work_left) {
      work_left.textContent = FormatDuration(helper_state.work_left_sec);
    }
  }

  /** 「도우미」 패널 — 동물 7마리 상태 + 먹이 보관함. 목록은 상태가 바뀔 때만, 남은 시간 글자는 매 틱 */
  private UpdateHelperPanel(): void {
    const save = this.game.save;
    const usage = this.game.GetAutoUsage();
    const slot_free = usage.used < usage.total; // 쉬는 동물을 다시 배치할 자동 슬롯이 남았는지
    const key = 'helper|' + HELPER_ORDER.map((h) => {
      const hs = GetHelperState(save, h);
      const spot = GetHelperSpot(save, h);
      const st = spot ? save.spots[spot] : null;
      return `${h}:${hs.started}:${hs.work_left_sec <= 0}:${spot}:${st?.unlocked}:${st?.auto}`;
    }).join(',') + '|' + Object.entries(save.feed_storage).map(([k, v]) => `${k}:${v}`).join(',') + `|${CountEdibleInBag(save)}|${this.game.GetBagFree() > 0}|${slot_free}`;
    if (key === this.drawer_key) {
      this.el_drawer_body.querySelectorAll<HTMLElement>('[data-helper-left]').forEach((el) => {
        el.textContent = FormatDuration(GetHelperState(save, el.dataset.helperLeft as HelperSpecies).work_left_sec);
      });
      return;
    }
    this.drawer_key = key;
    const sleeping = CountSleepingHelpers(save);
    this.el_drawer_title.innerHTML = `${Img(UiIconUrl('helper'))} 동물 도우미${sleeping > 0 ? ` · 잠듦 ${sleeping}` : ''}`;

    const rows = HELPER_ORDER.map((h) => {
      const info = HELPER_NAME[h];
      const hs = GetHelperState(save, h);
      const spot_id = GetHelperSpot(save, h);
      const spot = spot_id ? SPOT_MAP[spot_id] : null;
      const st = spot_id ? save.spots[spot_id] : null;
      let status = '';
      let action = '';
      if (!spot || !st?.unlocked) {
        status = `<span class="muted">${spot ? `${EscapeHtml(spot.name)}을(를) 열면 만날 수 있어요` : '배치된 곳이 없어요'}</span>`;
      } else if (IsHelperAsleep(save, h)) {
        status = `${Img(UiIconUrl('sleep'))} <b>잠들었어요</b> · ${EscapeHtml(spot.name)}`;
        action = `<button class="btn btn-primary mini" data-feed-helper="${h}">${Img(UiIconUrl('feed'))} 먹이 주기</button>`;
      } else if (st.auto && hs.started) {
        status = `${EscapeHtml(spot.name)}에서 일하는 중 · 남은 <b data-helper-left="${h}">${FormatDuration(hs.work_left_sec)}</b>`;
      } else if (hs.started) {
        status = `쉬는 중 · 남은 <b data-helper-left="${h}">${FormatDuration(hs.work_left_sec)}</b> <span class="muted">(${EscapeHtml(spot.name)}에 배치하면 일해요)</span>`;
      } else {
        status = `<span class="muted">${EscapeHtml(spot.name)} · 아직 일한 적 없어요 (처음 ${FormatDuration(HELPER_ENERGY_BALANCE.start_sec)})</span>`;
      }
      // 해제해 쉬는 동물(잠든 채 해제한 동물 포함)은 여기서 바로 다시 배치한다 (스팟 카드의 「도우미 배치」와 같은 동작). 슬롯이 가득 차면 꺼 둔다
      if (spot_id && st?.unlocked && !st.auto) {
        if (!slot_free && usage.total > 0) {
          status += `<div class="muted">자동 슬롯 ${usage.used}/${usage.total} · 다른 도우미를 해제하면 배치할 수 있어요</div>`;
        }
        action += `<button class="btn btn-auto-on mini" data-assign-spot="${spot_id}" ${slot_free ? '' : 'disabled'} title="${slot_free ? '' : `자동 슬롯이 가득 찼어요 (${usage.used}/${usage.total})`}">${Img(HelperIconUrl(h))} 배치</button>`;
      }
      return `
        <div class="helper-row ${IsHelperAsleep(save, h) ? 'asleep' : ''}">
          <span class="helper-face">${Img(HelperIconUrl(h))}</span>
          <div class="helper-info"><div class="helper-name">${info.name}</div><div class="helper-status">${status}</div></div>
          ${action ? `<span class="feed-move-btns">${action}</span>` : ''}
        </div>`;
    }).join('');

    // 먹이 보관함: 보부상 사료 → 아이템 먹이(일하는 시간 순서)
    const bag_free = this.game.GetBagFree();
    const feed_rows = FEED_DEFS.filter((f) => (save.feed_storage[f.id] ?? 0) > 0).map((f) => `
        <div class="feed-store-row">
          <span class="feed-icon" style="border-color:#e2a23b">${Img(UiIconUrl(f.icon))}</span>
          <div class="helper-info"><div class="helper-name">${EscapeHtml(f.name)} ×${FormatNumber(save.feed_storage[f.id])}</div><div class="helper-status">보부상 · 먹이면 ${FormatDuration(f.work_sec)} 일해요</div></div>
        </div>`).join('');
    const item_rows = ITEM_DEFS.filter((i) => (save.feed_storage[i.id] ?? 0) > 0)
      .sort((a, b) => GetItemFeedSec(a.id) - GetItemFeedSec(b.id))
      .map((item) => {
        const n = save.feed_storage[item.id];
        const rarity = RARITY_INFO[item.rarity];
        return `
        <div class="feed-store-row">
          <span class="feed-icon" style="border-color:${rarity.color}">${Img(ItemIconUrl(item.id))}</span>
          <div class="helper-info"><div class="helper-name">${EscapeHtml(item.name)} ×${FormatNumber(n)}</div><div class="helper-status">${rarity.label} · 먹이면 ${FormatDuration(GetItemFeedSec(item.id))} 일해요</div></div>
          <span class="feed-move-btns">
            <button class="btn btn-plain mini" data-feed-move="${item.id}" data-to="bag" data-count="1" ${bag_free > 0 ? '' : 'disabled'}>가방으로</button>
            <button class="btn btn-plain mini" data-feed-move="${item.id}" data-to="bag" data-count="all" ${bag_free > 0 && n > 1 ? '' : 'disabled'}>전부</button>
          </span>
        </div>`;
      }).join('');
    const edible_in_bag = CountEdibleInBag(save);
    const used = GetFeedStorageItemCount(save);
    this.el_drawer_body.innerHTML = `
      <div class="helper-list">${rows}</div>
      <h3 class="bag-title">${Img(UiIconUrl('feed'))} 먹이 보관함 <small>${used}/${HELPER_ENERGY_BALANCE.storage_capacity}</small></h3>
      ${feed_rows || item_rows ? `<div class="feed-store">${feed_rows}${item_rows}</div>` : '<p class="muted small">비어 있어요. 가방에서 먹이로 쓸 아이템을 옮겨 두거나, 거북이 보부상에게 사료를 사 보세요.</p>'}
      ${edible_in_bag > 0 ? `<div class="feed-hint">${Img(UiIconUrl('bag'))} 가방에 먹이로 쓸 수 있는 아이템 ${FormatNumber(edible_in_bag)}개 <button class="btn btn-plain mini" data-open-panel="bag">가방 열기</button></div>` : ''}
      ${bag_free <= 0 && item_rows ? '<p class="muted small">가방이 가득 차서 가방으로 보낼 수 없어요.</p>' : ''}
      <p class="muted small">도우미는 일하는 시간을 다 쓰면 잠들어요. 잠든 도우미에게 먹이를 하나 주면 깨어나요.<br>
        일반 ${FormatDuration(HELPER_ENERGY_BALANCE.feed_sec.common ?? 0)} · 희귀 ${FormatDuration(HELPER_ENERGY_BALANCE.feed_sec.rare ?? 0)} · 에픽 ${FormatDuration(HELPER_ENERGY_BALANCE.feed_sec.epic ?? 0)} · 보부상 사료 ${FormatDuration(FEED_DEFS[0]?.work_sec ?? 0)}. 보관함에 옮겨 둔 먹이는 상점에서 팔리지 않아요.</p>`;
  }

  private UpdateDrawer(): void {
    if (!this.open_panel) {
      return;
    }
    const save = this.game.save;
    if (this.open_panel === 'upgrade') {
      const key = 'up|' + UPGRADE_DEFS.map((d) => {
        const lv = save.upgrades[d.id] ?? 0;
        return `${lv}:${save.gold >= GetUpgradeCost(d, lv) ? 1 : 0}`;
      }).join(',') + `|${save.placed_decorations.length}|${this.game.GetCollection().found}|${Object.keys(save.claimed_rewards).length}|${SPOT_DEFS.filter((s) => save.spots[s.id]?.unlocked).length}`;
      if (key === this.drawer_key) {
        return;
      }
      this.drawer_key = key;
      this.el_drawer_title.innerHTML = `${Img(UiIconUrl('upgrade'))} 업그레이드`;
      const rows = UPGRADE_DEFS.map((d) => {
        const lv = save.upgrades[d.id] ?? 0;
        const maxed = lv >= d.max_level;
        const cost = GetUpgradeCost(d, lv);
        // 다음 레벨에서 실제로 바뀌는 숫자 (예: 연못 6.2초 → 5.9초) + 요약 배지
        const preview = maxed ? null : PreviewUpgrade(save, d.id, lv);
        const lock_spot = maxed ? null : GetUpgradeLockSpot(save, d.id); // 적용되는 스팟을 아직 하나도 열지 않음 (2026-12-08)
        const effect = lock_spot
          ? `<span class="up-locked">${Img(UiIconUrl('lock'))} ${EscapeHtml(UpgradeLockText(lock_spot))}</span>`
          : preview
          ? `<span class="up-gain">${EscapeHtml(preview.gain)}</span> ${EscapeHtml(preview.change)}`
          : `${DescribeUpgradeEffect(d.id, lv)} (최대)`;
        return `
          <div class="up-row">
            <div class="up-icon">${Img(UpgradeIconUrl(d.id))}</div>
            <div class="up-info">
              <div class="up-name">${EscapeHtml(d.name)} <span class="lv">Lv.${lv}</span></div>
              <div class="up-desc">${EscapeHtml(d.desc)}</div>
              <div class="up-effect">${effect}</div>
            </div>
            <button class="btn btn-buy" data-upgrade="${d.id}" ${maxed || lock_spot || save.gold < cost ? 'disabled' : ''}>
              ${maxed ? 'MAX' : `${Img(UiIconUrl('coin'))} ${FormatNumber(cost)}`}
            </button>
          </div>`;
      }).join('');
      const usage = this.game.GetAutoUsage();
      const delay = GetAutoDelaySec(save);
      this.el_drawer_body.innerHTML = `
        ${rows}
        <div class="up-summary">
          흥정 배율 생선가게 ×${GetValueMul(save, 'fishing').toFixed(2)} · 잡화점 ×${GetValueMul(save, 'gathering').toFixed(2)} ·
          자동 슬롯 ${usage.used}/${usage.total} ·
          자동 수령 ${Number.isFinite(delay) ? delay.toFixed(1) + '초' : '없음'}
        </div>
        <div class="up-summary">${Img(UiIconUrl('trophy'))} 현재 적용 중인 총 보너스</div>
        ${this.TotalStatsHtml()}`;
    } else if (this.open_panel === 'helper') {
      this.UpdateHelperPanel();
    } else {
      // 12차: 가방 재고를 상점별로 (수량 · 지금 단가 · 예상 총액) + 상점 바로가기. 이벤트 중이면 단가에 배율 반영
      const status = { fish: this.cb.GetShopStatus('fish'), general: this.cb.GetShopStatus('general') };
      const feed_free = GetFeedStorageFree(save);
      const key = 'bag|' + Object.entries(save.inventory).map(([k, v]) => `${k}:${v}`).join(',') + `|${save.bagCapacity}|${save.upgrades.haggle_fish}|${save.upgrades.haggle_general}|${status.fish.multiplier}|${status.general.multiplier}|${feed_free}`;
      if (key === this.drawer_key) {
        return;
      }
      this.drawer_key = key;
      const count = GetBagCount(save);
      this.el_drawer_title.innerHTML = `${Img(UiIconUrl('bag'))} 가방 (${FormatNumber(count)}/${FormatNumber(save.bagCapacity)})`;
      const sections = STATION_DEFS.map((def) => {
        const st = status[def.id];
        const items = GetShopItems(save, def.id);
        const cells = ITEM_DEFS.filter((i) => (items[i.id] ?? 0) > 0)
          .sort((a, b) => RARITY_INFO[b.rarity].order - RARITY_INFO[a.rarity].order)
          .map((item) => {
            const n = items[item.id];
            const rarity = RARITY_INFO[item.rarity];
            const price = GetSellPrice(save, item.id, st.multiplier);
            return `
              <div class="bag-cell" style="border-color:${rarity.color}" title="${EscapeHtml(item.description)}">
                <div class="bag-icon">${Img(ItemIconUrl(item.id))}</div>
                <div class="bag-name">${EscapeHtml(item.name)}</div>
                <div class="bag-count">×${FormatNumber(n)}</div>
                <div class="bag-price ${st.multiplier > 1 ? 'event' : ''}">${Img(UiIconUrl('coin'))}${FormatNumber(price)}</div>
                ${IsEdibleItem(item.id)
                  ? `<div class="bag-feed" title="도우미 먹이 보관함으로 옮겨요 (먹이면 ${FormatDuration(GetItemFeedSec(item.id))} 일해요)">
                      <button data-feed-move="${item.id}" data-to="storage" data-count="1" ${feed_free > 0 ? '' : 'disabled'}>${Img(UiIconUrl('feed'))}먹이</button>
                    </div>`
                  : ''}
              </div>`;
          })
          .join('');
        const value = GetShopValue(save, def.id, st.multiplier);
        const tag = st.multiplier > 1 ? `<span class="event-tag">${Img(UiIconUrl('event_on'))}×${st.multiplier}</span>` : '';
        return `
          <div class="bag-shop">
            <h3 class="bag-title">${Img(UiIconUrl(def.icon))} ${def.name} · ${def.category_label} ${tag}</h3>
            <button class="btn btn-primary mini bag-go" data-station="${def.id}" style="--shop-accent:${def.accent}">팔러 가기 · ${FormatNumber(value)}</button>
          </div>
          ${cells ? `<div class="bag-grid">${cells}</div>` : `<p class="muted small">팔 물건이 없어요.</p>`}`;
      }).join('');
      this.el_drawer_body.innerHTML = `
        ${this.BagMeter()}
        ${count > 0 ? sections : '<p class="muted">가방이 비어 있어요. 스팟에서 수령하면 여기에 담겨요.</p>'}
        <p class="muted small">어종은 생선가게, 채집물은 잡화점에서 팔아요. 가방이 가득 찬 채로 수령하면 넘친 아이템은 평소 단가의 ${Math.round(BAG_BALANCE.overflow_sell_ratio * 100)}%로 바로 팔려요. 「큰 가방」 업그레이드로 늘릴 수 있어요.</p>`;
    }
  }
}
