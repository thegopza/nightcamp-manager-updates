'use strict';
// Legacy Upgrade Gate client reload shim — ensures any stale browser tab reloads into the Upgrade Gate.
if (typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') {
  window.location.reload();
}
