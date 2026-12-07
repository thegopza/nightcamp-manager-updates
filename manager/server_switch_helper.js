'use strict';

const KNOWN_NC_SERVERS = [
  { id: 'nightfall', no: 3, name: 'Nightfall', url: 'https://d2997ztpjqsywh.cloudfront.net', status: 'open', from: 'list' },
  { id: 'moonlight', no: 4, name: 'Moonlight', url: 'https://d2a61hdgyafpnr.cloudfront.net', status: 'open', from: 'list' },
  { id: 'stardust', no: 5, name: 'Stardust', url: 'https://dyshge8p0zgba.cloudfront.net', status: 'open', from: 'list' },
  { id: 'sunflare', no: 6, name: 'Sunflare', url: 'https://d1feuao0oi57id.cloudfront.net', status: 'open', from: 'list' }
];

const EXTRA_KNOWN_ORIGIN_MAP = {
  'https://d16451u9424p9b.cloudfront.net': 'Moonlight',
  'https://d1usbv5dlg0l6l.cloudfront.net': 'Stardust',
  'https://d3r3u4zj8ommjo.cloudfront.net': 'Nightfall',
  'https://dnz5iv5aadxe3.cloudfront.net': 'Sunflare'
};

function normalizeServerName(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (
    low === '-' || low === 'auto' || low === 'อัตโนมัติ' || low === 'aetheria-main' ||
    low === 'undefined' || low === 'null' || low.startsWith('อัตโนมัติ')
  ) return '';
  if (low === 'moonlight' || low.includes('moonlight') || low === 's1' || /^s1\b/.test(low)) return 'Moonlight';
  if (low === 'stardust' || low.includes('stardust') || low === 's2' || /^s2\b/.test(low)) return 'Stardust';
  if (low === 'nightfall' || low.includes('nightfall') || low === 's3' || /^s3\b/.test(low)) return 'Nightfall';
  if (low === 'sunflare' || low.includes('sunflare') || low === 's4' || /^s4\b/.test(low)) return 'Sunflare';
  return s;
}

function buildDetectLiveServerSnippet() {
  const knownJson = JSON.stringify(KNOWN_NC_SERVERS);
  const extraOriginJson = JSON.stringify(EXTRA_KNOWN_ORIGIN_MAP);
  return `
    const __ncKnownServers = ${knownJson};
    const __ncExtraOrigins = ${extraOriginJson};
    const __normNcSrv = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return '';
      const low = s.toLowerCase();
      if (low === '-' || low === 'auto' || low === 'อัตโนมัติ' || low === 'aetheria-main' || low === 'undefined' || low === 'null' || low.startsWith('อัตโนมัติ')) return '';
      if (low === 'moonlight' || low.includes('moonlight') || low === 's1' || /^s1\\b/.test(low)) return 'Moonlight';
      if (low === 'stardust' || low.includes('stardust') || low === 's2' || /^s2\\b/.test(low)) return 'Stardust';
      if (low === 'nightfall' || low.includes('nightfall') || low === 's3' || /^s3\\b/.test(low)) return 'Nightfall';
      if (low === 'sunflare' || low.includes('sunflare') || low === 's4' || /^s4\\b/.test(low)) return 'Sunflare';
      return s;
    };
    const detectLiveServerName = () => {
      try {
        const O = window.NC?.Online;
        const origin = String(O?.origin || '').replace(/\\/+$/, '').toLowerCase();
        if (origin) {
          const fromHost = __normNcSrv(origin);
          if (fromHost && (fromHost === 'Moonlight' || fromHost === 'Stardust' || fromHost === 'Nightfall' || fromHost === 'Sunflare')) {
            return fromHost;
          }
          if (__ncExtraOrigins[origin]) return __ncExtraOrigins[origin];
          const dynList = Array.isArray(window.NC?.ServerSelect?.list) ? window.NC.ServerSelect.list : [];
          const dynMatch = dynList.find(s => String(s?.url || '').replace(/\\/+$/, '').toLowerCase() === origin);
          if (dynMatch && dynMatch.name) return __normNcSrv(dynMatch.name);
          const knownMatch = __ncKnownServers.find(s => s.url.toLowerCase() === origin);
          if (knownMatch) return __normNcSrv(knownMatch.name);
        }
        const domTxt = (
          document.querySelector('#sq [data-f="srvn"]')?.textContent ||
          document.querySelector('.cs-acct .cs-srv span')?.textContent ||
          ''
        ).replace(/^เซิร์ฟเวอร์\\s*:\\s*/i, '').trim();
        if (domTxt && !/cloudfront\\.net/i.test(domTxt)) return __normNcSrv(domTxt);
        if (O?.origin && window.NC?.ServerSelect?.label) {
          const lbl = String(window.NC.ServerSelect.label(O.origin) || '').trim();
          if (lbl && !/cloudfront\\.net/i.test(lbl)) return __normNcSrv(lbl);
        }
      } catch (_) {}
      return '';
    };
  `;
}

function buildSwitchServerAndLogoutJs(targetServerName, { forceSwitch = true, allowWhileAutoLoginOff = false } = {}) {
  const targetSrv = normalizeServerName(targetServerName || '');
  return `(async () => {
    try {
      const targetSrv = ${JSON.stringify(targetSrv)};
      ${buildDetectLiveServerSnippet()}

      let cfg = {};
      try {
        cfg = window.__authConfig || JSON.parse(localStorage.getItem('pelican_auth_cfg') || '{}') || {};
      } catch (_) {
        cfg = {};
      }
      if (targetSrv) {
        cfg.serverName = targetSrv;
        cfg.serverEditedAt = 0;
        window.__authConfig = cfg;
        try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(cfg)); } catch (_) {}
        try {
          const sel = document.getElementById('p-auth-server');
          if (sel) sel.value = targetSrv;
        } catch (_) {}
      }

      const liveServer = detectLiveServerName();
      if (!targetSrv || !liveServer || liveServer === targetSrv) {
        return { ok: true, switched: false, liveServer, targetServer: targetSrv };
      }

      const forceSwitch = ${Boolean(forceSwitch)};
      const allowWhileAutoLoginOff = ${Boolean(allowWhileAutoLoginOff)};
      if (!forceSwitch) {
        const busyOrDisabled = Boolean(
          (!allowWhileAutoLoginOff && cfg.enabled === false) ||
          window.__isConsolidating ||
          window.__isPartyGearTrading ||
          window.__stealthMarketBusy ||
          (window.__charRenewState && window.__charRenewState.active) ||
          (window.__gemRushState && window.__gemRushState.enabled) ||
          window.__ncAccountBannedReason ||
          document.querySelector('#sq .win[data-sq="humancheck"]:not([hidden]), .hc-root:not([hidden])')
        );
        if (busyOrDisabled) {
          return { ok: true, switched: false, skipped: 'busy_or_disabled', liveServer, targetServer: targetSrv };
        }
      }

      if (window.__isBotRunning && typeof window.stopMasterBot === 'function') {
        try { window.stopMasterBot(); } catch (_) {}
      }

      let leftWorld = false;
      const O = window.NC?.Online;
      const onlineSt = String(O?.status || '');
      const isConnectedOrWorld = Boolean(
        window.NC?.OnlineWorld?.ready === true ||
        window.NC?.OnlineLobby?.entered === true ||
        ['online', 'reconnecting', 'connecting', 'syncing', 'checking', 'transferring', 'channel'].includes(onlineSt)
      );
      if (isConnectedOrWorld) {
        leftWorld = true;
        try {
          if (O?.socket && O.socket.open && O.matchId && typeof O.socket.leaveMatch === 'function') {
            await O.socket.leaveMatch(O.matchId);
          }
        } catch (_) {}
        try { O?.forgetMachine?.(); } catch (_) {}
        try { O?.stop?.(); } catch (_) {}
      }

      let loggedOut = false;
      const acct = O?.account;
      if (acct && acct.kind && acct.kind !== 'device' && typeof O?.logout === 'function') {
        try { await O.logout(); } catch (_) {}
        loggedOut = true;
        await new Promise(r => setTimeout(r, 250));
      }
      try { O?.forgetAccount?.(); } catch (_) {}

      try {
        if (window.sessionStorage) {
          window.sessionStorage.removeItem('aetheria.session');
          window.sessionStorage.removeItem('nightcamp.online.tabserver');
          window.sessionStorage.removeItem('nightcamp.online.srvpicked');
          window.sessionStorage.removeItem('nightcamp.online.resume');
        }
      } catch (_) {}
      try {
        localStorage.removeItem('nightcamp.online.server');
        localStorage.removeItem('nightcamp.online.lastPlayed');
      } catch (_) {}

      let srvList = (Array.isArray(window.NC?.ServerSelect?.list) && window.NC.ServerSelect.list.length > 0)
        ? window.NC.ServerSelect.list
        : null;
      if (!srvList && typeof window.NC?.OnlineServers?.list === 'function') {
        try { srvList = await window.NC.OnlineServers.list(); } catch (_) {}
      }
      const liveSrvList = Array.isArray(srvList) ? srvList : [];

      const wantLow = targetSrv.toLowerCase();
      const matchSrv = liveSrvList.find(s => String(s?.name || s?.id || '').trim().toLowerCase() === wantLow)
        || liveSrvList.find(s => String(s?.name || s?.id || '').trim().toLowerCase().includes(wantLow))
        || null;

      window.__ncLastFailedAuthKey = '';
      const doSwitch = () => {
        if (matchSrv && matchSrv.status !== 'maintenance' && matchSrv.state !== 'maintenance' && typeof window.NC?.OnlineServers?.pick === 'function') {
          try {
            window.NC.OnlineServers.pick(Object.assign({ from: 'list' }, matchSrv));
            if (window.NC?.ServerSelect?.open && typeof window.NC.ServerSelect.close === 'function') {
              window.NC.ServerSelect.close();
            }
            return;
          } catch (_) {}
        }
        if (isConnectedOrWorld) {
          try {
            const U = window.NC?.OnlineUpdate;
            if (U && typeof U.leave === 'function') U.leave();
            else window.location.reload();
          } catch (_) {
            try { window.location.reload(); } catch (__) {}
          }
          return;
        }
        if (typeof window.NC?.ServerSelect?.show === 'function') {
          try { window.NC.ServerSelect.show(); } catch (_) {}
        }
      };

      if (isConnectedOrWorld) {
        // Delay navigation slightly so /api/eval resolves before page reload interrupts it.
        setTimeout(doSwitch, 120);
      } else {
        doSwitch();
        if (cfg.enabled !== false && typeof window.executeAutoLogin === 'function') {
          setTimeout(() => {
            try { window.executeAutoLogin(true); } catch (_) {}
          }, 550);
        }
      }

      return { ok: true, switched: true, leftWorld, loggedOut, fromServer: liveServer, toServer: targetSrv, reloading: isConnectedOrWorld };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })()`;
}

module.exports = {
  KNOWN_NC_SERVERS,
  normalizeServerName,
  buildDetectLiveServerSnippet,
  buildSwitchServerAndLogoutJs
};
