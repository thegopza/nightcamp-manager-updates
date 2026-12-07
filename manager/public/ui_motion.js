// manager/public/ui_motion.js — Production Motion Engine, Sliding Tab Indicator & Visibility Guard
// Follows Emil Kowalski motion craft: compositor-only micro-feedback, rAF coalescing, zero self-reflow loops.
'use strict';

(function () {
  let firstIndicatorPaint = true;
  let lastLeft = null;
  let lastWidth = null;
  let lastVisible = null;
  let lastIndicatorEl = null;

  let indicatorRafId = 0;
  let pendingImmediate = false;

  let offsetRafId = 0;
  let lastFleetBarH = null;
  let lastStickyTopH = null;

  let tabResizeObserver = null;
  const observedTabEls = new WeakSet();
  const flashTimers = new WeakMap();

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function parseNumericValue(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
    if (val === null || val === undefined) return NaN;
    const cleaned = String(val).replace(/[^0-9.-]+/g, '');
    if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') return NaN;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : NaN;
  }

  function syncTabVisibilityState() {
    if (!document.body) return;
    document.body.classList.toggle('is-tab-hidden', Boolean(document.hidden));
  }

  function measureTopbarOffsetsNow() {
    offsetRafId = 0;
    const rootStyle = document.documentElement && document.documentElement.style;
    if (!rootStyle) return;

    const bar = document.getElementById('fleet-global-topbar');
    let fleetH = 0;
    if (bar && !document.body.classList.contains('pm-remote-embedded')) {
      const st = window.getComputedStyle(bar);
      if (st && st.display !== 'none' && st.visibility !== 'hidden') {
        fleetH = Math.round(bar.getBoundingClientRect().height || 0);
      }
    }
    if (fleetH !== lastFleetBarH) {
      lastFleetBarH = fleetH;
      rootStyle.setProperty('--fleet-bar-h', `${fleetH}px`);
    }

    const nav = document.getElementById('main-top-nav');
    let navH = 0;
    if (nav) {
      const navSt = window.getComputedStyle(nav);
      if (navSt && navSt.display !== 'none' && navSt.visibility !== 'hidden') {
        navH = Math.round(nav.getBoundingClientRect().height || 0);
      }
    }
    const stickyTop = fleetH + navH;
    if (stickyTop !== lastStickyTopH) {
      lastStickyTopH = stickyTop;
      rootStyle.setProperty('--nc-sticky-top', `${stickyTop}px`);
    }
  }

  function syncFleetTopbarOffset() {
    if (offsetRafId) return;
    offsetRafId = window.requestAnimationFrame(measureTopbarOffsetsNow);
  }

  function observeTabButton(btn) {
    if (!tabResizeObserver || !btn || observedTabEls.has(btn)) return;
    try {
      tabResizeObserver.observe(btn);
      observedTabEls.add(btn);
    } catch (_) {}
  }

  function observeAllTabButtons(tabBar) {
    if (!tabBar || !tabResizeObserver) return;
    observeTabButton(tabBar);
    const btns = tabBar.querySelectorAll('.tab-btn');
    for (let i = 0; i < btns.length; i++) {
      observeTabButton(btns[i]);
    }
  }

  function updateMainTabIndicatorNow(immediate) {
    const tabBar = document.getElementById('main-tab-bar');
    const indicator = document.getElementById('main-tab-indicator');
    if (!tabBar || !indicator) return;

    if (indicator !== lastIndicatorEl) {
      lastIndicatorEl = indicator;
      lastLeft = null;
      lastWidth = null;
      lastVisible = null;
      firstIndicatorPaint = true;
    }

    const activeBtn = tabBar.querySelector('.tab-btn.active');
    if (!activeBtn || window.getComputedStyle(activeBtn).display === 'none') {
      if (lastVisible !== false) {
        indicator.style.opacity = '0';
        lastVisible = false;
      }
      return;
    }

    observeTabButton(activeBtn);

    const left = Math.round(activeBtn.offsetLeft);
    const width = Math.round(activeBtn.offsetWidth);
    if (width <= 0) {
      if (lastVisible !== false) {
        indicator.style.opacity = '0';
        lastVisible = false;
      }
      return;
    }

    // Memoization guard: skip DOM style writes when geometry & visibility are unchanged
    if (lastVisible === true && lastLeft === left && lastWidth === width) {
      return;
    }

    const skipAnim = Boolean(immediate || firstIndicatorPaint || prefersReducedMotion());
    lastLeft = left;
    lastWidth = width;
    lastVisible = true;

    if (skipAnim) {
      const prevTransition = indicator.style.transition;
      indicator.style.transition = 'none';
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translate3d(${left}px, 0, 0)`;
      indicator.style.opacity = '1';
      // Flush style only on initial/immediate snap so subsequent transitions start from this position
      void indicator.offsetWidth;
      indicator.style.transition = prevTransition || '';
      firstIndicatorPaint = false;
    } else {
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translate3d(${left}px, 0, 0)`;
      indicator.style.opacity = '1';
    }
  }

  function scheduleMainTabIndicator(immediate = false) {
    if (immediate) pendingImmediate = true;
    if (indicatorRafId) return;
    indicatorRafId = window.requestAnimationFrame(() => {
      indicatorRafId = 0;
      const runImmediate = pendingImmediate;
      pendingImmediate = false;
      updateMainTabIndicatorNow(runImmediate);
    });
  }

  // =========================================================================
  // window.PmMotion — Production Motion Primitives
  // =========================================================================
  function flashDelta(el, prevVal, nextVal) {
    if (!el || !el.classList) return;
    if (document.hidden || prefersReducedMotion()) return;

    const prevNum = parseNumericValue(prevVal);
    const nextNum = parseNumericValue(nextVal);
    if (!Number.isFinite(prevNum) || !Number.isFinite(nextNum) || prevNum === nextNum) {
      return;
    }

    const cls = nextNum > prevNum ? 'nc-kpi-flash-up' : 'nc-kpi-flash-down';
    const prevTimer = flashTimers.get(el);
    if (prevTimer) {
      clearTimeout(prevTimer);
      flashTimers.delete(el);
    }

    el.classList.remove('nc-kpi-flash-up', 'nc-kpi-flash-down');
    window.requestAnimationFrame(() => {
      if (!el.isConnected) return;
      el.classList.add(cls);
      const t = window.setTimeout(() => {
        el.classList.remove(cls);
        flashTimers.delete(el);
      }, 420);
      flashTimers.set(el, t);
    });
  }

  function countVisibleCards(containerEl) {
    const root = containerEl || document.getElementById('profiles-grid');
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    const cards = root.querySelectorAll('.profile-card, .pf-table-row');
    if (cards.length === 0) return 0;
    let visible = 0;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c.hidden && c.style.display !== 'none' && c.offsetParent !== null) {
        visible++;
        if (visible > 24) return visible;
      }
    }
    return visible;
  }

  function transitionLayout(mutatorFn, containerEl) {
    if (typeof mutatorFn !== 'function') return;

    const canViewTransition =
      typeof document.startViewTransition === 'function' &&
      !prefersReducedMotion() &&
      !document.hidden &&
      countVisibleCards(containerEl) <= 24;

    if (!canViewTransition) {
      mutatorFn();
      return;
    }

    try {
      const vt = document.startViewTransition(() => {
        mutatorFn();
      });
      if (vt && vt.finished && typeof vt.finished.catch === 'function') {
        vt.finished.catch(() => {});
      }
    } catch (_) {
      mutatorFn();
    }
  }

  function closeAnimated(el, closeClass = 'is-closing', onDone, fallbackMs = 260) {
    if (!el) {
      if (typeof onDone === 'function') onDone();
      return;
    }

    if (prefersReducedMotion() || document.hidden) {
      if (closeClass && el.classList) el.classList.remove(closeClass);
      if (typeof onDone === 'function') onDone();
      return;
    }

    let finished = false;
    let timerId = 0;

    function finish() {
      if (finished) return;
      finished = true;
      if (timerId) {
        clearTimeout(timerId);
        timerId = 0;
      }
      el.removeEventListener('animationend', onEnd);
      el.removeEventListener('transitionend', onEnd);
      if (closeClass && el.classList) el.classList.remove(closeClass);
      if (typeof onDone === 'function') onDone();
    }

    function onEnd(e) {
      if (!e) return;
      // Only settle on the closing container itself or its direct primary surface (modal/dialog box)
      if (e.target === el || e.target === el.firstElementChild) {
        finish();
      }
    }

    el.addEventListener('animationend', onEnd);
    el.addEventListener('transitionend', onEnd);
    if (closeClass && el.classList) {
      el.classList.add(closeClass);
    }

    const safeMs = Math.max(80, Number(fallbackMs) || 260);
    timerId = window.setTimeout(finish, safeMs);
  }

  function syncTabIndicator(immediate = false) {
    scheduleMainTabIndicator(Boolean(immediate));
  }

  window.PmMotion = {
    prefersReducedMotion,
    flashDelta,
    transitionLayout,
    closeAnimated,
    syncTabIndicator
  };

  function initUiMotion() {
    syncTabVisibilityState();
    measureTopbarOffsetsNow();
    updateMainTabIndicatorNow(true);

    document.addEventListener('visibilitychange', syncTabVisibilityState);

    const bar = document.getElementById('fleet-global-topbar');
    const nav = document.getElementById('main-top-nav');
    if (typeof ResizeObserver === 'function') {
      const topbarRo = new ResizeObserver(() => syncFleetTopbarOffset());
      if (bar) topbarRo.observe(bar);
      if (nav) topbarRo.observe(nav);
    }
    if (bar && typeof MutationObserver === 'function') {
      new MutationObserver(() => syncFleetTopbarOffset()).observe(bar, {
        attributes: true,
        attributeFilter: ['style', 'class']
      });
    }

    const tabBar = document.getElementById('main-tab-bar');
    if (tabBar) {
      if (typeof ResizeObserver === 'function') {
        tabResizeObserver = new ResizeObserver(() => {
          scheduleMainTabIndicator(false);
        });
        observeAllTabButtons(tabBar);
      }

      if (typeof MutationObserver === 'function') {
        new MutationObserver((mutations) => {
          const indicator = document.getElementById('main-tab-indicator');
          let relevant = false;
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            const target = m.target;
            // Fix bug (a): strictly ignore mutations on #main-tab-indicator itself (prevents self-triggering reflow loop)
            if (indicator && (target === indicator || (indicator.contains && indicator.contains(target)))) {
              continue;
            }
            if (m.type === 'childList') {
              observeAllTabButtons(tabBar);
            }
            relevant = true;
          }
          if (relevant) {
            scheduleMainTabIndicator(false);
          }
        }).observe(tabBar, {
          attributes: true,
          childList: true,
          subtree: true,
          attributeFilter: ['class', 'style']
        });
      }
    }

    window.addEventListener('pm-main-tab-changed', () => {
      scheduleMainTabIndicator(false);
    });

    window.addEventListener('resize', () => {
      syncFleetTopbarOffset();
      scheduleMainTabIndicator(true);
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        syncFleetTopbarOffset();
        scheduleMainTabIndicator(true);
      }).catch(() => {});
    }
  }

  window.__ncSyncTopNavLayout = function () {
    syncFleetTopbarOffset();
    scheduleMainTabIndicator(false);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUiMotion);
  } else {
    initUiMotion();
  }
})();
