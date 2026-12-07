// manager/public/ui_production_ux.js — Unified Production UX Runtime for Nightcamp Manager
// Zero-dependency singletons: PmDialog, PmToast, PmCommandPalette, PmUtilityRail, PmConnectionBanner, PmSkeleton
'use strict';

(function () {
  if (window.__NC_PRODUCTION_UX_INIT__) return;
  window.__NC_PRODUCTION_UX_INIT__ = true;

  // =========================================================================
  // Shared Helpers
  // =========================================================================
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cssEsc(str) {
    const s = String(str ?? '');
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(s);
    }
    return s.replace(/["'\\#.:[\]()]/g, '\\$&');
  }

  function prefersReducedMotion() {
    if (window.PmMotion && typeof window.PmMotion.prefersReducedMotion === 'function') {
      return window.PmMotion.prefersReducedMotion();
    }
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  }

  function closeWithMotion(el, closeClass, onDone, fallbackMs) {
    if (window.PmMotion && typeof window.PmMotion.closeAnimated === 'function') {
      window.PmMotion.closeAnimated(el, closeClass, onDone, fallbackMs);
      return;
    }
    if (!el) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    if (prefersReducedMotion()) {
      if (closeClass && el.classList) el.classList.remove(closeClass);
      if (typeof onDone === 'function') onDone();
      return;
    }
    let done = false;
    let timer = 0;
    function finish() {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      el.removeEventListener('animationend', onEnd);
      el.removeEventListener('transitionend', onEnd);
      if (closeClass && el.classList) el.classList.remove(closeClass);
      if (typeof onDone === 'function') onDone();
    }
    function onEnd(e) {
      if (e && (e.target === el || e.target === el.firstElementChild)) finish();
    }
    el.addEventListener('animationend', onEnd);
    el.addEventListener('transitionend', onEnd);
    if (closeClass && el.classList) el.classList.add(closeClass);
    timer = window.setTimeout(finish, Math.max(80, Number(fallbackMs) || 220));
  }

  function getFocusable(root) {
    if (!root) return [];
    const nodes = root.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const out = [];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el.hidden && el.offsetParent !== null) out.push(el);
    }
    return out;
  }

  function normalizeTone(tone) {
    const t = String(tone || 'info').toLowerCase();
    if (t === 'danger' || t === 'error' || t === 'err') return 'danger';
    if (t === 'warn' || t === 'warning') return 'warn';
    if (t === 'success' || t === 'ok') return 'success';
    if (t === 'primary') return 'primary';
    return 'info';
  }

  // Low-priority baseline styles inside @layer modules so ui_tokens.css @layer overrides always wins
  function ensureBaseStyles() {
    if (document.getElementById('nc-production-ux-base-css')) return;
    const style = document.createElement('style');
    style.id = 'nc-production-ux-base-css';
    style.textContent = `
@layer modules {
  /* Dialog */
  .nc-dialog-backdrop {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal, 200);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(4, 8, 16, 0.72);
    backdrop-filter: blur(6px);
    opacity: 0;
    transition: opacity var(--dur-overlay-in, 240ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .nc-dialog-backdrop.is-open { opacity: 1; }
  .nc-dialog-backdrop.is-closing {
    opacity: 0;
    transition-duration: var(--dur-overlay-out, 170ms);
    transition-timing-function: var(--ease-exit, cubic-bezier(0.4, 0, 1, 1));
  }
  .nc-dialog-box {
    width: min(440px, calc(100vw - 32px));
    background: var(--surface-2, #111827);
    border: 1px solid var(--border-default, rgba(148, 163, 184, 0.22));
    border-radius: var(--r-lg, 14px);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.62);
    color: var(--text-primary, #f1f5f9);
    overflow: hidden;
    transform: scale(0.95) translate3d(0, 10px, 0);
    opacity: 0;
    transition:
      transform var(--dur-overlay-in, 260ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1)),
      opacity var(--dur-overlay-in, 240ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .nc-dialog-backdrop.is-open .nc-dialog-box {
    transform: scale(1) translate3d(0, 0, 0);
    opacity: 1;
  }
  .nc-dialog-backdrop.is-closing .nc-dialog-box {
    transform: scale(0.97) translate3d(0, 6px, 0);
    opacity: 0;
    transition-duration: var(--dur-overlay-out, 170ms);
    transition-timing-function: var(--ease-exit, cubic-bezier(0.4, 0, 1, 1));
  }
  .nc-dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 18px 10px;
    border-bottom: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.12));
  }
  .nc-dialog-title {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.4;
    color: var(--text-primary, #f1f5f9);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .nc-dialog-close {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-secondary, #9fb0c8);
    font-size: 18px;
    line-height: 1;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: background 140ms ease, color 140ms ease, transform 100ms ease;
  }
  .nc-dialog-close:hover { background: rgba(148, 163, 184, 0.14); color: #f8fafc; }
  .nc-dialog-close:active { transform: scale(0.94); }
  .nc-dialog-body {
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .nc-dialog-message {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.55;
    color: var(--text-secondary, #cbd5e1);
    white-space: pre-line;
    word-break: break-word;
  }
  .nc-dialog-input {
    width: 100%;
    box-sizing: border-box;
    padding: 9px 12px;
    border-radius: var(--r-sm, 6px);
    border: 1px solid var(--border-default, rgba(148, 163, 184, 0.28));
    background: var(--surface-inset, #080d17);
    color: var(--text-primary, #f1f5f9);
    font-size: 13.5px;
    outline: none;
    transition: border-color 150ms ease, box-shadow 150ms ease;
  }
  .nc-dialog-input:focus {
    border-color: var(--accent-primary, #38bdf8);
    box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.22);
  }
  .nc-dialog-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 18px 14px;
    border-top: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.12));
    background: rgba(7, 11, 18, 0.45);
  }
  .nc-dialog-btn {
    appearance: none;
    border-radius: var(--r-sm, 6px);
    padding: 8px 15px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    border: 1px solid transparent;
    transition: transform 100ms cubic-bezier(0.2, 0, 0, 1), background 150ms ease, border-color 150ms ease, opacity 150ms ease;
  }
  .nc-dialog-btn:active { transform: scale(0.97); }
  .nc-dialog-btn-cancel {
    background: rgba(148, 163, 184, 0.1);
    border-color: rgba(148, 163, 184, 0.22);
    color: var(--text-secondary, #cbd5e1);
  }
  .nc-dialog-btn-cancel:hover { background: rgba(148, 163, 184, 0.18); color: #f8fafc; }
  .nc-dialog-btn-confirm {
    background: #0369a1;
    border-color: rgba(56, 189, 248, 0.45);
    color: #f8fafc;
  }
  .nc-dialog-btn-confirm:hover { background: #0284c7; }
  .nc-dialog-btn-confirm[data-tone="danger"] {
    background: #b91c1c;
    border-color: rgba(248, 113, 113, 0.5);
    color: #fef2f2;
  }
  .nc-dialog-btn-confirm[data-tone="danger"]:hover { background: #dc2626; }
  .nc-dialog-btn-confirm[data-tone="warn"] {
    background: #f59e0b;
    border-color: rgba(251, 191, 36, 0.6);
    color: #0b1120;
  }
  .nc-dialog-btn-confirm[data-tone="success"] {
    background: #047857;
    border-color: rgba(52, 211, 153, 0.5);
    color: #f0fdf4;
  }

  /* Toast Stack */
  #nc-toast-stack {
    position: fixed;
    right: 16px;
    bottom: 56px;
    z-index: var(--z-toast, 400);
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(370px, calc(100vw - 32px));
    pointer-events: none;
  }
  .nc-toast {
    pointer-events: auto;
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 11px 12px 13px;
    border-radius: var(--r-md, 10px);
    background: var(--surface-2, #111827);
    border: 1px solid var(--border-default, rgba(148, 163, 184, 0.24));
    border-left: 3px solid var(--accent-primary, #38bdf8);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
    color: var(--text-primary, #f1f5f9);
    font-size: 13px;
    line-height: 1.45;
    opacity: 0;
    transform: translate3d(20px, 0, 0) scale(0.98);
    transition:
      transform var(--dur-ui, 220ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1)),
      opacity var(--dur-ui, 220ms) var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .nc-toast.is-visible { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
  .nc-toast.is-closing {
    opacity: 0;
    transform: translate3d(18px, 4px, 0) scale(0.97);
    transition-duration: var(--dur-toast-out, 160ms);
    transition-timing-function: var(--ease-exit, cubic-bezier(0.4, 0, 1, 1));
  }
  .nc-toast[data-tone="success"] { border-left-color: var(--status-ok, #34d399); }
  .nc-toast[data-tone="warn"] { border-left-color: var(--status-warn, #f59e0b); }
  .nc-toast[data-tone="danger"] { border-left-color: var(--status-danger, #f87171); }
  .nc-toast-icon { flex-shrink: 0; font-size: 15px; line-height: 1.35; }
  .nc-toast-content { flex: 1; min-width: 0; word-break: break-word; }
  .nc-toast-title { font-weight: 700; font-size: 13px; margin-bottom: 2px; color: #f8fafc; }
  .nc-toast-msg { font-size: 12.5px; color: var(--text-secondary, #cbd5e1); }
  .nc-toast-action {
    flex-shrink: 0;
    align-self: center;
    padding: 4px 9px;
    border-radius: 6px;
    border: 1px solid rgba(56, 189, 248, 0.45);
    background: rgba(56, 189, 248, 0.14);
    color: #7dd3fc;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition: background 140ms ease, transform 100ms ease;
  }
  .nc-toast-action:hover { background: rgba(56, 189, 248, 0.24); }
  .nc-toast-action:active { transform: scale(0.96); }
  .nc-toast-close {
    flex-shrink: 0;
    border: none;
    background: transparent;
    color: var(--text-tertiary, #8395b0);
    font-size: 16px;
    line-height: 1;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .nc-toast-close:hover { background: rgba(148, 163, 184, 0.16); color: #f8fafc; }
  .nc-toast-progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    background: currentColor;
    opacity: 0.35;
    transform-origin: left center;
    animation: ncToastShrink var(--nc-toast-dur, 3600ms) linear forwards;
  }
  .nc-toast.is-paused .nc-toast-progress { animation-play-state: paused; }
  @keyframes ncToastShrink {
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
  }

  /* Command Palette */
  #nc-cmdk-overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-cmdk, 450);
    display: none;
    align-items: flex-start;
    justify-content: center;
    padding: clamp(48px, 11vh, 110px) 16px 24px;
    background: rgba(4, 8, 16, 0.72);
    backdrop-filter: blur(6px);
    opacity: 0;
    transition: opacity 200ms var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  #nc-cmdk-overlay.is-mounted { display: flex; }
  #nc-cmdk-overlay.is-open { opacity: 1; }
  #nc-cmdk-overlay.is-closing {
    opacity: 0;
    transition-duration: 150ms;
    transition-timing-function: var(--ease-exit, cubic-bezier(0.4, 0, 1, 1));
  }
  #nc-cmdk-modal {
    width: min(620px, calc(100vw - 32px));
    max-height: min(74vh, 560px);
    display: flex;
    flex-direction: column;
    background: var(--surface-2, #111827);
    border: 1px solid var(--border-strong, rgba(148, 163, 184, 0.34));
    border-radius: var(--r-lg, 14px);
    box-shadow: 0 28px 72px rgba(0, 0, 0, 0.68);
    overflow: hidden;
    transform: scale(0.96) translate3d(0, -8px, 0);
    opacity: 0;
    transition:
      transform 220ms var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1)),
      opacity 200ms var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  #nc-cmdk-overlay.is-open #nc-cmdk-modal { transform: scale(1) translate3d(0, 0, 0); opacity: 1; }
  #nc-cmdk-overlay.is-closing #nc-cmdk-modal {
    transform: scale(0.97) translate3d(0, -4px, 0);
    opacity: 0;
    transition-duration: 150ms;
  }
  .nc-cmdk-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.14));
    background: var(--surface-1, #0c121e);
  }
  #nc-cmdk-input {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--text-primary, #f1f5f9);
    font-size: 14.5px;
    outline: none;
  }
  #nc-cmdk-input::placeholder { color: var(--text-tertiary, #7c8ea8); }
  .nc-cmdk-kbd {
    font-size: 11px;
    font-family: 'JetBrains Mono', monospace;
    padding: 2px 6px;
    border-radius: 5px;
    background: rgba(148, 163, 184, 0.14);
    border: 1px solid rgba(148, 163, 184, 0.24);
    color: var(--text-secondary, #9fb0c8);
  }
  #nc-cmdk-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .nc-cmdk-group-title {
    padding: 8px 10px 4px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.03em;
    color: var(--text-tertiary, #8395b0);
    text-transform: uppercase;
  }
  .nc-cmdk-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    padding: 9px 11px;
    border: 1px solid transparent;
    border-radius: var(--r-sm, 6px);
    background: transparent;
    color: var(--text-primary, #f1f5f9);
    text-align: left;
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease;
  }
  .nc-cmdk-item:hover,
  .nc-cmdk-item.is-active {
    background: rgba(56, 189, 248, 0.13);
    border-color: rgba(56, 189, 248, 0.34);
  }
  .nc-cmdk-item-main { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
  .nc-cmdk-item-icon { width: 22px; text-align: center; flex-shrink: 0; font-size: 15px; }
  .nc-cmdk-item-text { min-width: 0; display: flex; flex-direction: column; }
  .nc-cmdk-item-label {
    font-size: 13.5px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .nc-cmdk-item-sub {
    font-size: 11.5px;
    color: var(--text-secondary, #9fb0c8);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .nc-cmdk-item-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .nc-cmdk-sub-btn {
    padding: 3px 7px;
    border-radius: 5px;
    border: 1px solid rgba(148, 163, 184, 0.25);
    background: rgba(15, 23, 42, 0.72);
    color: var(--text-secondary, #cbd5e1);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
  }
  .nc-cmdk-sub-btn:hover {
    background: rgba(56, 189, 248, 0.22);
    border-color: rgba(56, 189, 248, 0.55);
    color: #f8fafc;
  }
  .nc-cmdk-empty {
    padding: 28px 16px;
    text-align: center;
    color: var(--text-tertiary, #8395b0);
    font-size: 13px;
  }
  .nc-cmdk-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 14px;
    border-top: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.12));
    background: var(--surface-1, #0c121e);
    font-size: 11.5px;
    color: var(--text-tertiary, #8395b0);
  }
  .nc-cmdk-jump-highlight {
    outline: 2px solid var(--accent-primary, #38bdf8) !important;
    outline-offset: 2px;
    transition: outline-color 220ms ease;
  }

  /* Dedicated 54px Slim Right Icon Dock (#nc-utility-rail) */
  #nc-utility-rail,
  .nc-utility-rail {
    position: fixed;
    top: calc(var(--nc-sticky-top, 44px) + 12px);
    right: 0;
    bottom: auto;
    left: auto;
    width: 54px;
    max-height: calc(100vh - var(--nc-sticky-top, 44px) - 88px);
    z-index: var(--z-rail, 80);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 0;
    gap: 6px;
    background: rgba(12, 18, 30, 0.94);
    border: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.14));
    border-right: none;
    border-radius: 14px 0 0 14px;
    box-shadow: -6px 10px 26px rgba(0, 0, 0, 0.36);
    overflow: visible;
    pointer-events: auto;
  }
  .nc-dock-group {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
  }
  .nc-dock-divider {
    width: 24px;
    height: 1px;
    background: var(--border-subtle, rgba(148, 163, 184, 0.14));
    margin: 2px 0;
  }
  .nc-dock-btn {
    position: relative;
    width: 40px;
    height: 40px;
    padding: 0;
    border-radius: 10px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-secondary, #9fb0c8);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 100ms ease;
  }
  .nc-dock-btn[hidden] { display: none; }
  .nc-dock-btn:hover {
    background: var(--surface-2-hover, #162033);
    border-color: var(--border-default, rgba(148, 163, 184, 0.22));
    color: var(--text-primary, #f1f5f9);
  }
  .nc-dock-btn:active { transform: scale(0.95); }
  .nc-dock-badge {
    position: absolute;
    top: 1px;
    right: 1px;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 999px;
    background: #0369a1;
    border: 2px solid var(--surface-1, #0c121e);
    color: #f8fafc;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }
  .nc-dock-badge[hidden] { display: none; }
  .nc-dock-status-dot {
    position: absolute;
    bottom: 5px;
    right: 5px;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #34d399;
    border: 2px solid var(--surface-1, #0c121e);
    pointer-events: none;
  }
  .nc-dock-status-dot[hidden] { display: none; }

  /* Connection Banner */
  .nc-conn-banner {
    position: fixed;
    top: calc(var(--nc-sticky-top, 88px) + 6px);
    left: 50%;
    z-index: var(--z-popover, 300);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px;
    border-radius: var(--r-pill, 999px);
    background: rgba(30, 20, 10, 0.94);
    border: 1px solid rgba(245, 158, 11, 0.55);
    color: #fef3c7;
    font-size: 12.5px;
    font-weight: 600;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
    transform: translate3d(-50%, -14px, 0);
    opacity: 0;
    pointer-events: none;
    transition:
      transform 220ms var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1)),
      opacity 200ms var(--ease-out, cubic-bezier(0.16, 1, 0.3, 1));
  }
  .nc-conn-banner.is-visible {
    opacity: 1;
    pointer-events: auto;
    transform: translate3d(-50%, 0, 0);
  }
  .nc-conn-banner[data-state="error"] {
    background: rgba(38, 12, 16, 0.95);
    border-color: rgba(248, 113, 113, 0.6);
    color: #fee2e2;
  }
  .nc-conn-retry-btn {
    border: 1px solid rgba(255, 255, 255, 0.28);
    background: rgba(255, 255, 255, 0.12);
    color: #ffffff;
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .nc-conn-retry-btn:hover { background: rgba(255, 255, 255, 0.22); }

  /* Skeleton Shimmer */
  .nc-skeleton-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 12px;
    width: 100%;
  }
  .nc-skeleton-card {
    background: var(--surface-2, #111827);
    border: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.12));
    border-radius: var(--r-md, 10px);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .nc-skeleton-row {
    display: grid;
    grid-template-columns: 32px 1.6fr 1fr 1fr 0.8fr;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--border-subtle, rgba(148, 163, 184, 0.1));
  }
  .nc-skeleton {
    position: relative;
    overflow: hidden;
    background: #151e30;
    border-radius: 6px;
  }
  .nc-skeleton::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent 0%, rgba(148, 163, 184, 0.14) 50%, transparent 100%);
    transform: translate3d(-100%, 0, 0);
    animation: ncSkeletonSweep 1.35s ease-in-out infinite;
  }
  @keyframes ncSkeletonSweep {
    0% { transform: translate3d(-100%, 0, 0); }
    100% { transform: translate3d(100%, 0, 0); }
  }
}
`;
    (document.head || document.documentElement).appendChild(style);
  }

  // =========================================================================
  // 1. window.PmDialog — Accessible Non-Blocking Confirm / Alert / Prompt
  // =========================================================================
  const PmDialog = (function () {
    const queue = [];
    let activeDialog = null;
    let uidCounter = 0;

    function toneIcon(tone) {
      switch (tone) {
        case 'danger': return '⚠️';
        case 'warn': return '⚡';
        case 'success': return '✅';
        case 'primary': return '💬';
        default: return 'ℹ️';
      }
    }

    function openNext() {
      if (activeDialog || queue.length === 0) return;
      ensureBaseStyles();
      const job = queue.shift();
      activeDialog = job;

      const prevFocus = document.activeElement;
      const uid = ++uidCounter;
      const titleId = `nc-dialog-title-${uid}`;
      const descId = `nc-dialog-desc-${uid}`;
      const tone = normalizeTone(job.tone);

      const backdrop = document.createElement('div');
      backdrop.className = 'nc-dialog-backdrop';
      backdrop.setAttribute('role', 'presentation');
      backdrop.setAttribute('data-tone', tone);
      backdrop.setAttribute('data-mode', job.mode);

      const box = document.createElement('div');
      box.className = 'nc-dialog-box';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-labelledby', titleId);
      if (job.message) box.setAttribute('aria-describedby', descId);

      const defaultTitle =
        job.mode === 'confirm' ? 'ยืนยันการทำรายการ' :
        job.mode === 'prompt' ? 'กรอกข้อมูล' : 'แจ้งเตือน';

      let bodyHtml = '';
      if (job.message) {
        bodyHtml += `<p class="nc-dialog-message" id="${descId}">${escHtml(job.message)}</p>`;
      }
      if (job.mode === 'prompt') {
        const inputType = escHtml(job.inputType || 'text');
        bodyHtml += `<input class="nc-dialog-input" type="${inputType}" value="${escHtml(job.defaultValue || '')}" placeholder="${escHtml(job.placeholder || '')}" autocomplete="off" />`;
      }

      const showCancel = job.mode !== 'alert';
      const confirmLabel = job.mode === 'alert'
        ? (job.okText || 'ตกลง')
        : (job.confirmText || (job.mode === 'prompt' ? 'บันทึก' : 'ยืนยัน'));
      const cancelLabel = job.cancelText || 'ยกเลิก';

      box.innerHTML = `
        <div class="nc-dialog-header">
          <h3 class="nc-dialog-title" id="${titleId}"><span>${toneIcon(tone)}</span><span>${escHtml(job.title || defaultTitle)}</span></h3>
          <button type="button" class="nc-dialog-close" aria-label="ปิด">×</button>
        </div>
        <div class="nc-dialog-body">${bodyHtml}</div>
        <div class="nc-dialog-actions">
          ${showCancel ? `<button type="button" class="nc-dialog-btn nc-dialog-btn-cancel">${escHtml(cancelLabel)}</button>` : ''}
          <button type="button" class="nc-dialog-btn nc-dialog-btn-confirm" data-tone="${tone}">${escHtml(confirmLabel)}</button>
        </div>
      `;

      backdrop.appendChild(box);
      document.body.appendChild(backdrop);

      const closeBtn = box.querySelector('.nc-dialog-close');
      const cancelBtn = box.querySelector('.nc-dialog-btn-cancel');
      const confirmBtn = box.querySelector('.nc-dialog-btn-confirm');
      const inputEl = box.querySelector('.nc-dialog-input');

      let settled = false;
      let pointerStartedOnBackdrop = false;
      let pointerDownX = 0;
      let pointerDownY = 0;

      function settle(result) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown, true);
        backdrop.classList.remove('is-open');
        closeWithMotion(backdrop, 'is-closing', () => {
          if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
          activeDialog = null;
          if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus.isConnected) {
            try { prevFocus.focus({ preventScroll: true }); } catch (_) {}
          }
          job.resolve(result);
          openNext();
        }, 210);
      }

      function cancelValue() {
        if (job.mode === 'confirm') return false;
        if (job.mode === 'prompt') return null;
        return undefined;
      }

      function confirmValue() {
        if (job.mode === 'confirm') return true;
        if (job.mode === 'prompt') return inputEl ? inputEl.value : '';
        return undefined;
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          settle(cancelValue());
          return;
        }
        if (e.key === 'Tab') {
          const focusables = getFocusable(box);
          if (focusables.length === 0) {
            e.preventDefault();
            return;
          }
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first || !box.contains(document.activeElement)) {
              e.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !box.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
          return;
        }
        if (e.key === 'Enter') {
          const active = document.activeElement;
          if (active === cancelBtn || active === closeBtn) return;
          if (active && active.tagName === 'TEXTAREA') return;
          e.preventDefault();
          e.stopPropagation();
          settle(confirmValue());
        }
      }

      if (closeBtn) closeBtn.addEventListener('click', () => settle(cancelValue()));
      if (cancelBtn) cancelBtn.addEventListener('click', () => settle(cancelValue()));
      if (confirmBtn) confirmBtn.addEventListener('click', () => settle(confirmValue()));

      const onBackdropDown = (e) => {
        pointerStartedOnBackdrop = (e.target === backdrop);
        pointerDownX = Number(e.clientX) || 0;
        pointerDownY = Number(e.clientY) || 0;
      };
      backdrop.addEventListener('pointerdown', onBackdropDown);
      backdrop.addEventListener('mousedown', onBackdropDown);
      backdrop.addEventListener('click', (e) => {
        const startedOnBackdrop = pointerStartedOnBackdrop;
        const dist = Math.hypot((Number(e.clientX) || 0) - pointerDownX, (Number(e.clientY) || 0) - pointerDownY);
        pointerStartedOnBackdrop = false;
        if (e.target === backdrop && startedOnBackdrop && dist <= 6) {
          settle(cancelValue());
        }
      });

      document.addEventListener('keydown', onKeyDown, true);

      window.requestAnimationFrame(() => {
        backdrop.classList.add('is-open');
        if (inputEl) {
          inputEl.focus();
          try { inputEl.select(); } catch (_) {}
        } else if (confirmBtn) {
          confirmBtn.focus();
        }
      });
    }

    function enqueue(config) {
      return new Promise((resolve) => {
        queue.push(Object.assign({}, config, { resolve }));
        openNext();
      });
    }

    function confirm(optsOrMessage) {
      const opts = typeof optsOrMessage === 'string'
        ? { message: optsOrMessage }
        : (optsOrMessage || {});
      return enqueue({
        mode: 'confirm',
        title: opts.title || 'ยืนยันการทำรายการ',
        message: opts.message || '',
        confirmText: opts.confirmText || 'ยืนยัน',
        cancelText: opts.cancelText || 'ยกเลิก',
        tone: opts.tone || 'primary'
      });
    }

    function alert(optsOrMessage) {
      const opts = typeof optsOrMessage === 'string'
        ? { message: optsOrMessage }
        : (optsOrMessage || {});
      return enqueue({
        mode: 'alert',
        title: opts.title || 'แจ้งเตือน',
        message: opts.message || '',
        okText: opts.okText || 'ตกลง',
        tone: opts.tone || 'info'
      });
    }

    function prompt(optsOrMessage, fallbackDefault) {
      const opts = typeof optsOrMessage === 'string'
        ? { message: optsOrMessage, defaultValue: fallbackDefault ?? '' }
        : (optsOrMessage || {});
      return enqueue({
        mode: 'prompt',
        title: opts.title || 'กรอกข้อมูล',
        message: opts.message || '',
        defaultValue: opts.defaultValue ?? '',
        placeholder: opts.placeholder || '',
        confirmText: opts.confirmText || 'บันทึก',
        cancelText: opts.cancelText || 'ยกเลิก',
        tone: opts.tone || 'primary',
        inputType: opts.inputType || 'text'
      });
    }

    return { confirm, alert, prompt };
  })();

  // =========================================================================
  // 2. window.PmToast — Accessible Toast Stack (Max 4, Pause-on-Hover, Action)
  // =========================================================================
  const PmToast = (function () {
    const MAX_TOASTS = 4;
    const activeToasts = [];

    function ensureStack() {
      ensureBaseStyles();
      let stack = document.getElementById('nc-toast-stack');
      if (!stack) {
        stack = document.createElement('div');
        stack.id = 'nc-toast-stack';
        stack.setAttribute('role', 'status');
        stack.setAttribute('aria-live', 'polite');
        stack.setAttribute('aria-atomic', 'false');
        document.body.appendChild(stack);
      }
      return stack;
    }

    function toneIcon(tone) {
      switch (tone) {
        case 'success': return '✅';
        case 'warn': return '⚠️';
        case 'danger': return '❌';
        default: return 'ℹ️';
      }
    }

    function dismissToast(entry) {
      if (!entry || entry.closed) return;
      entry.closed = true;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = 0;
      }
      const idx = activeToasts.indexOf(entry);
      if (idx !== -1) activeToasts.splice(idx, 1);

      const el = entry.el;
      if (!el) return;
      el.classList.remove('is-visible');
      closeWithMotion(el, 'is-closing', () => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 200);
    }

    function show(message, toneOrOpts) {
      const stack = ensureStack();
      const opts = typeof toneOrOpts === 'string'
        ? { tone: toneOrOpts }
        : (toneOrOpts || {});
      const tone = normalizeTone(opts.tone || opts.type || opts.kind || 'info');
      const defaultDuration = tone === 'danger' ? 5400 : (tone === 'warn' ? 4600 : 3600);
      const duration = opts.duration !== undefined ? Number(opts.duration) : defaultDuration;

      while (activeToasts.length >= MAX_TOASTS) {
        dismissToast(activeToasts[0]);
      }

      const el = document.createElement('div');
      el.className = 'nc-toast';
      el.setAttribute('data-tone', tone);
      el.setAttribute('role', tone === 'danger' ? 'alert' : 'status');
      if (opts.id) el.setAttribute('data-toast-id', String(opts.id));

      const titleHtml = opts.title ? `<div class="nc-toast-title">${escHtml(opts.title)}</div>` : '';
      const actionHtml = opts.actionLabel
        ? `<button type="button" class="nc-toast-action">${escHtml(opts.actionLabel)}</button>`
        : '';
      const progressHtml = duration > 0
        ? `<span class="nc-toast-progress" style="--nc-toast-dur:${Math.max(500, duration)}ms"></span>`
        : '';

      el.innerHTML = `
        <span class="nc-toast-icon" aria-hidden="true">${toneIcon(tone)}</span>
        <div class="nc-toast-content">
          ${titleHtml}
          <div class="nc-toast-msg">${escHtml(message)}</div>
        </div>
        ${actionHtml}
        <button type="button" class="nc-toast-close" aria-label="ปิดการแจ้งเตือน">×</button>
        ${progressHtml}
      `;

      const entry = {
        el,
        id: opts.id || null,
        closed: false,
        timer: 0,
        remaining: duration,
        startedAt: 0,
        paused: false
      };

      function startTimer() {
        if (entry.closed || !(entry.remaining > 0)) return;
        entry.paused = false;
        el.classList.remove('is-paused');
        entry.startedAt = performance.now();
        entry.timer = window.setTimeout(() => dismissToast(entry), entry.remaining);
      }

      function pauseTimer() {
        if (entry.closed || entry.paused || !entry.timer) return;
        entry.paused = true;
        clearTimeout(entry.timer);
        entry.timer = 0;
        const elapsed = performance.now() - entry.startedAt;
        entry.remaining = Math.max(400, entry.remaining - elapsed);
        el.classList.add('is-paused');
      }

      el.addEventListener('mouseenter', pauseTimer);
      el.addEventListener('mouseleave', startTimer);
      el.addEventListener('focusin', pauseTimer);
      el.addEventListener('focusout', startTimer);

      const closeBtn = el.querySelector('.nc-toast-close');
      if (closeBtn) closeBtn.addEventListener('click', () => dismissToast(entry));

      const actionBtn = el.querySelector('.nc-toast-action');
      if (actionBtn) {
        actionBtn.addEventListener('click', () => {
          try {
            if (typeof opts.onAction === 'function') opts.onAction();
          } catch (err) {
            console.warn('[PmToast] action error:', err);
          }
          dismissToast(entry);
        });
      }

      stack.appendChild(el);
      activeToasts.push(entry);

      window.requestAnimationFrame(() => {
        if (!entry.closed) el.classList.add('is-visible');
      });

      if (duration > 0) startTimer();

      return {
        el,
        dismiss: () => dismissToast(entry)
      };
    }

    function dismiss(target) {
      if (!target) return;
      for (let i = activeToasts.length - 1; i >= 0; i--) {
        const item = activeToasts[i];
        if (item.el === target || (item.id && String(item.id) === String(target))) {
          dismissToast(item);
        }
      }
    }

    function clear() {
      const snapshot = activeToasts.slice();
      for (let i = 0; i < snapshot.length; i++) dismissToast(snapshot[i]);
    }

    return { show, dismiss, clear };
  })();

  // =========================================================================
  // 3. window.PmCommandPalette — Ctrl+K / ⌘K Fuzzy Command Palette
  // =========================================================================
  const PmCommandPalette = (function () {
    let overlayEl = null;
    let inputEl = null;
    let listEl = null;
    let opened = false;
    let prevFocusEl = null;
    let activeIndex = 0;
    let currentItems = [];
    const customCommands = [];

    function readLiveProfiles() {
      const byId = new Map();
      let arr = null;
      if (Array.isArray(window.profiles)) {
        arr = window.profiles;
      } else if (Array.isArray(window.currentProfiles)) {
        arr = window.currentProfiles;
      } else {
        try {
          if (typeof currentProfiles !== 'undefined' && Array.isArray(currentProfiles)) {
            arr = currentProfiles;
          }
        } catch (_) {}
      }

      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i++) {
          const p = arr[i];
          if (!p || p.id === undefined || p.id === null) continue;
          const id = String(p.id);
          const live = p.liveState || {};
          byId.set(id, {
            id,
            name: String(p.name || p.account || id),
            charName: String(live.charName || p.characterName || ''),
            mapName: String(live.mapName || p.map || ''),
            server: String(live.serverName || p.server || ''),
            className: String(live.className || p.className || ''),
            isOnline: Boolean(p.isRunning || live.online),
            isFarming: Boolean(live.botRunning || live.isFarming),
            hasAlert: Boolean(p.jailed || p.banned || p.ipDeviceBlocked || live.humanCheck)
          });
        }
      }

      // Merge / fallback from DOM .profile-card[data-profile-id]
      const cards = document.querySelectorAll('.profile-card[data-profile-id]');
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const id = String(card.getAttribute('data-profile-id') || '').trim();
        if (!id || byId.has(id)) continue;
        const titleEl = card.querySelector('.profile-title');
        const subEl = card.querySelector('.profile-acc, .profile-char');
        const actEl = card.querySelector('.activity-pill');
        byId.set(id, {
          id,
          name: titleEl ? titleEl.textContent.trim() : id,
          charName: subEl ? subEl.textContent.trim() : '',
          mapName: actEl ? actEl.textContent.trim() : '',
          server: '',
          className: '',
          isOnline: card.classList.contains('is-online'),
          isFarming: card.classList.contains('is-farming'),
          hasAlert: card.classList.contains('is-jailed') || card.classList.contains('is-screen-error')
        });
      }

      return Array.from(byId.values());
    }

    function switchToTab(tabName) {
      if (tabName === 'buildsim') {
        window.open('/build_sim.html', '_blank', 'noopener');
        return;
      }
      if (tabName === 'cloud-market') {
        if (window.CloudMarketList && typeof window.CloudMarketList.open === 'function') {
          window.CloudMarketList.open();
          return;
        }
        const btn = document.getElementById('btn-open-cloud-market-list');
        if (btn) {
          btn.click();
          return;
        }
      }
      if (typeof window.switchMainTab === 'function') {
        window.switchMainTab(tabName);
        return;
      }
      const tabBtn = document.querySelector(`.tab-btn[data-tab="${cssEsc(tabName)}"]`);
      if (tabBtn) tabBtn.click();
    }

    function setProfilesView(mode) {
      if (typeof window.setProfilesViewMode === 'function') {
        window.setProfilesViewMode(mode);
        return;
      }
      const btn = document.querySelector(`.pf-view-btn[data-view="${mode}"], .pf-view-btn[data-view-mode="${mode}"]`);
      if (btn) {
        btn.click();
        return;
      }
      const grid = document.getElementById('profiles-grid');
      if (grid) {
        const apply = () => {
          grid.setAttribute('data-view-mode', mode);
          try { localStorage.setItem('nc_profiles_view_mode', mode); } catch (_) {}
        };
        if (window.PmMotion && typeof window.PmMotion.transitionLayout === 'function') {
          window.PmMotion.transitionLayout(apply, grid);
        } else {
          apply();
        }
      }
    }

    function setProfilesSort(sortVal) {
      const sel = document.getElementById('card-sort-select');
      if (sel) {
        const opt = sel.querySelector(`option[value="${sortVal}"]`);
        if (opt) {
          sel.value = sortVal;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
      if (typeof window.setCardSortMode === 'function') {
        window.setCardSortMode(sortVal);
      }
    }

    function jumpToProfileCard(profileId) {
      switchToTab('profiles');
      window.setTimeout(() => {
        const card =
          document.querySelector(`.profile-card[data-profile-id="${cssEsc(profileId)}"]`) ||
          document.getElementById(`card-${profileId}`) ||
          document.querySelector(`[data-profile-id="${cssEsc(profileId)}"]`);
        if (!card) return;
        try {
          card.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
        } catch (_) {
          card.scrollIntoView();
        }
        card.classList.add('nc-cmdk-jump-highlight');
        window.setTimeout(() => card.classList.remove('nc-cmdk-jump-highlight'), 1800);
      }, 60);
    }

    function openProfileBag(profileId) {
      if (typeof window.openNightcampCharacterModal === 'function') {
        window.openNightcampCharacterModal(profileId);
      } else {
        jumpToProfileCard(profileId);
      }
    }

    function openProfilePlan(profileId) {
      if (typeof window.openClientQuickPlanPicker === 'function') {
        window.openClientQuickPlanPicker(profileId);
      } else if (typeof window.openScriptPlanModal === 'function') {
        window.openScriptPlanModal(profileId);
      } else {
        jumpToProfileCard(profileId);
      }
    }

    function focusProfileWindow(profileId) {
      if (typeof window.focusClientWindow === 'function') {
        window.focusClientWindow(profileId);
      } else {
        jumpToProfileCard(profileId);
      }
    }

    function buildCatalog() {
      const items = [];

      // 1. Safe quick commands
      const quickCommands = [
        {
          id: 'cmd-view-compact',
          group: '⚡ คำสั่งด่วน',
          icon: '▦',
          label: 'สลับมุมมอง Compact',
          sub: 'การ์ดแบบกระชับ ดูได้หลายจอพร้อมกัน',
          keywords: 'compact dense view mode ย่อ กระชับ มุมมอง',
          run: () => { switchToTab('profiles'); setProfilesView('compact'); }
        },
        {
          id: 'cmd-view-cards',
          group: '⚡ คำสั่งด่วน',
          icon: '🃏',
          label: 'สลับมุมมอง Cards',
          sub: 'การ์ดมาตรฐาน (Standard View)',
          keywords: 'cards standard default view mode การ์ด มาตรฐาน มุมมอง',
          run: () => { switchToTab('profiles'); setProfilesView('standard'); }
        },
        {
          id: 'cmd-view-table',
          group: '⚡ คำสั่งด่วน',
          icon: '📊',
          label: 'สลับมุมมอง Table',
          sub: 'ตารางสรุปข้อมูลทุกจอแบบละเอียด',
          keywords: 'table spreadsheet list view mode ตาราง มุมมอง',
          run: () => { switchToTab('profiles'); setProfilesView('table'); }
        },
        {
          id: 'cmd-sort-alerts',
          group: '⚡ คำสั่งด่วน',
          icon: '🚨',
          label: 'เรียงตามแจ้งเตือน',
          sub: 'แสดงจอที่มีปัญหา / ติดคุก / แจ้งเตือนไว้บนสุด',
          keywords: 'sort alert problem warning เรียง แจ้งเตือน ปัญหา',
          run: () => { switchToTab('profiles'); setProfilesSort('alerts_first'); }
        },
        {
          id: 'cmd-sort-zeny',
          group: '⚡ คำสั่งด่วน',
          icon: '💰',
          label: 'เรียงตาม Zeny',
          sub: 'เรียงจากยอดเงินมากไปน้อย',
          keywords: 'sort zeny money gold rich เรียง เงิน เซนี',
          run: () => { switchToTab('profiles'); setProfilesSort('zeny_desc'); }
        },
        {
          id: 'cmd-refresh',
          group: '⚡ คำสั่งด่วน',
          icon: '🔄',
          label: 'รีเฟรชข้อมูล',
          sub: 'ซิงก์สถานะจอและบอทล่าสุดทันที',
          keywords: 'refresh reload sync fetch รีเฟรช ซิงก์ โหลดใหม่',
          run: () => {
            if (typeof window.fetchProfiles === 'function') {
              window.fetchProfiles();
            } else {
              const btn = document.getElementById('btn-refresh');
              if (btn) btn.click();
            }
          }
        },
        {
          id: 'cmd-toggle-rail',
          group: '⚡ คำสั่งด่วน',
          icon: '📌',
          label: 'เปิด/ปิดแถบเครื่องมือขวา',
          sub: 'ซ่อนหรือแสดงแถบเครื่องมือด้านขวา (Utility Rail)',
          keywords: 'rail sidebar utility toggle tools แถบเครื่องมือ ขวา ซ่อน แสดง',
          run: () => {
            if (window.PmUtilityRail && typeof window.PmUtilityRail.toggle === 'function') {
              window.PmUtilityRail.toggle();
            }
          }
        },
        {
          id: 'cmd-tile-windows',
          group: '⚡ คำสั่งด่วน',
          icon: '📐',
          label: 'จัดเรียงหน้าต่าง',
          sub: 'เปิดเมนูจัดเรียงหน้าต่างเกมบนจอ',
          keywords: 'tile arrange window layout grid จัดเรียง หน้าต่าง',
          run: () => {
            if (typeof window.tileWindows === 'function') {
              window.tileWindows();
            } else {
              const btn = document.getElementById('btn-tile-menu');
              if (btn) btn.click();
            }
          }
        }
      ];

      for (let i = 0; i < quickCommands.length; i++) items.push(quickCommands[i]);
      for (let i = 0; i < customCommands.length; i++) items.push(customCommands[i]);

      // 2. Main tabs
      const tabs = [
        { id: 'tab-profiles', tab: 'profiles', icon: '🎮', label: 'Profiles · รายชื่อจอเกมและบอท', sub: 'หน้าหลักจัดการจอและสถานะบอท', keywords: 'profiles bots home dashboard หน้าหลัก จอเกม' },
        { id: 'tab-fleet', tab: 'fleet', icon: '🖥️', label: 'Fleet · แดชบอร์ดรวมเครื่อง', sub: 'ดูสถานะทุกเครื่องในเครือข่าย', keywords: 'fleet machines multi pc รวมเครื่อง' },
        { id: 'tab-zeny', tab: 'zeny', icon: '💰', label: 'Zeny · ระบบรวมเงิน', sub: 'โอนและรวมเงิน Zeny เข้าตัวหลัก', keywords: 'zeny consolidate transfer รวมเงิน' },
        { id: 'tab-market', tab: 'market', icon: '🏪', label: 'Central Market · ตลาดกลาง', sub: 'ติดตามรายการตั้งขายและรับซื้อตลาดกลาง', keywords: 'central market cmarket sell buy ตลาดกลาง' },
        { id: 'tab-inventory', tab: 'inventory', icon: '🎒', label: 'Global Inventory · กระเป๋ารวม', sub: 'ค้นหาและดูไอเทมทุกตัวละครพร้อมกัน', keywords: 'global inventory bag items กระเป๋ารวม ไอเทม' },
        { id: 'tab-cloud-market', tab: 'cloud-market', icon: '☁️', label: 'Cloud Market · คลัง List ตลาดกลาง', sub: 'แชร์และซิงก์รายการตั้งขายจาก Cloud', keywords: 'cloud market list preset ตลาด คลาวด์' },
        { id: 'tab-wiki', tab: 'wiki', icon: '📖', label: 'Wiki · คัมภีร์ฐานข้อมูล SS2', sub: 'มอนสเตอร์ การ์ด รูน สกิล แผนที่', keywords: 'wiki database guide ss2 คัมภีร์ วิกิ' },
        { id: 'tab-buildsim', tab: 'buildsim', icon: '🧪', label: 'Build Simulate ↗', sub: 'เปิดห้องจำลองบิลด์และ DPS ในแท็บใหม่', keywords: 'build simulate dps sim lab จำลอง' }
      ];

      for (let i = 0; i < tabs.length; i++) {
        const t = tabs[i];
        items.push({
          id: t.id,
          group: '📑 แท็บหลัก',
          icon: t.icon,
          label: t.label,
          sub: t.sub,
          keywords: t.keywords,
          run: () => switchToTab(t.tab)
        });
      }

      // 3. Live profiles
      const profiles = readLiveProfiles();
      for (let i = 0; i < profiles.length; i++) {
        const p = profiles[i];
        const statusIcon = p.hasAlert ? '🚨' : (p.isFarming ? '⚔️' : (p.isOnline ? '🟢' : '⚪'));
        const metaParts = [];
        if (p.charName) metaParts.push(p.charName);
        if (p.server) metaParts.push(p.server);
        if (p.mapName) metaParts.push(p.mapName);
        if (metaParts.length === 0) metaParts.push(p.isOnline ? 'ออนไลน์' : 'ออฟไลน์');

        items.push({
          id: `profile-${p.id}`,
          group: '🎮 โปรไฟล์ / จอเกม',
          icon: statusIcon,
          label: p.name,
          sub: metaParts.join(' · '),
          keywords: `${p.id} ${p.name} ${p.charName} ${p.server} ${p.mapName} ${p.className} bag plan focus กระเป๋า โฟกัส`,
          profileId: p.id,
          run: () => jumpToProfileCard(p.id),
          actions: [
            { label: '🎒 กระเป๋า', title: 'เปิดกระเป๋า/ตัวละคร', run: () => openProfileBag(p.id) },
            { label: '📜 Plan', title: 'เปิด Plan Script', run: () => openProfilePlan(p.id) },
            { label: '🔝 Focus', title: 'ดึงจอขึ้นบนสุด', run: () => focusProfileWindow(p.id) }
          ]
        });
      }

      return items;
    }

    function fuzzyScore(query, haystack) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return 1;
      const h = String(haystack || '').toLowerCase();
      if (!h) return 0;

      if (h === q) return 120;
      if (h.startsWith(q)) return 100;
      const idx = h.indexOf(q);
      if (idx !== -1) return Math.max(60, 90 - Math.min(idx, 30));

      // Multi-token AND match
      const tokens = q.split(/\s+/).filter(Boolean);
      if (tokens.length > 1) {
        let allHit = true;
        for (let i = 0; i < tokens.length; i++) {
          if (h.indexOf(tokens[i]) === -1) {
            allHit = false;
            break;
          }
        }
        if (allHit) return 55;
      }

      // Ordered subsequence fuzzy match
      let qi = 0;
      let streak = 0;
      let maxStreak = 0;
      for (let hi = 0; hi < h.length && qi < q.length; hi++) {
        if (h[hi] === q[qi]) {
          qi++;
          streak++;
          if (streak > maxStreak) maxStreak = streak;
        } else {
          streak = 0;
        }
      }
      if (qi === q.length) return 20 + maxStreak * 4;
      return 0;
    }

    function ensureDom() {
      if (overlayEl) return overlayEl;
      ensureBaseStyles();

      overlayEl = document.createElement('div');
      overlayEl.id = 'nc-cmdk-overlay';
      overlayEl.setAttribute('role', 'presentation');
      overlayEl.innerHTML = `
        <div id="nc-cmdk-modal" role="dialog" aria-modal="true" aria-label="Command Palette ค้นหาคำสั่งและโปรไฟล์">
          <div class="nc-cmdk-head">
            <span aria-hidden="true" style="font-size:15px;">⌘</span>
            <input id="nc-cmdk-input" type="search" placeholder="ค้นหาโปรไฟล์, แท็บ, หรือคำสั่งด่วน... (ไทย / EN)" autocomplete="off" spellcheck="false" />
            <span class="nc-cmdk-kbd">Esc</span>
          </div>
          <div id="nc-cmdk-list" role="listbox"></div>
          <div class="nc-cmdk-foot">
            <span>↑↓ เลือก · Enter ทำงาน · Esc ปิด</span>
            <span>Ctrl+K / ⌘K</span>
          </div>
        </div>
      `;

      document.body.appendChild(overlayEl);
      inputEl = overlayEl.querySelector('#nc-cmdk-input');
      listEl = overlayEl.querySelector('#nc-cmdk-list');

      let cmdkDownOnOverlay = false;
      let cmdkDownX = 0;
      let cmdkDownY = 0;
      const onCmdkDown = (e) => {
        cmdkDownOnOverlay = (e.target === overlayEl);
        cmdkDownX = Number(e.clientX) || 0;
        cmdkDownY = Number(e.clientY) || 0;
      };
      overlayEl.addEventListener('pointerdown', onCmdkDown);
      overlayEl.addEventListener('mousedown', onCmdkDown);
      overlayEl.addEventListener('click', (e) => {
        const startedOnOverlay = cmdkDownOnOverlay;
        const dist = Math.hypot((Number(e.clientX) || 0) - cmdkDownX, (Number(e.clientY) || 0) - cmdkDownY);
        cmdkDownOnOverlay = false;
        if (e.target === overlayEl && startedOnOverlay && dist <= 6) close();
      });

      inputEl.addEventListener('input', () => {
        activeIndex = 0;
        renderResults(inputEl.value);
      });

      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (currentItems.length > 0) {
            activeIndex = (activeIndex + 1) % currentItems.length;
            syncActiveHighlight();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (currentItems.length > 0) {
            activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
            syncActiveHighlight();
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          executeItem(currentItems[activeIndex]);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          close();
        }
      });

      return overlayEl;
    }

    function executeItem(item, subAction) {
      if (!item) return;
      close(true);
      window.setTimeout(() => {
        try {
          if (subAction && typeof subAction.run === 'function') {
            subAction.run();
          } else if (typeof item.run === 'function') {
            item.run();
          }
        } catch (err) {
          console.warn('[PmCommandPalette] command error:', err);
        }
      }, 20);
    }

    function syncActiveHighlight() {
      if (!listEl) return;
      const rows = listEl.querySelectorAll('.nc-cmdk-item');
      for (let i = 0; i < rows.length; i++) {
        const isAct = i === activeIndex;
        rows[i].classList.toggle('is-active', isAct);
        rows[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
        if (isAct) {
          try { rows[i].scrollIntoView({ block: 'nearest' }); } catch (_) {}
        }
      }
    }

    function renderResults(query) {
      if (!listEl) return;
      const catalog = buildCatalog();
      const q = String(query || '').trim();
      const scored = [];

      for (let i = 0; i < catalog.length; i++) {
        const item = catalog[i];
        const score = q
          ? Math.max(
              fuzzyScore(q, item.label) * 1.2,
              fuzzyScore(q, `${item.label} ${item.sub || ''} ${item.keywords || ''}`)
            )
          : 1;
        if (score > 0) scored.push({ item, score, order: i });
      }

      if (q) {
        scored.sort((a, b) => (b.score - a.score) || (a.order - b.order));
      }

      const limited = scored.slice(0, 36).map((s) => s.item);
      currentItems = limited;
      if (activeIndex >= currentItems.length) activeIndex = 0;

      if (currentItems.length === 0) {
        listEl.innerHTML = `<div class="nc-cmdk-empty">ไม่พบคำสั่งหรือโปรไฟล์ที่ตรงกับ “${escHtml(q)}”</div>`;
        return;
      }

      const frag = document.createDocumentFragment();
      let lastGroup = '';

      for (let i = 0; i < currentItems.length; i++) {
        const item = currentItems[i];
        if (!q && item.group !== lastGroup) {
          lastGroup = item.group;
          const gEl = document.createElement('div');
          gEl.className = 'nc-cmdk-group-title';
          gEl.textContent = item.group;
          frag.appendChild(gEl);
        }

        const row = document.createElement('div');
        row.className = `nc-cmdk-item${i === activeIndex ? ' is-active' : ''}`;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', i === activeIndex ? 'true' : 'false');
        row.setAttribute('data-cmdk-idx', String(i));

        const main = document.createElement('div');
        main.className = 'nc-cmdk-item-main';
        main.innerHTML = `
          <span class="nc-cmdk-item-icon" aria-hidden="true">${escHtml(item.icon || '▸')}</span>
          <span class="nc-cmdk-item-text">
            <span class="nc-cmdk-item-label">${escHtml(item.label)}</span>
            ${item.sub ? `<span class="nc-cmdk-item-sub">${escHtml(item.sub)}</span>` : ''}
          </span>
        `;
        row.appendChild(main);

        if (Array.isArray(item.actions) && item.actions.length > 0) {
          const actWrap = document.createElement('div');
          actWrap.className = 'nc-cmdk-item-actions';
          for (let a = 0; a < item.actions.length; a++) {
            const act = item.actions[a];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nc-cmdk-sub-btn';
            btn.textContent = act.label;
            btn.title = act.title || act.label;
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              executeItem(item, act);
            });
            actWrap.appendChild(btn);
          }
          row.appendChild(actWrap);
        }

        row.addEventListener('mouseenter', () => {
          activeIndex = i;
          syncActiveHighlight();
        });
        row.addEventListener('click', () => executeItem(item));
        frag.appendChild(row);
      }

      listEl.replaceChildren(frag);
    }

    function open() {
      ensureDom();
      if (opened) {
        if (inputEl) inputEl.focus();
        return;
      }
      opened = true;
      prevFocusEl = document.activeElement;
      activeIndex = 0;
      inputEl.value = '';
      renderResults('');

      overlayEl.classList.remove('is-closing');
      overlayEl.classList.add('is-mounted');
      window.requestAnimationFrame(() => {
        if (!opened) return;
        overlayEl.classList.add('is-open');
        inputEl.focus();
      });
    }

    function close(skipFocusRestore = false) {
      if (!opened || !overlayEl) return;
      opened = false;
      overlayEl.classList.remove('is-open');
      closeWithMotion(overlayEl, 'is-closing', () => {
        if (!opened && overlayEl) {
          overlayEl.classList.remove('is-mounted');
        }
        if (!skipFocusRestore && prevFocusEl && typeof prevFocusEl.focus === 'function' && prevFocusEl.isConnected) {
          try { prevFocusEl.focus({ preventScroll: true }); } catch (_) {}
        }
      }, 190);
    }

    function toggle() {
      if (opened) close();
      else open();
    }

    function isOpen() {
      return opened;
    }

    function registerCommand(cmd) {
      if (!cmd || !cmd.label || typeof cmd.run !== 'function') return;
      customCommands.push(Object.assign({ group: '⚡ คำสั่งด่วน', icon: '⚡' }, cmd));
    }

    function bindGlobalTriggers() {
      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        } else if (e.key === 'Escape' && opened) {
          e.preventDefault();
          close();
        }
      }, true);

      document.addEventListener('click', (e) => {
        const trigger = e.target && typeof e.target.closest === 'function'
          ? e.target.closest('#nc-cmdk-trigger')
          : null;
        if (trigger) {
          e.preventDefault();
          open();
        }
      });
    }

    return { open, close, toggle, isOpen, registerCommand, _init: bindGlobalTriggers };
  })();

  // =========================================================================
  // 4. window.PmUtilityRail — Dedicated 54px Slim Right Icon Dock
  //    Proxies legacy right-edge launchers through uniform 40x40px icon buttons
  //    in a dedicated gutter lane so ZERO cards or controls are ever occluded.
  // =========================================================================
  const PmUtilityRail = (function () {
    const STORAGE_KEY = 'nc_utility_dock_hidden';

    const DOCK_SPECS = [
      {
        key: 'party',
        group: 'top',
        tooltip: 'ปาร์ตี้',
        rootIds: ['pt-tab'],
        clickIds: ['pt-tab'],
        badgeIds: ['pt-tab-badge'],
        badgeTone: 'warn',
        activeBodyClass: 'pt-open',
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18l-2-11-4.5 4L12 5l-2.5 6L5 7l-2 11z"/><path d="M5 21h14"/></svg>'
      },
      {
        key: 'cards',
        group: 'top',
        tooltip: 'การ์ด',
        rootIds: ['cd-tab'],
        clickIds: ['cd-tab'],
        badgeIds: ['cd-tab-badge'],
        badgeTone: 'info',
        activeBodyClass: 'cd-open',
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="12" height="16" rx="2"/><path d="M16 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2"/><path d="M10 9.5l1.2 1.8L10 13l-1.2-1.7L10 9.5z"/></svg>'
      },
      {
        key: 'runes',
        group: 'top',
        tooltip: 'รูน',
        rootIds: ['rn-tab'],
        clickIds: ['rn-tab'],
        badgeIds: ['rn-tab-badge'],
        badgeTone: 'info',
        activeBodyClass: 'rn-open',
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 20 9 12 22 4 9 12 2"/><path d="M4 9h16"/><path d="M12 2l-3 7 3 13 3-13-3-7z"/></svg>'
      },
      {
        key: 'devices',
        group: 'top',
        tooltip: 'ตั้งค่าจอ',
        rootIds: ['dv-tab', 'dm-tab'],
        clickIds: ['dv-tab', 'dm-tab'],
        badgeIds: ['dv-tab-count', 'dm-tab-count'],
        badgeTone: 'info',
        activeBodyClass: 'dv-open',
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
      },
      {
        key: 'wiki',
        group: 'bottom',
        tooltip: 'Wiki (เปิดแท็บใหม่)',
        rootIds: ['wk-tab', 'dm-wiki-tab'],
        clickIds: ['wk-tab', 'dm-wiki-tab'],
        badgeQuery: '.wk-tab-badge',
        badgeTone: 'warn',
        onClick: (e, target) => {
          if (e && e.altKey && typeof window.switchMainTab === 'function') {
            window.switchMainTab('wiki');
            return;
          }
          if (target) target.click();
        },
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v17H4.5A2.5 2.5 0 0 0 2 22V5.5z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v17h7.5A2.5 2.5 0 0 1 22 22V5.5z"/></svg>'
      },
      {
        key: 'plan',
        group: 'bottom',
        tooltip: 'Plan Script',
        rootIds: ['fab-plan-script-wrap', 'fab-plan-script-btn'],
        clickIds: ['fab-plan-script-btn'],
        fallbackClickQuery: '#fab-plan-script-wrap button',
        badgeIds: [],
        svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>'
      }
    ];

    let collapsed = false;
    let railHost = null;
    let topGroupEl = null;
    let dividerEl = null;
    let bottomGroupEl = null;
    const dockButtons = new Map();
    let syncRaf = 0;
    let isSyncing = false;
    let bodyMo = null;
    let itemMo = null;
    const observedTargets = new WeakSet();

    function readSavedCollapsed() {
      try {
        return localStorage.getItem(STORAGE_KEY) === '1';
      } catch (_) {
        return false;
      }
    }

    function saveCollapsed(val) {
      try {
        localStorage.setItem(STORAGE_KEY, val ? '1' : '0');
      } catch (_) {}
    }

    function findFirstByIds(ids) {
      if (!Array.isArray(ids)) return null;
      for (let i = 0; i < ids.length; i++) {
        const el = document.getElementById(ids[i]);
        if (el) return el;
      }
      return null;
    }

    function isTargetEnabled(el) {
      if (!el || !el.isConnected || el.hidden) return false;
      if (el.style && el.style.display === 'none') return false;
      if (el.getAttribute && el.getAttribute('hidden') !== null) return false;
      return true;
    }

    function readBadgeText(spec, rootEl) {
      let badgeEl = findFirstByIds(spec.badgeIds);
      if (!badgeEl && spec.badgeQuery && rootEl && typeof rootEl.querySelector === 'function') {
        badgeEl = rootEl.querySelector(spec.badgeQuery);
      }
      if (!badgeEl || badgeEl.hidden) return '';
      if (badgeEl.style && badgeEl.style.display === 'none') return '';
      try {
        const cs = window.getComputedStyle(badgeEl);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return '';
      } catch (_) {}
      const txt = String(badgeEl.textContent || '').trim();
      if (!txt || txt === '0') return '';
      return txt;
    }

    function isLiveDotActive(spec) {
      const dotEl = findFirstByIds(spec.liveDotIds);
      if (!dotEl || dotEl.hidden) return false;
      if (dotEl.style && dotEl.style.display === 'none') return false;
      return true;
    }

    function resolveClickTarget(spec) {
      let target = findFirstByIds(spec.clickIds);
      if (!target && spec.fallbackClickQuery) {
        target = document.querySelector(spec.fallbackClickQuery);
      }
      if (!target) target = findFirstByIds(spec.rootIds);
      return target;
    }

    function ensureDockDom() {
      if (railHost && railHost.isConnected && topGroupEl && bottomGroupEl) return railHost;
      ensureBaseStyles();

      railHost = document.getElementById('nc-utility-rail');
      if (!railHost) {
        railHost = document.createElement('aside');
        railHost.id = 'nc-utility-rail';
        railHost.setAttribute('aria-label', 'แถบเครื่องมือด้านขวา');
      }
      railHost.className = collapsed ? 'nc-utility-rail nc-slim-dock is-collapsed' : 'nc-utility-rail nc-slim-dock';

      // Ensure clean dock structure (no legacy toggle pill or reparented wrappers)
      railHost.innerHTML = '';
      dockButtons.clear();

      topGroupEl = document.createElement('div');
      topGroupEl.className = 'nc-dock-group nc-dock-group-top';

      dividerEl = document.createElement('div');
      dividerEl.className = 'nc-dock-divider';
      dividerEl.setAttribute('role', 'separator');

      bottomGroupEl = document.createElement('div');
      bottomGroupEl.className = 'nc-dock-group nc-dock-group-bottom';

      for (let i = 0; i < DOCK_SPECS.length; i++) {
        const spec = DOCK_SPECS[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nc-dock-btn';
        btn.id = `nc-dock-btn-${spec.key}`;
        btn.setAttribute('data-dock-key', spec.key);
        btn.setAttribute('data-tooltip', spec.tooltip);
        btn.setAttribute('aria-label', spec.tooltip);
        btn.hidden = true;

        const iconSpan = document.createElement('span');
        iconSpan.className = 'nc-dock-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.innerHTML = spec.svg;

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'nc-dock-badge';
        badgeSpan.setAttribute('data-tone', spec.badgeTone || 'info');
        badgeSpan.hidden = true;

        const statusDot = document.createElement('span');
        statusDot.className = 'nc-dock-status-dot';
        statusDot.hidden = true;

        btn.appendChild(iconSpan);
        btn.appendChild(badgeSpan);
        btn.appendChild(statusDot);

        btn.addEventListener('click', (e) => {
          const target = resolveClickTarget(spec);
          if (typeof spec.onClick === 'function') {
            spec.onClick(e, target);
          } else if (target && typeof target.click === 'function') {
            target.click();
          }
          scheduleSync();
        });

        dockButtons.set(spec.key, { spec, btn, badgeSpan, statusDot });
        if (spec.group === 'bottom') {
          bottomGroupEl.appendChild(btn);
        } else {
          topGroupEl.appendChild(btn);
        }
      }

      railHost.appendChild(topGroupEl);
      railHost.appendChild(dividerEl);
      railHost.appendChild(bottomGroupEl);

      if (!railHost.isConnected && document.body) {
        document.body.appendChild(railHost);
      }
      return railHost;
    }

    function observeTarget(el) {
      if (!el || !itemMo || observedTargets.has(el)) return;
      observedTargets.add(el);
      try {
        itemMo.observe(el, {
          attributes: true,
          attributeFilter: ['hidden', 'class', 'style'],
          childList: true,
          subtree: true,
          characterData: true
        });
      } catch (_) {}
    }

    function syncNow() {
      syncRaf = 0;
      if (!document.body || isSyncing) return;
      isSyncing = true;

      try {
        ensureDockDom();
        let topVisible = 0;
        let bottomVisible = 0;

        for (let i = 0; i < DOCK_SPECS.length; i++) {
          const spec = DOCK_SPECS[i];
          const entry = dockButtons.get(spec.key);
          if (!entry) continue;

          const rootEl = findFirstByIds(spec.rootIds);
          if (rootEl) observeTarget(rootEl);

          const enabled = isTargetEnabled(rootEl);
          entry.btn.hidden = !enabled;

          if (enabled) {
            if (spec.group === 'bottom') bottomVisible++;
            else topVisible++;

            const badgeText = readBadgeText(spec, rootEl);
            if (badgeText) {
              if (entry.badgeSpan.textContent !== badgeText) {
                entry.badgeSpan.textContent = badgeText;
              }
              entry.badgeSpan.hidden = false;
            } else {
              entry.badgeSpan.hidden = true;
            }

            if (spec.showOnlineDot) {
              entry.statusDot.hidden = false;
              entry.statusDot.classList.remove('is-live');
            } else if (spec.liveDotIds) {
              const live = isLiveDotActive(spec);
              entry.statusDot.hidden = !live;
              entry.statusDot.classList.toggle('is-live', live);
            } else {
              entry.statusDot.hidden = true;
            }

            const isOpen = Boolean(
              spec.activeBodyClass &&
              document.body.classList &&
              document.body.classList.contains(spec.activeBodyClass)
            );
            entry.btn.classList.toggle('is-active', isOpen);
            entry.btn.setAttribute('aria-pressed', isOpen ? 'true' : 'false');
          }
        }

        const totalVisible = topVisible + bottomVisible;
        if (dividerEl) {
          dividerEl.hidden = !(topVisible > 0 && bottomVisible > 0);
        }

        const showDock = totalVisible > 0 && !collapsed;
        railHost.style.display = totalVisible > 0 ? '' : 'none';
        railHost.classList.toggle('is-collapsed', collapsed);
        document.body.classList.toggle('has-nc-utility-dock', showDock);
      } finally {
        try { if (itemMo) itemMo.takeRecords(); } catch (_) {}
        try { if (bodyMo) bodyMo.takeRecords(); } catch (_) {}
        isSyncing = false;
      }
    }

    function scheduleSync() {
      if (syncRaf) return;
      syncRaf = window.requestAnimationFrame(syncNow);
    }

    function toggle(forceCollapsed) {
      collapsed = typeof forceCollapsed === 'boolean' ? forceCollapsed : !collapsed;
      saveCollapsed(collapsed);
      scheduleSync();
    }

    function expand() { toggle(false); }
    function collapse() { toggle(true); }
    function isCollapsed() { return collapsed; }
    function refresh() { scheduleSync(); }
    function getManagedElements() {
      const out = [];
      for (let i = 0; i < DOCK_SPECS.length; i++) {
        const el = findFirstByIds(DOCK_SPECS[i].rootIds);
        if (el) out.push(el);
      }
      return out;
    }

    function init() {
      collapsed = readSavedCollapsed();
      if (typeof MutationObserver === 'function') {
        itemMo = new MutationObserver(() => {
          if (!isSyncing) scheduleSync();
        });
      }
      if (typeof MutationObserver === 'function' && document.body) {
        bodyMo = new MutationObserver((mutations) => {
          if (isSyncing) return;
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            if (m.target === railHost || (railHost && railHost.contains(m.target))) continue;
            if (m.type === 'childList' || m.type === 'attributes') {
              scheduleSync();
              return;
            }
          }
        });
        bodyMo.observe(document.body, {
          childList: true,
          attributes: true,
          attributeFilter: ['class']
        });
      }

      window.addEventListener('resize', scheduleSync);
      window.addEventListener('pm-main-tab-changed', scheduleSync);

      scheduleSync();
      window.setTimeout(scheduleSync, 350);
      window.setTimeout(scheduleSync, 1400);
    }

    return {
      toggle,
      expand,
      collapse,
      isCollapsed,
      refresh,
      getManagedElements,
      _init: init
    };
  })();

  // =========================================================================
  // 5. window.PmConnectionBanner — Live Sync Watchdog & Recovery Banner
  // =========================================================================
  const PmConnectionBanner = (function () {
    const STALE_THRESHOLD_MS = 8000;
    const WATCHDOG_INTERVAL_MS = 3000;

    let status = 'ok'; // 'ok' | 'stale' | 'error'
    let lastSuccessAt = Date.now();
    let consecutiveErrors = 0;
    let lastErrorMessage = '';
    let originalBadgeHtml = null;
    let bannerEl = null;
    let watchdogTimer = 0;

    function ensureBanner() {
      if (bannerEl && bannerEl.isConnected) return bannerEl;
      ensureBaseStyles();
      bannerEl = document.createElement('div');
      bannerEl.id = 'nc-conn-banner';
      bannerEl.className = 'nc-conn-banner';
      bannerEl.setAttribute('role', 'alert');
      bannerEl.setAttribute('aria-live', 'assertive');
      bannerEl.innerHTML = `
        <span class="nc-conn-icon" aria-hidden="true">⚠️</span>
        <span class="nc-conn-text">กำลังตรวจสอบการเชื่อมต่อ...</span>
        <button type="button" id="nc-conn-retry-btn" class="nc-conn-retry-btn">ลองใหม่</button>
      `;
      const retryBtn = bannerEl.querySelector('#nc-conn-retry-btn');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => {
          retryBtn.disabled = true;
          retryBtn.textContent = 'กำลังเชื่อม...';
          window.setTimeout(() => {
            if (retryBtn.isConnected) {
              retryBtn.disabled = false;
              retryBtn.textContent = 'ลองใหม่';
            }
          }, 1500);
          if (typeof window.fetchProfiles === 'function') {
            try { window.fetchProfiles(); } catch (_) {}
          } else {
            const btn = document.getElementById('btn-refresh');
            if (btn) btn.click();
          }
        });
      }
      document.body.appendChild(bannerEl);
      return bannerEl;
    }

    function updateBadge(nextStatus, detailText) {
      const badge = document.getElementById('live-polling-badge');
      if (!badge) return;
      if (originalBadgeHtml === null) {
        originalBadgeHtml = badge.innerHTML;
      }

      badge.classList.toggle('is-stale', nextStatus === 'stale');
      badge.classList.toggle('nc-conn-warn', nextStatus === 'stale');
      badge.classList.toggle('is-disconnected', nextStatus === 'error');
      badge.classList.toggle('nc-conn-error', nextStatus === 'error');

      if (nextStatus === 'ok') {
        if (originalBadgeHtml !== null && badge.innerHTML !== originalBadgeHtml) {
          badge.innerHTML = originalBadgeHtml;
        }
        badge.title = 'การเชื่อมต่อปกติ';
      } else if (nextStatus === 'stale') {
        badge.innerHTML = `<i></i> ${escHtml(detailText || 'เชื่อมต่อช้า')}`;
        badge.title = 'ไม่ได้รับข้อมูลอัปเดตเกิน 8 วินาที';
      } else {
        badge.innerHTML = `<i></i> หลุดการเชื่อมต่อ`;
        badge.title = lastErrorMessage || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Manager ได้';
      }
    }

    function showBanner(nextStatus, message) {
      const el = ensureBanner();
      el.setAttribute('data-state', nextStatus);
      const iconEl = el.querySelector('.nc-conn-icon');
      const textEl = el.querySelector('.nc-conn-text');
      if (iconEl) iconEl.textContent = nextStatus === 'error' ? '🔴' : '🟡';
      if (textEl) textEl.textContent = message;
      el.classList.add('is-visible');
    }

    function hideBanner() {
      if (!bannerEl) return;
      bannerEl.classList.remove('is-visible');
    }

    function reportSuccess() {
      lastSuccessAt = Date.now();
      consecutiveErrors = 0;
      lastErrorMessage = '';
      if (status !== 'ok') {
        status = 'ok';
        updateBadge('ok');
        hideBanner();
      }
    }

    function reportError(err) {
      consecutiveErrors++;
      lastErrorMessage = err ? String(err.message || err) : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้';
      status = 'error';
      updateBadge('error');
      showBanner('error', `หลุดการเชื่อมต่อเซิร์ฟเวอร์${consecutiveErrors > 1 ? ` (ลองแล้ว ${consecutiveErrors} ครั้ง)` : ''}`);
    }

    function checkStaleness() {
      if (document.hidden) return;
      const elapsed = Date.now() - lastSuccessAt;
      if (elapsed > STALE_THRESHOLD_MS) {
        const secs = Math.floor(elapsed / 1000);
        if (status !== 'error') {
          status = 'stale';
          updateBadge('stale', `เชื่อมต่อช้า · ${secs}วิ`);
          showBanner('stale', `เชื่อมต่อช้า — ไม่ได้รับข้อมูลใหม่มาแล้ว ${secs} วินาที`);
        }
      }
    }

    function getState() {
      return {
        status,
        lastSuccessAt,
        consecutiveErrors,
        lastError: lastErrorMessage
      };
    }

    function init() {
      lastSuccessAt = Date.now();
      if (watchdogTimer) clearInterval(watchdogTimer);
      watchdogTimer = window.setInterval(checkStaleness, WATCHDOG_INTERVAL_MS);
    }

    return {
      reportSuccess,
      reportError,
      getState,
      _init: init
    };
  })();

  // =========================================================================
  // 6. window.PmSkeleton — Shimmer Skeleton Renderers
  // =========================================================================
  const PmSkeleton = (function () {
    function renderCards(count = 8) {
      const n = Math.max(1, Math.min(24, Math.floor(Number(count) || 8)));
      const parts = ['<div class="nc-skeleton-grid" role="status" aria-label="กำลังโหลดรายการโปรไฟล์..." aria-busy="true">'];
      for (let i = 0; i < n; i++) {
        parts.push(`
          <div class="nc-skeleton-card" aria-hidden="true">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="nc-skeleton" style="width:42px;height:42px;border-radius:10px;flex-shrink:0;"></div>
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <div class="nc-skeleton" style="height:14px;width:68%;"></div>
                <div class="nc-skeleton" style="height:11px;width:46%;"></div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div class="nc-skeleton" style="height:8px;width:100%;"></div>
              <div class="nc-skeleton" style="height:8px;width:82%;"></div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              <div class="nc-skeleton" style="height:28px;"></div>
              <div class="nc-skeleton" style="height:28px;"></div>
              <div class="nc-skeleton" style="height:28px;"></div>
            </div>
            <div style="display:flex;gap:6px;margin-top:2px;">
              <div class="nc-skeleton" style="height:26px;flex:1;"></div>
              <div class="nc-skeleton" style="height:26px;flex:1;"></div>
              <div class="nc-skeleton" style="height:26px;width:54px;"></div>
            </div>
          </div>
        `);
      }
      parts.push('</div>');
      return parts.join('');
    }

    function renderRows(count = 6) {
      const n = Math.max(1, Math.min(30, Math.floor(Number(count) || 6)));
      const parts = ['<div class="nc-skeleton-rows" role="status" aria-label="กำลังโหลดข้อมูล..." aria-busy="true">'];
      for (let i = 0; i < n; i++) {
        parts.push(`
          <div class="nc-skeleton-row" aria-hidden="true">
            <div class="nc-skeleton" style="width:26px;height:26px;border-radius:6px;"></div>
            <div class="nc-skeleton" style="height:13px;width:${65 + ((i * 11) % 25)}%;"></div>
            <div class="nc-skeleton" style="height:13px;width:72%;"></div>
            <div class="nc-skeleton" style="height:13px;width:58%;"></div>
            <div class="nc-skeleton" style="height:22px;width:100%;border-radius:999px;"></div>
          </div>
        `);
      }
      parts.push('</div>');
      return parts.join('');
    }

    return { renderCards, renderRows };
  })();

  // =========================================================================
  // 7. Universal Capture-Phase Modal Drag-Select Guard
  // Prevents releasing a mouse drag-selection on any modal/dialog backdrop
  // from closing the dialog anywhere in Nightcamp Manager.
  // =========================================================================
  const PmModalDragGuard = (function () {
    const BACKDROP_SELECTOR = [
      '.modal-overlay',
      '.modal-backdrop',
      '.sm-modal-overlay',
      '.sm-modal-backdrop',
      '.camp-modal-backdrop',
      '.nc-dialog-backdrop',
      '.nc-cmdk-overlay',
      '#nc-cmdk-overlay',
      '.gi-modal-overlay',
      '.mko-modal-overlay',
      '.cs-modal-overlay',
      '.cc-overlay',
      '.gb-backdrop',
      '#stock-money-modal',
      '#sm-submodal',
      '#stock-money-lightbox',
      '#sz-picker-modal',
      '#modal-game-patcher',
      '#pmhee-update-image-lightbox',
      '[data-close-backdrop]',
      '[class*="modal-overlay"]',
      '[class*="modal-backdrop"]',
      '[class*="dialog-backdrop"]',
      '[class*="lightbox"]'
    ].join(', ');

    const DIALOG_CONTENT_SELECTOR = [
      'input',
      'textarea',
      'select',
      '[contenteditable="true"]',
      '.modal-content',
      '.modal-box',
      '.modal-card',
      '.modal-dialog',
      '.sm-modal',
      '.sm-dialog',
      '.sm-subdialog',
      '.camp-char-dialog',
      '.camp-building-dialog',
      '.nc-dialog-box',
      '#nc-cmdk-modal',
      '[role="dialog"]'
    ].join(', ');

    let lastDownTarget = null;
    let lastDownX = 0;
    let lastDownY = 0;
    let lastDownAt = 0;
    let lastDownStartedInsideDialog = false;
    let lastDownSelectionText = '';
    let maxDragDist = 0;
    let installed = false;

    function safeMatches(el, selector) {
      if (!el || el.nodeType !== 1 || typeof el.matches !== 'function') return false;
      try { return el.matches(selector); } catch (_) { return false; }
    }

    function safeClosest(el, selector) {
      if (!el || typeof el.closest !== 'function') return null;
      try { return el.closest(selector); } catch (_) { return null; }
    }

    function getSelectionText() {
      try {
        return String((window.getSelection && window.getSelection()?.toString?.()) || '');
      } catch (_) {
        return '';
      }
    }

    function isModalBackdrop(el) {
      if (!el || el.nodeType !== 1) return false;
      if (safeMatches(el, BACKDROP_SELECTOR)) return true;
      const tag = String(el.tagName || '').toUpperCase();
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'LABEL') {
        return false;
      }
      const clsAndId = `${el.className || ''} ${el.id || ''}`;
      if (/(modal|dialog|overlay|backdrop|lightbox)/i.test(clsAndId) && typeof el.querySelector === 'function') {
        const hasInnerDialog = Boolean(el.querySelector(
          '.modal-content, .modal-box, .modal-card, .modal-dialog, .sm-dialog, .sm-subdialog, .nc-dialog-box, .camp-char-dialog, .camp-building-dialog, [role="dialog"]'
        ));
        if (hasInnerDialog) return true;
      }
      return false;
    }

    function isInsideDialogContent(target, backdrop) {
      if (!target || target.nodeType !== 1) return false;
      if (backdrop && target === backdrop) return false;
      if (!isModalBackdrop(target) && (safeMatches(target, DIALOG_CONTENT_SELECTOR) || safeClosest(target, DIALOG_CONTENT_SELECTOR))) {
        return true;
      }
      if (backdrop && typeof backdrop.contains === 'function' && backdrop.contains(target) && target !== backdrop) {
        return true;
      }
      return false;
    }

    function resetDownState() {
      lastDownTarget = null;
      lastDownX = 0;
      lastDownY = 0;
      lastDownAt = 0;
      lastDownStartedInsideDialog = false;
      lastDownSelectionText = '';
      maxDragDist = 0;
    }

    function onPointerOrMouseDown(e) {
      const target = (e && e.target && e.target.nodeType === 3) ? e.target.parentNode : (e ? e.target : null);
      lastDownTarget = target || null;
      lastDownX = Number(e && e.clientX) || 0;
      lastDownY = Number(e && e.clientY) || 0;
      lastDownAt = Date.now();
      maxDragDist = 0;
      lastDownSelectionText = getSelectionText();
      lastDownStartedInsideDialog = Boolean(
        target &&
        !isModalBackdrop(target) &&
        (safeMatches(target, DIALOG_CONTENT_SELECTOR) || safeClosest(target, DIALOG_CONTENT_SELECTOR))
      );
    }

    function onPointerOrMouseMove(e) {
      if (!lastDownAt || !lastDownTarget) return;
      if (e && typeof e.buttons === 'number' && e.buttons === 0) return;
      const dx = (Number(e && e.clientX) || 0) - lastDownX;
      const dy = (Number(e && e.clientY) || 0) - lastDownY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDragDist) maxDragDist = dist;
    }

    function onClickCapture(e) {
      if (!e || !e.target) {
        resetDownState();
        return;
      }
      const target = e.target.nodeType === 3 ? e.target.parentNode : e.target;
      const downTarget = lastDownTarget;
      const hasRecentDown = Boolean(downTarget && lastDownAt > 0 && (Date.now() - lastDownAt) < 15000);
      const savedDownX = lastDownX;
      const savedDownY = lastDownY;
      const savedStartedInside = lastDownStartedInsideDialog;
      const savedDownSelection = lastDownSelectionText;
      const savedMaxDragDist = maxDragDist;

      resetDownState();

      if (!target || target.nodeType !== 1) return;

      const isBackdrop = isModalBackdrop(target);
      const isGenericDialogBackdrop = !isBackdrop &&
        hasRecentDown &&
        downTarget !== target &&
        typeof target.contains === 'function' &&
        target.contains(downTarget) &&
        savedStartedInside &&
        typeof target.querySelector === 'function' &&
        Boolean(target.querySelector(
          '.modal-content, .modal-box, .modal-card, .modal-dialog, .sm-dialog, .sm-subdialog, .nc-dialog-box, .camp-char-dialog, .camp-building-dialog, [role="dialog"]'
        ));

      if (!isBackdrop && !isGenericDialogBackdrop) return;
      if (!hasRecentDown) return;

      const clickDist = Math.hypot((Number(e.clientX) || 0) - savedDownX, (Number(e.clientY) || 0) - savedDownY);
      const effectiveDragDist = Math.max(clickDist, savedMaxDragDist);
      const selText = getSelectionText();
      const hasDraggedSelection = selText.trim().length > 0 && (
        selText !== savedDownSelection ||
        effectiveDragDist > 2 ||
        downTarget !== target ||
        savedStartedInside
      );

      const startedInsideRatherThanBackdrop = downTarget !== target && (
        (typeof target.contains === 'function' && target.contains(downTarget)) ||
        savedStartedInside ||
        isInsideDialogContent(downTarget, target)
      );
      const draggedPointer = effectiveDragDist > 6;

      if (startedInsideRatherThanBackdrop || draggedPointer || hasDraggedSelection) {
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        if (typeof e.preventDefault === 'function') e.preventDefault();
      }
    }

    function install() {
      if (installed) return;
      installed = true;
      document.addEventListener('pointerdown', onPointerOrMouseDown, true);
      document.addEventListener('mousedown', onPointerOrMouseDown, true);
      document.addEventListener('pointermove', onPointerOrMouseMove, true);
      document.addEventListener('mousemove', onPointerOrMouseMove, true);
      document.addEventListener('click', onClickCapture, true);
    }

    return { install, isModalBackdrop };
  })();
  PmModalDragGuard.install();

  // =========================================================================
  // Expose Global Singletons & Boot
  // =========================================================================
  window.PmDialog = PmDialog;
  window.PmToast = PmToast;
  window.PmCommandPalette = PmCommandPalette;
  window.PmUtilityRail = PmUtilityRail;
  window.PmConnectionBanner = PmConnectionBanner;
  window.PmSkeleton = PmSkeleton;
  window.PmModalDragGuard = PmModalDragGuard;

  function bootProductionUx() {
    ensureBaseStyles();
    PmCommandPalette._init();
    PmUtilityRail._init();
    PmConnectionBanner._init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootProductionUx);
  } else {
    bootProductionUx();
  }
})();
