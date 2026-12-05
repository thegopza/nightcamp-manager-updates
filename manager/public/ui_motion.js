// manager/public/ui_motion.js — Authored sliding active-tab indicator & sticky rail offset sync
'use strict';

(function () {
  let firstIndicatorPaint = true;

  function syncFleetTopbarOffset() {
    const bar = document.getElementById('fleet-global-topbar');
    let h = 0;
    if (bar && !document.body.classList.contains('pm-remote-embedded')) {
      const st = window.getComputedStyle(bar);
      if (st && st.display !== 'none' && st.visibility !== 'hidden') {
        h = Math.round(bar.getBoundingClientRect().height || 0);
      }
    }
    document.documentElement.style.setProperty('--fleet-bar-h', `${h}px`);
  }

  function updateMainTabIndicator(immediate = false) {
    const tabBar = document.getElementById('main-tab-bar');
    const indicator = document.getElementById('main-tab-indicator');
    if (!tabBar || !indicator) return;
    const activeBtn = tabBar.querySelector('.tab-btn.active');
    if (!activeBtn || window.getComputedStyle(activeBtn).display === 'none') {
      indicator.style.opacity = '0';
      return;
    }

    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width <= 0) {
      indicator.style.opacity = '0';
      return;
    }

    if (immediate || firstIndicatorPaint) {
      const prevTransition = indicator.style.transition;
      indicator.style.transition = 'none';
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translate3d(${left}px, 0, 0)`;
      indicator.style.opacity = '1';
      void indicator.offsetWidth;
      indicator.style.transition = prevTransition || '';
      firstIndicatorPaint = false;
    } else {
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translate3d(${left}px, 0, 0)`;
      indicator.style.opacity = '1';
    }
  }

  function initUiMotion() {
    syncFleetTopbarOffset();
    updateMainTabIndicator(true);

    const bar = document.getElementById('fleet-global-topbar');
    if (bar) {
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(() => syncFleetTopbarOffset()).observe(bar);
      }
      if (typeof MutationObserver === 'function') {
        new MutationObserver(() => syncFleetTopbarOffset()).observe(bar, {
          attributes: true,
          attributeFilter: ['style', 'class']
        });
      }
    }

    const tabBar = document.getElementById('main-tab-bar');
    if (tabBar && typeof MutationObserver === 'function') {
      new MutationObserver(() => updateMainTabIndicator(false)).observe(tabBar, {
        attributes: true,
        subtree: true,
        attributeFilter: ['class', 'style']
      });
    }

    window.addEventListener('pm-main-tab-changed', () => {
      requestAnimationFrame(() => updateMainTabIndicator(false));
    });
    window.addEventListener('resize', () => {
      syncFleetTopbarOffset();
      updateMainTabIndicator(true);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => updateMainTabIndicator(true)).catch(() => {});
    }
  }

  window.__ncSyncTopNavLayout = function () {
    syncFleetTopbarOffset();
    updateMainTabIndicator(false);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUiMotion);
  } else {
    initUiMotion();
  }
})();
