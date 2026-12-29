/**
 * WAllie - REsponsive: Content Script
 * Adaptive single-column layout engine and custom wallpaper injector for WhatsApp Web.
 */

const BACK_BTN_CLASS = 'wa-back-button';
const COLLAPSED_HINT_ID = 'wa-collapsed-list-hint';
const WALLPAPER_STYLE_ID = 'wa-custom-wallpaper-style';
const LIST_RESIZE_HANDLE_ID = 'wa-list-resize-handle';
const DEFAULT_LIST_MIN_WIDTH = 260;
const DEFAULT_LIST_MAX_WIDTH = 640;

function extT(key, fallback) {
  try {
    const val = chrome?.i18n?.getMessage?.(key);
    return val || fallback;
  } catch {
    return fallback;
  }
}

const MULTILINGUAL_CLOSE_LABELS = [
  'Close', 'Cerrar', 'Fermer', 'Schließen', 'Fechar', 'Chiudi', 'Sluiten',
  'Закрыть', 'إغلاق', 'बंद करें', 'மூடு', '閉じる', '关闭', '닫기'
];
const MULTILINGUAL_BACK_LABELS = [
  'Back', 'Atrás', 'Volver', 'Retour', 'Zurück', 'Voltar', 'Indietro', 'Terug',
  'Назад', 'رجوع', 'पीछे', 'பின்னால்', '戻る', '返回', '뒤로'
];
const MULTILINGUAL_FULLSCREEN_LABELS = [
  'Full screen', 'Pantalla completa', 'Plein écran', 'Vollbild', 'Tela cheia',
  'Schermo intero', 'Volledig scherm', 'На весь экран', 'ملء الشاشة',
  'फ़ुल स्क्रीन', 'முழுத் திரை', '全画面', '全屏', '전체 화면'
];
const MULTILINGUAL_EMOJI_SEARCH_SEL = [
  'input[placeholder*="Search emoji" i]',
  'input[placeholder*="Buscar emoji" i]',
  'input[placeholder*="Rechercher un emoji" i]',
  'input[placeholder*="Emoji suchen" i]',
  'input[placeholder*="Pesquisar emoji" i]',
  'input[placeholder*="Cerca emoji" i]',
  'input[placeholder*="Emoji zoeken" i]',
  'input[placeholder*="Поиск эмодзи" i]',
  'input[placeholder*="بحث" i]',
  'input[placeholder*="इमोजी" i]',
  'input[placeholder*="絵文字" i]',
  'input[placeholder*="表情" i]',
  'input[placeholder*="이모티콘" i]'
].join(', ');
const MULTILINGUAL_CONTEXT_MENU_SEL = [
  '[data-testid="down-context"]',
  '[data-icon="down-context"]',
  '[data-testid="context-btn"]',
  '[aria-label*="context menu" i]',
  '[aria-label*="menú" i]',
  '[aria-label*="menu" i]',
  '[aria-label*="menü" i]',
  '[aria-label*="меню" i]',
  '[aria-label*="قائمة" i]'
].join(', ');
const BACK_OR_CLOSE_PANE_SEL = [
  'header .wa-back-button',
  'header [data-testid="back"]',
  'header [data-icon="back"]',
  'header [data-icon="arrow-back"]',
  '[data-icon="x"]',
  '[data-icon="x-alt"]',
  '[data-icon="ic-close"]',
  ...MULTILINGUAL_BACK_LABELS.flatMap((l) => [
    `header button[aria-label="${l}"]`,
    `[role="button"][aria-label="${l}"]`
  ]),
  ...MULTILINGUAL_CLOSE_LABELS.flatMap((l) => [
    `header button[aria-label="${l}"]`,
    `button[aria-label="${l}"]`,
    `[role="button"][aria-label="${l}"]`
  ])
].join(', ');
const DRAWER_RIGHT_CLOSE_SEL = [
  '[data-testid="drawer-right"] [data-icon="x"]',
  '[data-testid="drawer-right"] [data-icon="x-alt"]',
  '[data-testid="drawer-right"] [data-icon="ic-close"]',
  ...MULTILINGUAL_CLOSE_LABELS.map((l) => `[data-testid="drawer-right"] [aria-label="${l}"]`)
].join(', ');
const DRAWER_MIDDLE_CLOSE_SEL = [
  '[data-testid="drawer-middle"] [data-icon="x"]',
  '[data-testid="drawer-middle"] [data-icon="x-alt"]',
  '[data-testid="drawer-middle"] [data-icon="ic-close"]',
  ...MULTILINGUAL_CLOSE_LABELS.map((l) => `[data-testid="drawer-middle"] [aria-label="${l}"]`)
].join(', ');
const FULLSCREEN_TOGGLE_SEL = [
  '[data-testid*="full-screen"]',
  '[data-icon*="maximize"]',
  '[data-icon*="fullscreen"]',
  ...MULTILINGUAL_FULLSCREEN_LABELS.flatMap((l) => [
    `button[aria-label="${l}"]`,
    `[role="button"][aria-label="${l}"]`
  ])
].join(', ');
const CALLS_TAB_RE = /call|llamad|appel|anruf|chamad|chiamat|oproep|звон|اتصال|कॉल|அழைப்|通話|通话|통화/i;

let currentMode = 'auto';
let isPortraitActive = false;
let isLandscapeSidebarCollapsed = false;
let currentViewState = 'list';

let listCustomWidth = null;
let listMinWidth = DEFAULT_LIST_MIN_WIDTH;
let listMaxWidth = DEFAULT_LIST_MAX_WIDTH;
let listWidthLocked = false;
let isDraggingListResize = false;
let bottomNavBar = false;
let hideMetaAiButton = false;
let activeBottomNavItem = null;

function setPortraitViewState(view) {
  const previousState = currentViewState;
  currentViewState = view;
  if (isPortraitActive && document.documentElement) {
    const currentStateAttr = document.documentElement.getAttribute('data-portrait-view');
    document.documentElement.setAttribute('data-portrait-view', view);
    if (view === 'chat') {
      lockMainScreenScroll();
      injectBackButton();
      setTimeout(() => { injectBackButton(); updateBottomNavVisibility(); }, 50);
      setTimeout(() => { injectBackButton(); updateBottomNavVisibility(); }, 150);
      setTimeout(() => { injectBackButton(); updateBottomNavVisibility(); }, 300);
    }
    if (previousState !== view || currentStateAttr !== view) {
      window.dispatchEvent(new Event('resize'));
    }
    updateCollapsedListHint();
    updateBottomNavVisibility();
    setTimeout(() => { updateCollapsedListHint(); updateBottomNavVisibility(); }, 50);
  }
}

function hasOpenFullscreenDrawer() {
  const fs = document.querySelector('[data-testid="drawer-fullscreen"]');
  return !!(fs && fs.querySelector('header, button, [role="button"], img, video'));
}

function updateCollapsedListHint() {
  const existing = document.getElementById(COLLAPSED_HINT_ID);
  const isListCollapsed = isPortraitActive
    ? currentViewState === 'chat'
    : isLandscapeSidebarCollapsed;
  const shouldShow =
    isListCollapsed &&
    !hasOpenConversation() &&
    !hasOpenMiddleDrawerDetail() &&
    !hasOpenRightDrawer() &&
    !hasOpenFullscreenDrawer();

  if (!shouldShow) {
    if (existing) existing.remove();
    return;
  }

  const activeBtn = document.querySelector(
    '[data-testid="wa-web-main-screen"] > div > header[data-testid="chatlist-header"] button[aria-pressed="true"]'
  );
  if (!activeBtn) {
    if (existing) existing.remove();
    return;
  }

  const rect = activeBtn.getBoundingClientRect();
  if (!rect || rect.height === 0) {
    if (existing) existing.remove();
    return;
  }

  const rail = activeBtn.closest('header[data-testid="chatlist-header"]');
  const railRect = rail?.getBoundingClientRect();
  const leftPos = bottomNavBar
    ? Math.max(12, Math.min(window.innerWidth - 160, rect.left))
    : railRect && railRect.right > 0
      ? railRect.right + 10
      : 74;
  const topPos = bottomNavBar && railRect
    ? Math.max(24, railRect.top - 22)
    : rect.top + rect.height / 2;

  const mainScreen = document.querySelector('[data-testid="wa-web-main-screen"]');
  const container = mainScreen || document.body;

  const arrowSvg = bottomNavBar
    ? `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 5v14"></path>
        <path d="m19 12-7 7-7-7"></path>
      </svg>`
    : `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M19 12H5"></path>
        <path d="m12 19-7-7 7-7"></path>
      </svg>`;

  let hint = existing;
  const openListText = extT('contentClickToOpenList', 'Click to open list');
  if (!hint) {
    hint = document.createElement('button');
    hint.id = COLLAPSED_HINT_ID;
    hint.className = 'wa-collapsed-list-hint';
    hint.type = 'button';
    hint.setAttribute('aria-label', openListText);
    hint.innerHTML = `${arrowSvg}<span></span>`;
    const labelEl = hint.querySelector('span');
    if (labelEl) labelEl.textContent = openListText;
    hint.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isPortraitActive) {
        setPortraitViewState('list');
      } else {
        isLandscapeSidebarCollapsed = false;
        updateLandscapeSidebar();
      }
    });
    container?.appendChild(hint);
  } else {
    const existingSvg = hint.querySelector('svg');
    if (existingSvg) {
      const nextMode = bottomNavBar ? 'down' : 'left';
      if (hint.getAttribute('data-arrow-dir') !== nextMode) {
        hint.innerHTML = `${arrowSvg}<span></span>`;
        const labelEl = hint.querySelector('span');
        if (labelEl) labelEl.textContent = openListText;
      }
    }
    if (container && hint.parentElement !== container) {
      container.appendChild(hint);
    }
  }
  hint.setAttribute('data-arrow-dir', bottomNavBar ? 'down' : 'left');

  hint.style.left = `${Math.round(leftPos)}px`;
  hint.style.top = `${Math.round(topPos)}px`;
}

function isChatsCommunitiesOrChannelsTab() {
  const tab = getActiveTabLabel();
  return tab.includes('chat') || tab.includes('communit') || tab.includes('channel');
}

function updateLandscapeControls() {
  if (isPortraitActive || !isLandscapeSidebarCollapsed) {
    document.getElementById(COLLAPSED_HINT_ID)?.remove();
    document.documentElement?.removeAttribute('data-wallie-landscape-back');
    updateBottomNavVisibility();
    return;
  }
  updateCollapsedListHint();
  if (hasOpenConversation() && isChatsCommunitiesOrChannelsTab()) {
    document.documentElement?.setAttribute('data-wallie-landscape-back', 'true');
    injectBackButton();
  } else {
    document.documentElement?.removeAttribute('data-wallie-landscape-back');
  }
  updateBottomNavVisibility();
}

function updateLandscapeSidebar() {
  if (!document.documentElement) return;
  if (!isPortraitActive && isLandscapeSidebarCollapsed) {
    document.documentElement.setAttribute('data-wallie-sidebar-collapsed', 'true');
  } else {
    document.documentElement.removeAttribute('data-wallie-sidebar-collapsed');
  }
  updateLandscapeControls();
  updateListResizeHandle();
  setTimeout(updateLandscapeControls, 50);
  setTimeout(updateListResizeHandle, 50);
  window.dispatchEvent(new Event('resize'));
}

function clampListWidth(width, railOffset = 64) {
  const minW = Math.max(180, Number(listMinWidth) || DEFAULT_LIST_MIN_WIDTH);
  const maxW = Math.max(minW, Number(listMaxWidth) || DEFAULT_LIST_MAX_WIDTH);
  const viewportCap = Math.max(minW, window.innerWidth - railOffset - 260);
  const effectiveMax = Math.min(maxW, viewportCap);
  return Math.round(Math.min(effectiveMax, Math.max(minW, width)));
}

function getActiveListPaneElement() {
  const drawerLeft = document.querySelector('[data-testid="drawer-left"]');
  if (drawerLeft && drawerLeft.querySelector('header')) {
    const r = drawerLeft.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) return drawerLeft;
  }
  const c3 = document.querySelector(
    '[data-testid="wa-web-main-screen"] > div > div:has(> [data-testid="drawer-left"]) + div'
  );
  if (c3) {
    const r = c3.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) return c3;
  }
  return null;
}

function applyListWidthSettings() {
  const root = document.documentElement;
  if (!root) return;

  if (listWidthLocked) {
    root.setAttribute('data-wallie-list-locked', 'true');
  } else {
    root.removeAttribute('data-wallie-list-locked');
  }

  if (typeof listCustomWidth === 'number' && listCustomWidth > 0) {
    const activePane = getActiveListPaneElement();
    const railOffset = activePane ? activePane.getBoundingClientRect().left : 64;
    const clamped = clampListWidth(listCustomWidth, railOffset);
    root.setAttribute('data-wallie-custom-list-width', 'true');
    root.style.setProperty('--wallie-list-width', `${clamped}px`);
  } else {
    root.removeAttribute('data-wallie-custom-list-width');
    root.style.removeProperty('--wallie-list-width');
  }

  updateListResizeHandle();
}

function updateListResizeHandle() {
  const root = document.documentElement;
  if (!root) return;

  if (hasOpenFullscreenDrawer()) {
    root.setAttribute('data-wallie-fullscreen-drawer', 'true');
  } else {
    root.removeAttribute('data-wallie-fullscreen-drawer');
  }

  syncBottomNavWidth();

  let handle = document.getElementById(LIST_RESIZE_HANDLE_ID);
  const shouldShow =
    !isPortraitActive &&
    !isLandscapeSidebarCollapsed &&
    !listWidthLocked &&
    !hasOpenFullscreenDrawer();

  if (!shouldShow) {
    if (handle) handle.style.display = 'none';
    return;
  }

  const listPane = getActiveListPaneElement();
  if (!listPane) {
    if (handle) handle.style.display = 'none';
    return;
  }

  const rect = listPane.getBoundingClientRect();
  if (!rect || rect.width <= 0) {
    if (handle) handle.style.display = 'none';
    return;
  }

  const container =
    document.querySelector('[data-testid="wa-web-main-screen"] > div') ||
    document.querySelector('.app-wrapper-web') ||
    document.body ||
    document.documentElement;

  if (!handle) {
    handle = document.createElement('div');
    handle.id = LIST_RESIZE_HANDLE_ID;
    handle.className = 'wa-list-resize-handle';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', extT('contentResizePane', 'Resize chat list pane'));
    container?.appendChild(handle);
    attachListResizeHandleListeners(handle);
  } else if (container && handle.parentElement !== container) {
    container.appendChild(handle);
  }

  const containerLeft = container?.getBoundingClientRect?.().left || 0;
  handle.style.display = 'block';
  handle.style.left = `${Math.round(rect.right - containerLeft)}px`;
  syncBottomNavWidth(rect.width);
}

function syncBottomNavWidth(explicitWidth) {
  const root = document.documentElement;
  if (!root) return;
  if (!bottomNavBar || isPortraitActive) {
    root.style.removeProperty('--wallie-bottom-nav-width');
    return;
  }
  let width = explicitWidth;
  if (!(typeof width === 'number' && width > 0)) {
    const listPane = getActiveListPaneElement();
    if (listPane) {
      width = listPane.getBoundingClientRect().width;
    } else if (typeof listCustomWidth === 'number' && listCustomWidth > 0) {
      width = listCustomWidth;
    }
  }
  if (typeof width === 'number' && width > 0) {
    root.style.setProperty('--wallie-bottom-nav-width', `${Math.round(width)}px`);
  }
}

function getNavbarScrollContainer() {
  const rail = document.querySelector(
    '[data-testid="wa-web-main-screen"] > div > header[data-testid="chatlist-header"]'
  );
  if (!rail) return { rail: null, scroller: null };
  return { rail, scroller: rail.firstElementChild };
}

function updateBottomNavScrollButtons() {
  const { rail, scroller } = getNavbarScrollContainer();
  if (!rail || !scroller) return;

  let leftBtn = rail.querySelector('.wa-bottom-nav-scroll-left');
  let rightBtn = rail.querySelector('.wa-bottom-nav-scroll-right');

  if (!bottomNavBar) {
    document.documentElement?.removeAttribute('data-wallie-bottom-nav-crowded');
    if (leftBtn) leftBtn.classList.remove('is-visible');
    if (rightBtn) rightBtn.classList.remove('is-visible');
    return;
  }

  if (!rail.__waBottomNavBound) {
    rail.__waBottomNavBound = true;
    scroller.addEventListener('scroll', updateBottomNavScrollButtons, { passive: true });
    rail.addEventListener('pointerover', (e) => {
      const item = e.target?.closest?.('[data-navbar-item="true"]');
      if (item) {
        activeBottomNavItem = item;
        repositionBottomNavTooltips();
      }
    });
    rail.addEventListener('pointerout', (e) => {
      const item = e.target?.closest?.('[data-navbar-item="true"]');
      if (item && !item.contains(e.relatedTarget)) {
        if (activeBottomNavItem === item) activeBottomNavItem = null;
      }
    });
    rail.addEventListener('focusin', (e) => {
      const item = e.target?.closest?.('[data-navbar-item="true"]');
      if (item) {
        activeBottomNavItem = item;
        repositionBottomNavTooltips();
      }
    });
    rail.addEventListener('focusout', (e) => {
      const item = e.target?.closest?.('[data-navbar-item="true"]');
      if (item && !item.contains(e.relatedTarget)) {
        if (activeBottomNavItem === item) activeBottomNavItem = null;
      }
    });
    rail.addEventListener('keydown', (e) => {
      if (!bottomNavBar) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') {
        return;
      }
      const items = Array.from(rail.querySelectorAll('[data-navbar-item="true"]'));
      if (items.length === 0) return;
      const currentIdx = items.indexOf(document.activeElement);
      if (currentIdx === -1) return;

      e.preventDefault();
      e.stopPropagation();
      let nextIdx = currentIdx;
      if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % items.length;
      else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + items.length) % items.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;

      const targetItem = items[nextIdx];
      targetItem.focus();
      targetItem.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    });
  }

  const createScrollBtn = (dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wa-bottom-nav-scroll-btn wa-bottom-nav-scroll-${dir}`;
    btn.setAttribute(
      'aria-label',
      dir === 'left'
        ? extT('contentScrollBarLeft', 'Scroll navigation bar left')
        : extT('contentScrollBarRight', 'Scroll navigation bar right')
    );
    btn.setAttribute(
      'title',
      dir === 'left'
        ? extT('contentScrollLeft', 'Scroll left')
        : extT('contentScrollRight', 'Scroll right')
    );
    btn.innerHTML =
      dir === 'left'
        ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>'
        : '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const instant = document.documentElement?.getAttribute('data-wallie-no-animations') === 'true';
      scroller.scrollBy({
        left: dir === 'left' ? -140 : 140,
        behavior: instant ? 'auto' : 'smooth'
      });
    });
    rail.appendChild(btn);
    return btn;
  };

  if (!leftBtn) leftBtn = createScrollBtn('left');
  if (!rightBtn) rightBtn = createScrollBtn('right');

  const visibleItems = Array.from(rail.querySelectorAll('[data-navbar-item="true"]')).filter(
    (el) => el.getBoundingClientRect().width > 0
  );
  const totalItemsWidth = visibleItems.reduce(
    (sum, el) => sum + el.getBoundingClientRect().width,
    0
  );
  const isCrowded =
    scroller.clientWidth > 0 &&
    scroller.scrollWidth > scroller.clientWidth + 4 &&
    totalItemsWidth > scroller.clientWidth - 4;
  const canScrollLeft = isCrowded && scroller.scrollLeft > 1;
  const canScrollRight =
    isCrowded && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;

  if (isCrowded) {
    document.documentElement?.setAttribute('data-wallie-bottom-nav-crowded', 'true');
  } else {
    document.documentElement?.removeAttribute('data-wallie-bottom-nav-crowded');
  }

  leftBtn.classList.toggle('is-visible', canScrollLeft);
  rightBtn.classList.toggle('is-visible', canScrollRight);
}

function scheduleBottomNavScrollUpdate() {
  requestAnimationFrame(() => {
    updateBottomNavScrollButtons();
  });
}

function repositionBottomNavTooltips() {
  const tooltips = document.querySelectorAll('[role="tooltip"]');
  if (tooltips.length === 0) return;

  if (!bottomNavBar) {
    for (const tt of tooltips) {
      const container = tt.closest('.xu96u03, [style*="position: fixed"]');
      if (container?.hasAttribute('data-wallie-bottom-tooltip')) {
        container.removeAttribute('data-wallie-bottom-tooltip');
        container.style.removeProperty('--wa-tt-x');
        container.style.removeProperty('--wa-tt-y');
      }
    }
    return;
  }

  const rail = document.querySelector(
    '[data-testid="wa-web-main-screen"] > div > header[data-testid="chatlist-header"]'
  );
  if (!rail) return;
  const railRect = rail.getBoundingClientRect();

  for (const tt of tooltips) {
    const container = tt.closest('.xu96u03, [style*="position: fixed"]');
    if (!container) continue;

    // Only reposition tooltips that belong to the bottom navigation bar buttons
    let targetBtn = activeBottomNavItem;
    if (!targetBtn) {
      const tr = container.getBoundingClientRect();
      if (tr.bottom >= railRect.top - 12 && tr.top <= railRect.bottom + 12) {
        const items = Array.from(rail.querySelectorAll('[data-navbar-item="true"]'));
        targetBtn =
          items.find((btn) => {
            const br = btn.getBoundingClientRect();
            return br.width > 0 && Math.abs(br.right - tr.left) <= 28;
          }) || null;
      }
    }

    if (!targetBtn) {
      if (container.hasAttribute('data-wallie-bottom-tooltip')) {
        container.removeAttribute('data-wallie-bottom-tooltip');
        container.style.removeProperty('--wa-tt-x');
        container.style.removeProperty('--wa-tt-y');
      }
      continue;
    }

    const br = targetBtn.getBoundingClientRect();
    const tr = container.getBoundingClientRect();
    if (br.width <= 0 || tr.width <= 0) continue;

    const x = Math.round(
      Math.max(6, Math.min(window.innerWidth - tr.width - 6, br.left + br.width / 2 - tr.width / 2))
    );
    const y = Math.round(Math.max(6, br.top - tr.height - 8));

    container.setAttribute('data-wallie-bottom-tooltip', 'true');
    container.style.setProperty('--wa-tt-x', `${x}px`);
    container.style.setProperty('--wa-tt-y', `${y}px`);
  }
}

// TEMPORARY WORKAROUND for upstream WhatsApp Web bug:
// WAWebWrapperMessageDropdownMenuLoadable mounts BaseContextualLayer before
// the menu items finish lazy-loading, so BaseContextualLayer locks
// position="below" against a tiny initial height and its ResizeObserver only
// repositions without re-running autoflip. BaseMenu also applies
// Math.max(availableHeight, 360), preventing scroll clamping. The reaction
// strip can also get stranded over the menu when the menu resizes/flips after
// whenMenuPositionSettles() fires.
const WA_MENU_VIEWPORT_MARGIN = 8;
const WA_MENU_REACTION_GAP = 4;
let contextMenuFixRaf = null;
let contextMenuResizeObserver = null;
const observedContextMenuEls = new WeakSet();

function parseTranslatePx(transformStr) {
  if (!transformStr) return null;
  const pxMatch = transformStr.match(/translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/);
  if (!pxMatch) return null;
  const x = parseFloat(pxMatch[1]);
  const y = parseFloat(pxMatch[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const pctMatch = transformStr.match(
    /translate\(\s*(-?[\d.]+px)\s*,\s*(-?[\d.]+px)\s*\)\s*translate\(\s*([^,)]+)\s*,\s*([^)]+)\s*\)/
  );
  return {
    x,
    y,
    tx: pctMatch ? pctMatch[3].trim() : '0',
    ty: pctMatch ? pctMatch[4].trim() : '0'
  };
}

function getOpenReactionTrayWrapper() {
  const dialogs = document.querySelectorAll('.app-wrapper-web > span > div [role="dialog"]');
  for (const dialog of dialogs) {
    if (!dialog.querySelector('[role="menu"]')) continue;
    const wrapper = dialog.closest('.app-wrapper-web > span > div');
    if (!wrapper || wrapper.hasAttribute('data-menu-content')) continue;
    if (wrapper.querySelector(`[data-menu-content="true"], ${MULTILINGUAL_EMOJI_SEARCH_SEL}`)) {
      continue;
    }
    if (getComputedStyle(wrapper).position !== 'absolute') continue;
    const r = wrapper.getBoundingClientRect();
    if (r.width >= 120 && r.width <= 450 && r.height >= 28 && r.height <= 80) {
      return wrapper;
    }
  }
  return null;
}

function repositionReactionTrayAroundMenu(menuContentEl, menuWasMoved, isMenuAbove) {
  const tray = getOpenReactionTrayWrapper();
  if (!tray || !menuContentEl) return;

  const menuRect = menuContentEl.getBoundingClientRect();
  const trayRect = tray.getBoundingClientRect();
  if (menuRect.width <= 0 || menuRect.height <= 0 || trayRect.height <= 0) return;

  const overlapsX = trayRect.left < menuRect.right + 8 && trayRect.right > menuRect.left - 8;
  if (!overlapsX) return;

  const vh = window.innerHeight;
  const minTop = WA_MENU_VIEWPORT_MARGIN;
  const maxBottom = vh - WA_MENU_VIEWPORT_MARGIN;

  const fitsAbove = menuRect.top - WA_MENU_REACTION_GAP - trayRect.height >= minTop;
  const fitsBelow = menuRect.bottom + WA_MENU_REACTION_GAP + trayRect.height <= maxBottom;

  // Keep the reaction strip on the cursor side of the menu:
  // - menu above cursor -> prefer strip below menu
  // - menu below cursor -> prefer strip above menu
  const placeBelow = isMenuAbove ? (fitsBelow || !fitsAbove) : (!fitsAbove && fitsBelow);
  const placeAbove = !placeBelow && fitsAbove;

  const overlapsY =
    trayRect.top < menuRect.bottom + 2 && trayRect.bottom > menuRect.top - 2;
  const isCurrentlyBelow = trayRect.top >= menuRect.bottom - 2;
  const isCurrentlyAbove = trayRect.bottom <= menuRect.top + 2;

  if (placeBelow && fitsBelow) {
    const targetTop = Math.round(menuRect.bottom + WA_MENU_REACTION_GAP);
    if (!menuWasMoved && !overlapsY && isCurrentlyBelow && Math.abs(trayRect.top - targetTop) <= 1) {
      return;
    }
    tray.style.top = `${targetTop}px`;
    tray.style.bottom = 'auto';
    tray.style.transformOrigin = 'center top';
    tray.setAttribute('data-wallie-reaction-repositioned', 'below');
  } else if (placeAbove) {
    const targetBottom = Math.round(vh - (menuRect.top - WA_MENU_REACTION_GAP));
    const currentBottom = vh - trayRect.bottom;
    if (!menuWasMoved && !overlapsY && isCurrentlyAbove && Math.abs(currentBottom - targetBottom) <= 1) {
      return;
    }
    tray.style.bottom = `${targetBottom}px`;
    tray.style.top = 'auto';
    tray.style.transformOrigin = 'center bottom';
    tray.setAttribute('data-wallie-reaction-repositioned', 'above');
  }
}

function ensureContextMenuResizeObserver() {
  if (contextMenuResizeObserver || typeof ResizeObserver !== 'function') return contextMenuResizeObserver;
  contextMenuResizeObserver = new ResizeObserver(() => {
    scheduleContextMenuPositionFix();
  });
  return contextMenuResizeObserver;
}

function fixOverflowingContextMenus() {
  const menuContents = document.querySelectorAll('div.xu96u03 [data-menu-content="true"]');
  if (menuContents.length === 0) return;

  const vh = window.innerHeight;
  const minTop = WA_MENU_VIEWPORT_MARGIN;
  const maxBottom = vh - WA_MENU_VIEWPORT_MARGIN;
  const ro = ensureContextMenuResizeObserver();

  for (const menuContent of menuContents) {
    const popup = menuContent.closest('div.xu96u03');
    if (!popup || popup.querySelector('[role="tooltip"]')) continue;
    if (!menuContent.querySelector('[role="menu"]')) continue;
    if (getComputedStyle(popup).position !== 'fixed') continue;

    if (ro && !observedContextMenuEls.has(menuContent)) {
      observedContextMenuEls.add(menuContent);
      ro.observe(menuContent);
    }

    const rect = popup.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    const scrollArea = menuContent.querySelector('[role="menu"] div[style*="max-height"]');
    const parsed = parseTranslatePx(popup.style.transform);
    let menuWasMoved = false;
    let isMenuAbove = !!(parsed && parsed.ty === '-100%');

    if (rect.bottom > maxBottom && parsed) {
      const anchorY = isMenuAbove
        ? parsed.y
        : parseFloat(popup.dataset.wallieMenuAnchorY || String(parsed.y));

      if (!isMenuAbove && !popup.dataset.wallieMenuAnchorY) {
        popup.dataset.wallieMenuAnchorY = String(parsed.y);
      }

      if (!isMenuAbove && anchorY - rect.height >= minTop) {
        popup.style.transform = `translate(${Math.round(parsed.x)}px, ${Math.round(anchorY)}px) translate(${parsed.tx}, -100%)`;
        popup.setAttribute('data-wallie-menu-flipped', 'above');
        menuWasMoved = true;
        isMenuAbove = true;
      } else {
        const spaceAbove = anchorY - minTop;
        const spaceBelow = maxBottom - anchorY;
        const flipAbove = spaceAbove > spaceBelow;
        const available = flipAbove ? spaceAbove : spaceBelow;

        if (flipAbove) {
          popup.style.transform = `translate(${Math.round(parsed.x)}px, ${Math.round(anchorY)}px) translate(${parsed.tx}, -100%)`;
          popup.setAttribute('data-wallie-menu-flipped', 'above-clamped');
          isMenuAbove = true;
        } else {
          popup.style.transform = `translate(${Math.round(parsed.x)}px, ${Math.round(Math.min(anchorY, maxBottom - rect.height))}px) translate(${parsed.tx}, 0)`;
          popup.setAttribute('data-wallie-menu-flipped', 'below-clamped');
          isMenuAbove = false;
        }
        menuWasMoved = true;

        if (scrollArea && available > 0) {
          scrollArea.style.maxHeight = `${Math.max(120, Math.floor(available - 18))}px`;
        }
      }
    } else if (rect.top < minTop && parsed) {
      const clampedY = Math.round(minTop);
      popup.style.transform = `translate(${Math.round(parsed.x)}px, ${clampedY}px) translate(${parsed.tx}, 0)`;
      popup.setAttribute('data-wallie-menu-flipped', 'top-clamped');
      menuWasMoved = true;
      isMenuAbove = false;

      if (scrollArea && rect.height > maxBottom - minTop) {
        scrollArea.style.maxHeight = `${Math.max(120, Math.floor(maxBottom - minTop - 18))}px`;
      }
    }

    repositionReactionTrayAroundMenu(menuContent, menuWasMoved, isMenuAbove);
  }
}

function scheduleContextMenuPositionFix() {
  if (contextMenuFixRaf !== null) return;
  contextMenuFixRaf = requestAnimationFrame(() => {
    contextMenuFixRaf = null;
    fixOverflowingContextMenus();
  });
}

function isElementVisible(el) {
  if (!el) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function getActiveRightPaneForBottomNavHide() {
  if (hasOpenFullscreenDrawer()) {
    return document.querySelector('[data-testid="drawer-fullscreen"]');
  }
  if (hasOpenRightDrawer()) {
    return document.querySelector('[data-testid="drawer-right"]');
  }
  if (hasOpenMiddleDrawerDetail()) {
    return document.querySelector('[data-testid="drawer-middle"]');
  }
  if (hasOpenConversation()) {
    return document.querySelector('#main');
  }
  return null;
}

function hasVisibleBackOrCloseInPane(pane) {
  if (!pane) return false;
  const candidates = pane.querySelectorAll(BACK_OR_CLOSE_PANE_SEL);
  for (const btn of candidates) {
    if (isElementVisible(btn)) return true;
  }
  return false;
}

function updateBottomNavVisibility() {
  const root = document.documentElement;
  if (!root) return;

  if (!bottomNavBar) {
    root.removeAttribute('data-wallie-hide-bottom-nav');
    return;
  }

  const inPortraitRightPane =
    isPortraitActive && (currentViewState === 'chat' || currentViewState === 'info');
  const inLandscapeCollapsed = !isPortraitActive && isLandscapeSidebarCollapsed;

  let shouldHide = false;
  if (inPortraitRightPane || inLandscapeCollapsed) {
    const activePane = getActiveRightPaneForBottomNavHide();
    if (activePane && hasVisibleBackOrCloseInPane(activePane)) {
      shouldHide = true;
    }
  }

  if (shouldHide) {
    root.setAttribute('data-wallie-hide-bottom-nav', 'true');
  } else {
    root.removeAttribute('data-wallie-hide-bottom-nav');
  }
}

function applyBottomNavBar(enabled) {
  bottomNavBar = !!enabled;
  const root = document.documentElement;
  if (root) {
    if (bottomNavBar) {
      root.setAttribute('data-wallie-bottom-nav', 'true');
    } else {
      root.removeAttribute('data-wallie-bottom-nav');
    }
  }
  syncBottomNavWidth();
  updateBottomNavVisibility();
  updateBottomNavScrollButtons();
  scheduleBottomNavScrollUpdate();
  updateCollapsedListHint();
  requestAnimationFrame(() => {
    updateCollapsedListHint();
  });
  applyListWidthSettings();
  window.dispatchEvent(new Event('resize'));
}

function applyHideMetaAiButton(hidden) {
  hideMetaAiButton = !!hidden;
  const root = document.documentElement;
  if (root) {
    if (hideMetaAiButton) {
      root.setAttribute('data-wallie-hide-meta-ai', 'true');
    } else {
      root.removeAttribute('data-wallie-hide-meta-ai');
    }
  }
  updateBottomNavScrollButtons();
  scheduleBottomNavScrollUpdate();
}

function attachListResizeHandleListeners(handle) {
  let activeLeft = 64;
  let pendingWidth = null;
  let rafId = null;

  const flushWidth = () => {
    rafId = null;
    if (pendingWidth === null) return;
    document.documentElement?.setAttribute('data-wallie-custom-list-width', 'true');
    document.documentElement?.style.setProperty('--wallie-list-width', `${pendingWidth}px`);
    const listPane = getActiveListPaneElement();
    if (listPane) {
      const w = listPane.getBoundingClientRect().width;
      const containerLeft = handle.parentElement?.getBoundingClientRect?.().left || 0;
      handle.style.left = `${Math.round(listPane.getBoundingClientRect().right - containerLeft)}px`;
      syncBottomNavWidth(w);
      updateBottomNavScrollButtons();
    }
  };

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || listWidthLocked || isPortraitActive || isLandscapeSidebarCollapsed) return;
    const listPane = getActiveListPaneElement();
    if (!listPane) return;

    e.preventDefault();
    e.stopPropagation();

    activeLeft = listPane.getBoundingClientRect().left;
    isDraggingListResize = true;
    handle.classList.add('is-dragging');
    document.documentElement?.setAttribute('data-wallie-resizing-list', 'true');
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {}

    const onPointerMove = (moveEvent) => {
      if (!isDraggingListResize) return;
      const rawWidth = moveEvent.clientX - activeLeft;
      pendingWidth = clampListWidth(rawWidth, activeLeft);
      if (rafId === null) {
        rafId = requestAnimationFrame(flushWidth);
      }
    };

    const finishDrag = (endEvent) => {
      if (!isDraggingListResize) return;
      isDraggingListResize = false;
      handle.classList.remove('is-dragging');
      document.documentElement?.removeAttribute('data-wallie-resizing-list');
      try {
        handle.releasePointerCapture(endEvent.pointerId);
      } catch {}

      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', finishDrag, true);
      window.removeEventListener('pointercancel', finishDrag, true);

      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (pendingWidth !== null) {
        listCustomWidth = pendingWidth;
        flushWidth();
        pendingWidth = null;
        try {
          chrome.storage?.local?.set?.({ listCustomWidth });
        } catch {}
        window.dispatchEvent(new Event('resize'));
      }
    };

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', finishDrag, true);
    window.addEventListener('pointercancel', finishDrag, true);
  });
}

function hasOpenConversation() {
  return !!document.querySelector('#main');
}

function hasOpenMiddleDrawerDetail() {
  const dm = document.querySelector('[data-testid="drawer-middle"]');
  return !!(dm && dm.querySelector('header'));
}

function hasOpenRightDrawer() {
  const drawerRight = document.querySelector('[data-testid="drawer-right"]');
  const isThreeColumns = document
    .querySelector('[data-testid="wa-web-main-screen"] > div')
    ?.classList.contains('three');
  return !!(
    isThreeColumns &&
    drawerRight &&
    (drawerRight.clientWidth > 10 || drawerRight.querySelector('header'))
  );
}

function updatePortraitState() {
  if (!document.documentElement) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', updatePortraitState, { once: true });
    }
    return;
  }

  let shouldBePortrait = false;
  if (currentMode === 'disabled') {
    shouldBePortrait = false;
  } else if (currentMode === 'portrait') {
    shouldBePortrait = true;
  } else {
    const w = window.innerWidth;
    const h = window.innerHeight;
    shouldBePortrait = w <= 900 || w < h;
  }

  if (isPortraitActive !== shouldBePortrait) {
    isPortraitActive = shouldBePortrait;
    if (isPortraitActive) {
      if (hasOpenRightDrawer()) {
        currentViewState = 'info';
      } else if (hasOpenConversation() || hasOpenMiddleDrawerDetail()) {
        currentViewState = 'chat';
      } else {
        currentViewState = 'list';
      }
      document.documentElement.setAttribute('data-wallie-portrait', 'true');
      document.documentElement.setAttribute('data-portrait-view', currentViewState);
      document.documentElement.removeAttribute('data-wallie-sidebar-collapsed');
      document.documentElement.removeAttribute('data-wallie-landscape-back');
      lockMainScreenScroll();
      updateCollapsedListHint();
      setTimeout(updateCollapsedListHint, 50);
      if (currentViewState === 'chat') {
        injectBackButton();
        setTimeout(injectBackButton, 50);
        setTimeout(injectBackButton, 150);
      }
    } else {
      document.documentElement.removeAttribute('data-wallie-portrait');
      document.documentElement.removeAttribute('data-portrait-view');
      updateLandscapeSidebar();
    }
    updateBottomNavVisibility();
    window.dispatchEvent(new Event('resize'));
  }
}

function lockMainScreenScroll() {
  const container = document.querySelector('[data-testid="wa-web-main-screen"] > div');
  if (!container) return;
  if (!container.__waScrollLocked) {
    container.__waScrollLocked = true;
    const origDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollLeft');
    if (origDescriptor) {
      Object.defineProperty(container, 'scrollLeft', {
        get() {
          return origDescriptor.get ? origDescriptor.get.call(this) : 0;
        },
        set(val) {
          if (isPortraitActive) {
            if (origDescriptor.set) origDescriptor.set.call(this, 0);
            return;
          }
          if (origDescriptor.set) origDescriptor.set.call(this, val);
        },
        configurable: true
      });
    }

    const origScrollTo = container.scrollTo;
    if (origScrollTo) {
      container.scrollTo = function (optionsOrX, _y) {
        if (isPortraitActive) {
          if (typeof optionsOrX === 'object' && optionsOrX !== null) {
            optionsOrX = { ...optionsOrX, left: 0 };
          } else {
            optionsOrX = 0;
          }
        }
        return origScrollTo.apply(this, arguments);
      };
    }

    container.addEventListener(
      'scroll',
      () => {
        if (isPortraitActive && container.scrollLeft !== 0) {
          if (origDescriptor?.set) origDescriptor.set.call(container, 0);
          else container.scrollLeft = 0;
        }
      },
      { passive: false }
    );
  }
  if (isPortraitActive && container.scrollLeft !== 0) {
    container.scrollLeft = 0;
  }
}

function createBackButton() {
  const btn = document.createElement('button');
  btn.className = `${BACK_BTN_CLASS} html-button`;
  btn.setAttribute('type', 'button');
  const backLabel = extT('contentBack', 'Back');
  btn.setAttribute('aria-label', backLabel);
  btn.setAttribute('title', backLabel);
  btn.innerHTML = `
    <span aria-hidden="true">
      <svg viewBox="0 0 24 24" height="24" width="24" preserveAspectRatio="xMidYMid meet" fill="currentColor">
        <title>ic-arrow-back</title>
        <path fill="currentColor" d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"></path>
      </svg>
    </span>
  `;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPortraitActive) {
      setPortraitViewState('list');
    } else if (isLandscapeSidebarCollapsed) {
      isLandscapeSidebarCollapsed = false;
      updateLandscapeSidebar();
    }
  });
  return btn;
}

function injectBackButton() {
  const header = document.querySelector('#main header');
  if (!header) return;
  const existingBtn = header.querySelector(`.${BACK_BTN_CLASS}`);
  if (!existingBtn) {
    const backBtn = createBackButton();
    header.insertBefore(backBtn, header.firstChild);
  } else if (existingBtn.parentElement !== header) {
    header.insertBefore(existingBtn, header.firstChild);
  }
}

function getActiveTabLabel() {
  const activeBtn = document.querySelector(
    '[data-testid="wa-web-main-screen"] > div > header button[aria-pressed="true"]'
  );
  if (activeBtn?.querySelector('[data-icon*="call"], [data-testid*="call"]')) {
    return 'calls';
  }
  return activeBtn?.getAttribute('aria-label')?.toLowerCase() || 'chats';
}

function applyCustomWallpaper(wallpaperData) {
  let styleEl = document.getElementById(WALLPAPER_STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = WALLPAPER_STYLE_ID;
    (document.head || document.documentElement)?.appendChild(styleEl);
  }
  if (wallpaperData && wallpaperData.trim()) {
    styleEl.textContent = `
      #main {
        background-image: url(${JSON.stringify(wallpaperData.trim())}) !important;
        background-size: cover !important;
        background-position: center center !important;
        background-repeat: no-repeat !important;
      }
    `;
  } else {
    styleEl.textContent = '';
  }
}

function setupEventListeners() {
  const handleChatListItemInteraction = (target, isMouseDown, event) => {
    const chatListItem = target.closest(
      '#side [role="row"], #side [data-testid^="list-item-"], #side [role="listitem"]'
    );
    if (!chatListItem) return false;

    if (
      !!target.closest(
        `${MULTILINGUAL_CONTEXT_MENU_SEL}, input[type="checkbox"], [role="checkbox"], [data-testid="select-checkbox"]`
      )
    ) {
      return true;
    }

    if (
      !target.closest(
        '[data-testid="cell-frame-container"], [data-testid="cell-frame-title"], [data-testid="cell-frame-primary-detail"], [data-testid="cell-frame-secondary"]'
      ) &&
      isMouseDown &&
      !event.__waForwarded
    ) {
      const targetCell = chatListItem.querySelector('[data-testid="cell-frame-container"]');
      if (targetCell) {
        const syntheticMousedown = new MouseEvent('mousedown', {
          bubbles: true,
          cancelable: true,
          view: window,
          button: 0,
          buttons: 1
        });
        syntheticMousedown.__waForwarded = true;
        targetCell.dispatchEvent(syntheticMousedown);
      }
    }

    if (isPortraitActive) {
      setPortraitViewState('chat');
      setTimeout(injectBackButton, 50);
    }
    return true;
  };

  const handleDrawerItemInteraction = (target) => {
    if (
      !target.closest(
        '[data-testid="drawer-left"] [role="row"], [data-testid="drawer-left"] [data-testid^="list-item-"], [data-testid="drawer-left"] [role="listitem"], [data-testid="drawer-left"] [role="button"]'
      )
    ) {
      return false;
    }
    const activeTab = getActiveTabLabel();
    if (activeTab.includes('call')) {
      const isCallItem =
        !!target.closest(
          '[data-testid="cell-frame-container"], [data-testid="cell-frame-title"]'
        ) && !target.closest('button, [role="button"]:not([role="row"])');
      if (isPortraitActive && isCallItem) {
        setPortraitViewState('chat');
      }
      return true;
    } else if (activeTab.includes('channel')) {
      const isChannelItem = !target.closest(
        '[data-testid="down-context"], [data-icon="down-context"], button'
      );
      if (isPortraitActive && isChannelItem) {
        setPortraitViewState('chat');
        setTimeout(injectBackButton, 50);
      }
      return true;
    } else if (activeTab.includes('communit')) {
      const isSubgroup = !!target.closest(
        '[data-testid="community-tab-subgroup-cell"], [data-testid="cell-frame-container"]'
      );
      const isCommunityHeader = !!target.closest(
        '[data-testid="community-tab-community-cell"], [data-testid="new-community-row"]'
      );
      if (isSubgroup && !isCommunityHeader) {
        if (isPortraitActive) {
          setPortraitViewState('chat');
          setTimeout(injectBackButton, 50);
        }
      }
      return true;
    }
    return false;
  };

  window.addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 0) return;
      const target = e.target;
      if (!target) return;
      if (handleChatListItemInteraction(target, true, e)) return;
      if (handleDrawerItemInteraction(target)) return;
    },
    true
  );

  window.addEventListener(
    'click',
    (e) => {
      const target = e.target;
      if (!target) return;

      const railButton = target.closest(
        '[data-testid="wa-web-main-screen"] > div > header[data-testid="chatlist-header"] button'
      );
      if (railButton) {
        if (railButton.getAttribute('aria-pressed') === 'true') {
          if (isPortraitActive) {
            if (currentViewState === 'chat' || currentViewState === 'info') {
              setPortraitViewState('list');
            } else {
              setPortraitViewState('chat');
            }
          } else {
            isLandscapeSidebarCollapsed = !isLandscapeSidebarCollapsed;
            updateLandscapeSidebar();
          }
        } else if (isPortraitActive) {
          setPortraitViewState('list');
        } else if (isLandscapeSidebarCollapsed) {
          isLandscapeSidebarCollapsed = false;
          updateLandscapeSidebar();
        }
        return;
      }

      if (handleChatListItemInteraction(target, false, e)) return;
      if (handleDrawerItemInteraction(target)) return;
      if (target.closest(`.${BACK_BTN_CLASS}`)) return;

      const chatHeaderTitle = target.closest(
        '#main header [data-testid="conversation-info-header"], #main header [data-testid="conversation-info-header-button"], #main header > div:first-of-type [role="button"]'
      );
      if (chatHeaderTitle && !chatHeaderTitle.classList.contains(BACK_BTN_CLASS)) {
        setTimeout(() => {
          const drawerRight = document.querySelector('[data-testid="drawer-right"]');
          if (isPortraitActive && drawerRight && drawerRight.children.length > 0) {
            setPortraitViewState('info');
          }
        }, 120);
        return;
      }

      if (target.closest(DRAWER_RIGHT_CLOSE_SEL)) {
        if (isPortraitActive) setPortraitViewState('chat');
        return;
      }

      if (target.closest(DRAWER_MIDDLE_CLOSE_SEL)) {
        if (isPortraitActive) {
          if (CALLS_TAB_RE.test(getActiveTabLabel())) {
            setPortraitViewState('list');
          } else {
            setPortraitViewState('chat');
          }
        }
        return;
      }

      // Fullscreen exit button click interception when already in fullscreen
      const fsToggleBtn = target.closest(FULLSCREEN_TOGGLE_SEL);
      if (fsToggleBtn && document.fullscreenElement) {
        e.preventDefault();
        e.stopPropagation();
        document.exitFullscreen().catch(() => {});
        return;
      }
    },
    true
  );

  window.addEventListener('resize', () => {
    updatePortraitState();
    updateLandscapeControls();
    syncBottomNavWidth();
    updateBottomNavScrollButtons();
    scheduleBottomNavScrollUpdate();
    scheduleContextMenuPositionFix();
    if (!isDraggingListResize) {
      applyListWidthSettings();
    }
    if (isPortraitActive) updateCollapsedListHint();
  });

  try {
    const mqWidth = window.matchMedia('(max-width: 900px)');
    const mqPortrait = window.matchMedia('(orientation: portrait)');
    mqWidth.addEventListener('change', () => updatePortraitState());
    mqPortrait.addEventListener('change', () => updatePortraitState());
  } catch {}

  const observer = new MutationObserver(() => {
    updateBottomNavScrollButtons();
    if (bottomNavBar) {
      repositionBottomNavTooltips();
      updateBottomNavVisibility();
    }
    scheduleContextMenuPositionFix();
    if (!isPortraitActive) {
      updateLandscapeControls();
      if (!isDraggingListResize) {
        updateListResizeHandle();
      }
      return;
    }
    lockMainScreenScroll();
    const drawerRight = document.querySelector('[data-testid="drawer-right"]');
    const isThreeColumns = document
      .querySelector('[data-testid="wa-web-main-screen"] > div')
      ?.classList.contains('three');
    if (isThreeColumns && drawerRight && drawerRight.clientWidth > 10 && currentViewState !== 'info') {
      setPortraitViewState('info');
    } else if (!isThreeColumns && currentViewState === 'info') {
      setPortraitViewState('chat');
    }
    if (currentViewState === 'chat') {
      injectBackButton();
    }
    updateCollapsedListHint();
  });

  const startObserving = () => {
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  if (document.body) {
    startObserving();
  } else {
    document.addEventListener('DOMContentLoaded', startObserving, { once: true });
  }

  window.addEventListener('wa-portrait-view-change', (e) => {
    if (e.detail?.view) setPortraitViewState(e.detail.view);
  });
}

function applyDisableAnimations(disabled) {
  if (!document.documentElement) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => applyDisableAnimations(disabled), { once: true });
    }
    return;
  }
  if (disabled) {
    document.documentElement.setAttribute('data-wallie-no-animations', 'true');
  } else {
    document.documentElement.removeAttribute('data-wallie-no-animations');
  }
}

function initSettings() {
  try {
    chrome.storage?.local?.get?.(
      [
        'layoutMode',
        'customWallpaper',
        'disableAnimations',
        'listCustomWidth',
        'listMinWidth',
        'listMaxWidth',
        'listWidthLocked',
        'bottomNavBar',
        'hideMetaAiButton'
      ],
      (items) => {
        if (items) {
          if (items.layoutMode) {
            currentMode = items.layoutMode;
            updatePortraitState();
          }
          if (items.customWallpaper !== undefined) {
            applyCustomWallpaper(items.customWallpaper);
          }
          if (items.disableAnimations !== undefined) {
            applyDisableAnimations(items.disableAnimations);
          }
          if (items.bottomNavBar !== undefined) {
            applyBottomNavBar(items.bottomNavBar);
          }
          if (items.hideMetaAiButton !== undefined) {
            applyHideMetaAiButton(items.hideMetaAiButton);
          }
          if (typeof items.listMinWidth === 'number' && items.listMinWidth >= 180) {
            listMinWidth = items.listMinWidth;
          }
          if (typeof items.listMaxWidth === 'number' && items.listMaxWidth >= listMinWidth) {
            listMaxWidth = items.listMaxWidth;
          }
          if (items.listWidthLocked !== undefined) {
            listWidthLocked = !!items.listWidthLocked;
          }
          if (typeof items.listCustomWidth === 'number' && items.listCustomWidth > 0) {
            listCustomWidth = items.listCustomWidth;
          } else {
            listCustomWidth = null;
          }
          applyListWidthSettings();
        }
      }
    );

    chrome.storage?.onChanged?.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.layoutMode) {
          currentMode = changes.layoutMode.newValue || 'auto';
          updatePortraitState();
        }
        if (changes.customWallpaper) {
          applyCustomWallpaper(changes.customWallpaper.newValue || '');
        }
        if (changes.disableAnimations !== undefined) {
          applyDisableAnimations(changes.disableAnimations.newValue || false);
        }
        if (changes.bottomNavBar !== undefined) {
          applyBottomNavBar(changes.bottomNavBar.newValue || false);
        }
        if (changes.hideMetaAiButton !== undefined) {
          applyHideMetaAiButton(changes.hideMetaAiButton.newValue || false);
        }
        let listConfigChanged = false;
        if (changes.listMinWidth !== undefined) {
          const val = Number(changes.listMinWidth.newValue);
          listMinWidth = Number.isFinite(val) && val >= 180 ? val : DEFAULT_LIST_MIN_WIDTH;
          listConfigChanged = true;
        }
        if (changes.listMaxWidth !== undefined) {
          const val = Number(changes.listMaxWidth.newValue);
          listMaxWidth = Number.isFinite(val) && val >= listMinWidth ? val : DEFAULT_LIST_MAX_WIDTH;
          listConfigChanged = true;
        }
        if (changes.listWidthLocked !== undefined) {
          listWidthLocked = !!changes.listWidthLocked.newValue;
          listConfigChanged = true;
        }
        if (changes.listCustomWidth !== undefined) {
          const val = changes.listCustomWidth.newValue;
          listCustomWidth = typeof val === 'number' && val > 0 ? val : null;
          listConfigChanged = true;
        }
        if (listConfigChanged) {
          applyListWidthSettings();
        }
      }
    });
  } catch {}
}

function setupFullscreenRecovery() {
  const handleEscape = (e) => {
    if (e.key === 'Escape' && document.fullscreenElement) {
      e.preventDefault();
      e.stopPropagation();
      document.exitFullscreen().catch(() => {});
    }
  };

  window.addEventListener('keydown', handleEscape, true);
  document.addEventListener('keydown', handleEscape, true);

  let exitBtnTimeout = null;

  function updateFullscreenOverlay() {
    const fsEl = document.fullscreenElement;
    const existingBtn = document.getElementById('wa-fullscreen-exit-button');

    if (!fsEl) {
      if (existingBtn) existingBtn.remove();
      if (exitBtnTimeout) {
        clearTimeout(exitBtnTimeout);
        exitBtnTimeout = null;
      }
      return;
    }

    if (existingBtn && existingBtn.parentElement === fsEl) {
      return;
    }

    if (existingBtn) existingBtn.remove();

    const btn = document.createElement('button');
    btn.id = 'wa-fullscreen-exit-button';
    btn.className = 'wa-fullscreen-exit-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', extT('contentExitFullScreen', 'Exit full screen'));
    btn.setAttribute('title', extT('contentExitFullScreenTitle', 'Exit full screen (Esc)'));
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
      <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-14v3h3v2h-5V5h2z"/>
    </svg>`;

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      document.exitFullscreen().catch(() => {});
    });

    const resetIdleTimer = () => {
      btn.style.opacity = '1';
      if (exitBtnTimeout) clearTimeout(exitBtnTimeout);
      exitBtnTimeout = setTimeout(() => {
        if (document.fullscreenElement) {
          btn.style.opacity = '0.35';
        }
      }, 2500);
    };

    fsEl.addEventListener('mousemove', resetIdleTimer);
    resetIdleTimer();

    fsEl.addEventListener('dblclick', (e) => {
      if (!e.target.closest('button, input, [role="button"], [role="slider"]')) {
        e.preventDefault();
        e.stopPropagation();
        document.exitFullscreen().catch(() => {});
      }
    });

    fsEl.appendChild(btn);
  }

  document.addEventListener('fullscreenchange', updateFullscreenOverlay);
  document.addEventListener('webkitfullscreenchange', updateFullscreenOverlay);
}

updatePortraitState();
lockMainScreenScroll();
setupEventListeners();
setupFullscreenRecovery();
initSettings();
updateListResizeHandle();
