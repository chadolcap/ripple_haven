import type { ItemCategory, ItemDef, OfflineReport, SpotKind, UpgradeId } from '../core/types';
import { ALMANAC_MILESTONES } from '../data/almanac';
import { BONUS_INFO, DECOR_DEFS, DECOR_MAP, DECOR_SELL_REFUND } from '../data/decor';
import { ITEM_DEFS, ITEM_MAP, RARITY_INFO } from '../data/items';
import { SPOT_DEFS, SPOT_MAP } from '../data/spots';
import { UPGRADE_DEFS } from '../data/upgrades';
import { GetAlmanacEntry, GetAlmanacProgress, IsDiscovered, IsMilestoneReached } from '../game/almanacSystem';
import { DescribeBonus, GetBonuses, GetSpotValueMul, SumBonuses } from '../game/bonusSystem';
import { GetFootprintSize, type DecorEditState } from '../game/decorSystem';
import { HELPER_NAME, type Game } from '../game/game';
import { DecorSpriteId, HelperIconUrl, ItemIconUrl, SpriteUrl, UiIconUrl, UpgradeIconUrl } from '../render/assets';
import { GetSpotDuration, GetSpotProgress, GetSpotRemainingSec } from '../game/spotSystem';
import { DescribeUpgradeEffect, GetAutoDelaySec, GetUpgradeCost, GetValueMul } from '../game/upgradeSystem';
import { EscapeHtml, FormatDuration, FormatNumber } from './format';

/**
 * DOM 기반 HUD
 * - 상단: 골드 / 도감 수집률 / 화면 맞춤 / 설정
 * - 하단: 메뉴(업그레이드, 가방, 도감, 꾸미기)
 * - 스팟 카드, 서랍 패널, 모달(오프라인·설정·도감), 꾸미기 바, 토스트
 */
export interface HudCallbacks {
  OnUnlockSpot(id: string): void;
  OnToggleAuto(id: string): void;
  OnBuyUpgrade(id: UpgradeId): void;
  OnCloseSpotCard(): void;
  OnFitView(): void;
  OnSaveNow(): boolean;
  OnReset(): void;
  // 꾸미기
  OnToggleDecorMode(): void;
  OnDecorPick(decor_id: string, buy: boolean): void; // 보관함에서 꺼내 배치 시작 (buy = 구매 후 배치)
  OnDecorSell(decor_id: string): void;
  OnDecorRotate(): void;
  OnDecorConfirm(): void;
  OnDecorCancel(): void;
  OnDecorMove(): void;
  OnDecorRetrieve(): void;
}

type AlmanacTab = 'all' | ItemCategory | 'rewards';

const ALMANAC_TAB_LABEL: Record<AlmanacTab, string> = {
  all: '전체',
  fish: '어종',
  gather: '채집물',
  rewards: '수집 보상',
};

const CATEGORY_KIND: Record<ItemCategory, SpotKind> = {
  fish: 'fishing',
  gather: 'gathering',
};

type PanelId = 'upgrade' | 'bag';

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
}

function Q<T extends HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) {
    throw new Error(`HUD 요소를 찾을 수 없습니다: ${sel}`);
  }
  return el;
}

const PHASE_LABEL = {
  IDLE: '대기 중',
  WORKING: '진행 중',
  COLLECTED: '획득 완료',
} as const;

export class Hud {
  private el_gold = Q<HTMLSpanElement>('#gold-value');
  private el_gold_chip = Q<HTMLDivElement>('#chip-gold');
  private el_collect = Q<HTMLSpanElement>('#collect-value');
  private el_card = Q<HTMLElement>('#spot-card');
  private el_drawer = Q<HTMLElement>('#drawer');
  private el_drawer_title = Q<HTMLSpanElement>('#drawer-title');
  private el_drawer_body = Q<HTMLDivElement>('#drawer-body');
  private el_nav = Q<HTMLElement>('#hud-bottom');
  private el_modal = Q<HTMLDivElement>('#modal-layer');
  private el_toasts = Q<HTMLDivElement>('#toast-layer');
  private el_decor = Q<HTMLElement>('#decor-bar');

  private selected_spot_id: string | null = null;
  private open_panel: PanelId | null = null;
  private card_key = '';
  private drawer_key = '';
  private decor_key = '';
  private last_tick = 0;
  private modal_handler: ((action: string) => boolean | void) | null = null;
  private decor_state: DecorEditState | null = null;
  private almanac_tab: AlmanacTab = 'all';
  private almanac_sel: string | null = null;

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
      if (d.decorBuy) {
        this.cb.OnDecorPick(d.decorBuy, true);
      } else if (d.decorPlace) {
        this.cb.OnDecorPick(d.decorPlace, false);
      } else if (d.decorSell) {
        this.cb.OnDecorSell(d.decorSell);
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
    Q<HTMLButtonElement>('#btn-fit').addEventListener('click', () => this.cb.OnFitView());
    Q<HTMLDivElement>('#chip-collect').addEventListener('click', () => this.ShowAlmanac());

    this.el_card.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
      if (!btn || btn.disabled || !this.selected_spot_id) {
        return;
      }
      const id = this.selected_spot_id;
      if (btn.dataset.action === 'unlock') {
        this.cb.OnUnlockSpot(id);
      } else if (btn.dataset.action === 'auto') {
        this.cb.OnToggleAuto(id);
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
      } else if (btn.dataset.upgrade) {
        this.cb.OnBuyUpgrade(btn.dataset.upgrade as UpgradeId);
        this.Refresh();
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
  }

  // ── 공개 API ──

  SelectSpot(id: string | null): void {
    this.selected_spot_id = id;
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
    const col = this.game.GetCollection();
    this.el_collect.textContent = `${col.found}/${col.total}`;
    this.UpdateCard(now);
    this.UpdateDrawer();
    this.UpdateDecorBar();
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

  /** 도감 모달 열기 (item_id 를 주면 해당 아이템 상세를 펼친다) */
  ShowAlmanac(item_id: string | null = null): void {
    if (item_id) {
      this.almanac_sel = item_id;
      const item = ITEM_MAP[item_id];
      if (item && this.almanac_tab === 'rewards') {
        this.almanac_tab = item.category;
      }
    }
    const progress = GetAlmanacProgress(this.game.save);
    this.ShowModal(UiIconUrl('codex'), `도감 ${progress.found}/${progress.total}`, this.RenderAlmanac(), [{ label: '닫기', action: 'close', tone: 'primary' }], (action) => {
      if (action.startsWith('tab:')) {
        this.almanac_tab = action.slice(4) as AlmanacTab;
        this.SetModalBody(this.RenderAlmanac());
        return false;
      }
      if (action.startsWith('item:')) {
        const id = action.slice(5);
        this.almanac_sel = this.almanac_sel === id ? null : id;
        this.SetModalBody(this.RenderAlmanac());
        return false;
      }
    }, 'modal-wide');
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
    this.el_toasts.appendChild(el);
    while (this.el_toasts.children.length > 3) {
      this.el_toasts.firstElementChild?.remove();
    }
    window.setTimeout(() => el.classList.add('out'), 2200);
    window.setTimeout(() => el.remove(), 2600);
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
    const capped = report.elapsed_sec > report.capped_sec;
    const body = `
      <p class="offline-time">자리를 비운 시간 <b>${FormatDuration(report.elapsed_sec)}</b>
        ${capped ? `<br><small>최대 ${FormatDuration(report.capped_sec)}까지만 인정돼요</small>` : ''}</p>
      <p class="offline-desc">동물 도우미 ${report.spot_count}마리가 열심히 일했어요!
        <small>(오프라인 효율 ${Math.round((report.effective_sec / Math.max(1, report.capped_sec)) * 100)}%)</small></p>
      <div class="offline-gold">${Img(UiIconUrl('coin'))} +${FormatNumber(report.gold)}</div>
      ${report.milestones.map((id) => {
        const m = ALMANAC_MILESTONES.find((x) => x.id === id);
        return m ? `<p class="offline-milestone">${Img(UiIconUrl('trophy'))} 도감 보상 달성: <b>${EscapeHtml(m.name)}</b> (${DescribeBonus(m.bonus_type, m.bonus_value, m.bonus_target)})</p>` : '';
      }).join('')}
      ${rows ? `<ul class="item-list">${rows}</ul>` : '<p class="muted">이번에는 수확이 없었어요.</p>'}`;
    this.ShowModal(UiIconUrl('moon'), '다녀오셨군요!', body, [{ label: '받기', action: 'ok', tone: 'primary' }]);
  }

  ShowSettingsModal(): void {
    const save = this.game.save;
    const body = `
      <dl class="stat-list">
        <dt>마지막 저장</dt><dd>${new Date(save.last_saved_at).toLocaleTimeString()}</dd>
        <dt>누적 획득 골드</dt><dd>${Img(UiIconUrl('coin'))} ${FormatNumber(save.total_earned)}</dd>
        <dt>플레이 시작</dt><dd>${new Date(save.created_at).toLocaleString()}</dd>
      </dl>
      <p class="muted">게임은 5초마다, 그리고 창을 닫거나 전환할 때 자동 저장돼요.</p>`;
    this.ShowModal(UiIconUrl('settings'), '설정', body, [
      { label: '지금 저장', action: 'save', tone: 'plain' },
      { label: '데이터 초기화', action: 'reset', tone: 'danger' },
      { label: '닫기', action: 'close', tone: 'primary' },
    ], (action) => {
      if (action === 'save') {
        const ok = this.cb.OnSaveNow();
        this.ShowToast(ok ? '저장했어요' : '저장에 실패했어요', ok ? 'info' : 'warn', { icon: UiIconUrl(ok ? 'save' : 'warning') });
      } else if (action === 'reset') {
        window.setTimeout(() => this.ShowResetConfirm(), 0);
      }
    });
  }

  // ── 내부 ──

  private ShowResetConfirm(): void {
    this.ShowModal(UiIconUrl('warning'), '데이터 초기화', '<p>골드, 업그레이드, 도감 기록이 모두 사라져요.<br>정말 처음부터 시작할까요?</p>', [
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
  }

  // ── 도감 ──

  private RenderAlmanac(): string {
    const save = this.game.save;
    const total = GetAlmanacProgress(save);
    const fish = GetAlmanacProgress(save, 'fish');
    const gather = GetAlmanacProgress(save, 'gather');
    const reached = ALMANAC_MILESTONES.filter((m) => IsMilestoneReached(save, m)).length;
    const tab_count: Record<AlmanacTab, string> = {
      all: `${total.found}/${total.total}`,
      fish: `${fish.found}/${fish.total}`,
      gather: `${gather.found}/${gather.total}`,
      rewards: `${reached}/${ALMANAC_MILESTONES.length}`,
    };
    const tabs = (Object.keys(ALMANAC_TAB_LABEL) as AlmanacTab[])
      .map((tab) => `<button class="alm-tab ${tab === this.almanac_tab ? 'active' : ''}" data-modal-action="tab:${tab}">${ALMANAC_TAB_LABEL[tab]} <small>${tab_count[tab]}</small></button>`)
      .join('');
    const head = `
      <div class="alm-progress">
        <div class="alm-progress-label">수집률 <b>${Math.round(total.ratio * 100)}%</b></div>
        <div class="bar"><div class="bar-fill gathering" style="width:${Math.round(total.ratio * 100)}%"></div></div>
      </div>
      <div class="alm-tabs">${tabs}</div>`;

    if (this.almanac_tab === 'rewards') {
      return head + this.RenderAlmanacRewards();
    }
    const list = ITEM_DEFS.filter((i) => this.almanac_tab === 'all' || i.category === this.almanac_tab)
      .slice()
      .sort((a, b) => a.category.localeCompare(b.category) || RARITY_INFO[a.rarity].order - RARITY_INFO[b.rarity].order);
    const sel = this.almanac_sel && list.some((i) => i.id === this.almanac_sel) ? ITEM_MAP[this.almanac_sel] : null;
    const cells = list
      .map((item) => {
        const found = IsDiscovered(save, item.id);
        const rarity = RARITY_INFO[item.rarity];
        const entry = GetAlmanacEntry(save, item.id);
        return `
          <button class="alm-cell ${found ? '' : 'locked'} ${sel?.id === item.id ? 'selected' : ''}"
            style="--rc:${rarity.color};--ic:${found ? item.color : '#e8dfd0'}" data-modal-action="item:${item.id}">
            <span class="alm-icon">${Img(ItemIconUrl(item.id))}</span>
            <span class="alm-name">${found ? EscapeHtml(item.name) : '???'}</span>
            <span class="alm-count">${found ? '×' + FormatNumber(entry.count) : rarity.label}</span>
          </button>`;
      })
      .join('');
    return `${head}${sel ? this.RenderAlmanacDetail(sel) : '<p class="muted">칸을 누르면 자세한 정보를 볼 수 있어요.</p>'}<div class="alm-grid">${cells}</div>`;
  }

  private RenderAlmanacDetail(item: ItemDef): string {
    const save = this.game.save;
    const found = IsDiscovered(save, item.id);
    const entry = GetAlmanacEntry(save, item.id);
    const rarity = RARITY_INFO[item.rarity];
    const spots = SPOT_DEFS.filter((d) => d.loot_table.some((l) => l.item_id === item.id)).map((d) => EscapeHtml(d.name)).join(', ');
    const price = Math.max(1, Math.round(item.base_value * GetSpotValueMul(save, CATEGORY_KIND[item.category])));
    return `
      <div class="alm-detail ${found ? '' : 'locked'}" style="--ic:${found ? item.color : '#e8dfd0'}">
        <div class="alm-detail-icon">${Img(ItemIconUrl(item.id))}</div>
        <div class="alm-detail-info">
          <div class="alm-detail-name">${found ? EscapeHtml(item.name) : '???'}
            <span class="rarity" style="background:${rarity.color}">${rarity.label}</span></div>
          <div class="alm-detail-desc">${found ? EscapeHtml(item.description) : '아직 만나지 못했어요. 아래 장소에서 찾아보세요!'}</div>
          <dl class="alm-detail-stats">
            <dt>출현 장소</dt><dd>${spots || '-'}</dd>
            ${found ? `
            <dt>보유 수량</dt><dd>×${FormatNumber(entry.count)}</dd>
            <dt>현재 판매가</dt><dd>${Img(UiIconUrl('coin'))} ${FormatNumber(price)} <small>(기본 ${item.base_value})</small></dd>
            <dt>최초 획득</dt><dd>${entry.first_acquired_at > 0 ? new Date(entry.first_acquired_at).toLocaleString() : '-'}</dd>` : ''}
          </dl>
        </div>
      </div>`;
  }

  private RenderAlmanacRewards(): string {
    const save = this.game.save;
    const rows = ALMANAC_MILESTONES.map((m) => {
      const p = GetAlmanacProgress(save, m.category);
      const need = Math.ceil(p.total * m.ratio - 1e-9);
      const done = IsMilestoneReached(save, m);
      const scope = m.category === 'all' ? '전체' : m.category === 'fish' ? '어종' : '채집물';
      return `
        <div class="alm-reward ${done ? 'done' : ''}">
          <span class="alm-reward-icon">${Img(UiIconUrl(done ? 'trophy' : `bonus_${m.bonus_type}`))}</span>
          <div class="alm-reward-info">
            <div class="alm-reward-name">${EscapeHtml(m.name)}</div>
            <div class="alm-reward-cond">${scope} ${need}종 수집 · <b style="color:${BONUS_INFO[m.bonus_type].color}">${DescribeBonus(m.bonus_type, m.bonus_value, m.bonus_target)}</b></div>
            <div class="bar"><div class="bar-fill gathering" style="width:${Math.min(100, Math.round((p.found / Math.max(1, need)) * 100))}%"></div></div>
          </div>
          <span class="alm-reward-state">${done ? '적용 중' : `${Math.min(p.found, need)}/${need}`}</span>
        </div>`;
    }).join('');
    return `<p class="muted">달성한 보상은 자동으로 영구 적용돼요.</p>${rows}`;
  }

  // ── 꾸미기 바 ──

  private BonusSummaryHtml(): string {
    const save = this.game.save;
    const Line = (kind: SpotKind, label: string) => {
      const b = GetBonuses(save, kind);
      const raw = SumBonuses(save, kind);
      const parts = (Object.keys(BONUS_INFO) as (keyof typeof BONUS_INFO)[]).map((type) => {
        const capped = raw[type] > b[type] + 1e-9;
        return `<span style="color:${BONUS_INFO[type].color}">${BONUS_INFO[type].label} +${Math.round(b[type] * 100)}%${capped ? '(최대)' : ''}</span>`;
      });
      return `<span class="bonus-line"><b>${label}</b> ${parts.join(' ')}</span>`;
    };
    return `${Line('fishing', '낚시')}${Line('gathering', '채집')}`;
  }

  private UpdateDecorBar(): void {
    const state = this.decor_state;
    if (!state?.active) {
      this.el_decor.classList.add('hidden');
      return;
    }
    this.el_decor.classList.remove('hidden');
    const save = this.game.save;
    const placing = state.placing;
    const selected = state.selected_uid ? save.placed_decorations.find((p) => p.uid === state.selected_uid) ?? null : null;
    const key = [
      DECOR_DEFS.map((d) => (save.gold >= d.cost ? 1 : 0)).join(''),
      JSON.stringify(save.decor_inventory),
      save.placed_decorations.length,
      placing ? `${placing.decor_id}:${placing.uid}:${placing.rotation}` : '-',
      selected ? `${selected.uid}:${selected.rotation}` : '-',
    ].join('|');
    if (key === this.decor_key) {
      return;
    }
    this.decor_key = key;

    let head = '';
    if (placing) {
      const def = DECOR_MAP[placing.decor_id];
      head = `
        <div class="decor-ctx">
          <img class="decor-ctx-img" src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false">
          <div class="decor-ctx-text"><b>${EscapeHtml(def.name)}</b> ${placing.uid ? '이동' : '배치'} 중<br><small>놓을 칸을 탭하세요 · 같은 칸을 한 번 더 탭하면 확정 (PC: R 회전 / Esc 취소)</small></div>
        </div>
        <div class="decor-btns">
          <button class="btn btn-plain" data-decor-action="rotate">${Img(UiIconUrl('rotate'))} 회전</button>
          <button class="btn btn-primary" data-decor-action="confirm">${Img(UiIconUrl('check'))} 확정</button>
          <button class="btn btn-plain" data-decor-action="cancel">${Img(UiIconUrl('cancel'))} 취소</button>
        </div>`;
    } else if (selected) {
      const def = DECOR_MAP[selected.decor_id];
      head = `
        <div class="decor-ctx">
          <img class="decor-ctx-img" src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false">
          <div class="decor-ctx-text"><b>${EscapeHtml(def.name)}</b><br><small>${DescribeBonus(def.bonus_type, def.bonus_value, def.bonus_target)}</small></div>
        </div>
        <div class="decor-btns">
          <button class="btn btn-plain" data-decor-action="move">${Img(UiIconUrl('move'))} 이동</button>
          <button class="btn btn-plain" data-decor-action="rotate">${Img(UiIconUrl('rotate'))} 회전</button>
          <button class="btn btn-plain" data-decor-action="retrieve">${Img(UiIconUrl('retrieve'))} 회수</button>
          <button class="icon-btn small" data-decor-action="cancel">✕</button>
        </div>`;
    } else {
      head = `
        <div class="decor-ctx">
          <div class="decor-ctx-text"><b>꾸미기 모드</b><br><small>아래에서 꾸미기를 고르거나, 배치된 꾸미기를 탭해 이동·회전·회수하세요</small></div>
        </div>
        <div class="decor-btns"><button class="btn btn-primary" data-decor-action="done">완료</button></div>`;
    }

    const cards = DECOR_DEFS.map((def) => {
      const owned = save.decor_inventory[def.id] ?? 0;
      const placed = save.placed_decorations.filter((p) => p.decor_id === def.id).length;
      const size = GetFootprintSize(def, 0);
      const active = placing?.decor_id === def.id && !placing.uid;
      const action = owned > 0
        ? `<button class="btn btn-auto-on" data-decor-place="${def.id}">${Img(UiIconUrl('storage'))} 배치 (${owned})</button>
           <button class="decor-sell" data-decor-sell="${def.id}" title="보관함의 1개를 판매">판매 +${FormatNumber(Math.floor(def.cost * DECOR_SELL_REFUND))}</button>`
        : `<button class="btn btn-buy" data-decor-buy="${def.id}" ${save.gold >= def.cost ? '' : 'disabled'}>${Img(UiIconUrl('coin'))} ${FormatNumber(def.cost)}</button>`;
      return `
        <div class="decor-card ${active ? 'active' : ''}" title="${EscapeHtml(def.desc)}">
          <div class="decor-thumb"><img src="${SpriteUrl(DecorSpriteId(def.id))}" alt="" draggable="false"></div>
          <div class="decor-name">${EscapeHtml(def.name)}</div>
          <div class="decor-meta"><span style="color:${BONUS_INFO[def.bonus_type].color}">${DescribeBonus(def.bonus_type, def.bonus_value, def.bonus_target)}</span><br>${size.w}×${size.h}칸${placed > 0 ? ` · 배치 ${placed}` : ''}</div>
          ${action}
        </div>`;
    }).join('');

    this.el_decor.innerHTML = `
      <div class="decor-head">${head}</div>
      <div class="decor-bonus">${this.BonusSummaryHtml()}</div>
      <div class="decor-list">${cards}</div>`;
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
    const key = [id, st.phase, st.unlocked, st.auto, usage.used, usage.total, affordable, st.pending_item_id].join('|');

    if (key !== this.card_key) {
      this.card_key = key;
      const helper = HELPER_NAME[def.helper];
      const kind_label = def.kind === 'fishing' ? '낚시 스팟' : '채집 스팟';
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
            ${Img(HelperIconUrl(def.helper))} ${st.auto ? `${helper.name} 도우미 일하는 중 (해제)` : `${helper.name} 도우미 배치`}
          </button>
          <div class="slot-info">자동 슬롯 ${usage.used}/${usage.total}${usage.total === 0 ? ' · 「동물 도우미」 업그레이드 필요' : ''}</div>`;
      }

      const pending = st.pending_item_id ? ITEM_MAP[st.pending_item_id] : null;
      const status_text = !st.unlocked
        ? '잠겨 있어요'
        : st.phase === 'COLLECTED' && pending
          ? `${Img(ItemIconUrl(pending.id))} ${EscapeHtml(pending.name)} — 탭해서 수령!`
          : st.phase === 'IDLE'
            ? '스팟을 탭하면 시작해요'
            : '탭하면 조금 더 빨라져요';

      this.el_card.innerHTML = `
        <div class="card-head">
          <span class="card-icon">${Img(UiIconUrl(def.kind === 'fishing' ? 'spot_fishing' : 'spot_gathering'))}</span>
          <div class="card-titles">
            <div class="card-title">${EscapeHtml(def.name)}</div>
            <div class="card-sub">${kind_label} · 1회 ${GetSpotDuration(def, save).toFixed(1)}초</div>
          </div>
          <button class="icon-btn small" data-action="close">✕</button>
        </div>
        <div class="card-status">
          <span class="phase phase-${st.unlocked ? st.phase.toLowerCase() : 'locked'}">${st.unlocked ? PHASE_LABEL[st.phase] : '잠김'}</span>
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
      bar.style.width = `${Math.round(GetSpotProgress(st, now) * 100)}%`;
    }
    if (remain) {
      remain.textContent = st.phase === 'WORKING' ? `${GetSpotRemainingSec(st, now).toFixed(1)}s` : '';
    }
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
      }).join(',') + `|${save.placed_decorations.length}|${this.game.GetCollection().found}`;
      if (key === this.drawer_key) {
        return;
      }
      this.drawer_key = key;
      this.el_drawer_title.innerHTML = `${Img(UiIconUrl('upgrade'))} 업그레이드`;
      const rows = UPGRADE_DEFS.map((d) => {
        const lv = save.upgrades[d.id] ?? 0;
        const maxed = lv >= d.max_level;
        const cost = GetUpgradeCost(d, lv);
        const effect = maxed
          ? `${DescribeUpgradeEffect(d.id, lv)} (최대)`
          : `${DescribeUpgradeEffect(d.id, lv)} → <b>${DescribeUpgradeEffect(d.id, lv + 1)}</b>`;
        return `
          <div class="up-row">
            <div class="up-icon">${Img(UpgradeIconUrl(d.id))}</div>
            <div class="up-info">
              <div class="up-name">${EscapeHtml(d.name)} <span class="lv">Lv.${lv}</span></div>
              <div class="up-desc">${EscapeHtml(d.desc)}</div>
              <div class="up-effect">${effect}</div>
            </div>
            <button class="btn btn-buy" data-upgrade="${d.id}" ${maxed || save.gold < cost ? 'disabled' : ''}>
              ${maxed ? 'MAX' : `${Img(UiIconUrl('coin'))} ${FormatNumber(cost)}`}
            </button>
          </div>`;
      }).join('');
      const usage = this.game.GetAutoUsage();
      const delay = GetAutoDelaySec(save);
      this.el_drawer_body.innerHTML = `
        ${rows}
        <div class="up-summary">
          가치 배율 ×${GetValueMul(save).toFixed(2)} ·
          자동 슬롯 ${usage.used}/${usage.total} ·
          자동 수령 ${Number.isFinite(delay) ? delay.toFixed(1) + '초' : '없음'}
        </div>
        <div class="up-summary">${Img(UiIconUrl('trophy'))} 꾸미기·도감 보너스<br>${this.BonusSummaryHtml()}</div>`;
    } else {
      const key = 'bag|' + ITEM_DEFS.map((i) => GetAlmanacEntry(save, i.id).count).join(',');
      if (key === this.drawer_key) {
        return;
      }
      this.drawer_key = key;
      const col = this.game.GetCollection();
      this.el_drawer_title.innerHTML = `${Img(UiIconUrl('bag'))} 가방 (${col.found}/${col.total})`;
      const Section = (category: 'fish' | 'gather', title: string, icon_name: string) => {
        const cells = ITEM_DEFS.filter((i) => i.category === category)
          .map((item) => {
            const count = GetAlmanacEntry(save, item.id).count;
            const found = IsDiscovered(save, item.id);
            const rarity = RARITY_INFO[item.rarity];
            return `
              <div class="bag-cell ${found ? '' : 'unknown'}" style="border-color:${rarity.color}" title="${found ? EscapeHtml(item.description) : '아직 만나지 못했어요'}">
                <div class="bag-icon">${Img(found ? ItemIconUrl(item.id) : UiIconUrl('unknown'))}</div>
                <div class="bag-name">${found ? EscapeHtml(item.name) : '???'}</div>
                <div class="bag-count">${found ? '×' + FormatNumber(count) : rarity.label}</div>
              </div>`;
          })
          .join('');
        return `<h3 class="bag-title">${Img(UiIconUrl(icon_name))} ${title}</h3><div class="bag-grid">${cells}</div>`;
      };
      this.el_drawer_body.innerHTML = `
        ${Section('fish', '어종', 'fish')}
        ${Section('gather', '채집물', 'leaf')}
        <p class="muted">획득물은 즉시 골드로 환산돼요. 자세한 정보와 수집 보상은 「도감」에서 볼 수 있어요.</p>`;
    }
  }
}
