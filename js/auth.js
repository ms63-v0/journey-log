/* Journey Log — 구글 로그인 (Supabase Auth, PKCE)
   - 라이브러리 없이 Supabase Auth REST로 처리해요. 공개 키(publishable)만 쓰고, 세션은 이 기기 localStorage에 둬요.
   - 로그인하지 않아도 앱은 지금처럼 이 기기에서 그대로 써요. 로그인하면 cloud.js가 여행을 계정에 저장해요.
   - 설정: Supabase 대시보드 → Authentication → Providers → Google 켜기, URL Configuration에 사이트 주소 등록 (README 참고). */
(function (App) {
  'use strict';
  const CFG = window.TRIP_CONFIG || {};
  const AUTH_KEY = 'trips:auth';
  const PKCE_KEY = 'trips:pkce';
  const base = () => CFG.supabaseUrl.replace(/\/+$/, '') + '/auth/v1';
  const configured = () => !!(CFG.supabaseUrl && CFG.supabaseKey && CFG.googleLogin === true); // 설정을 마친 뒤 config.js에서 켜요
  const listeners = new Set();

  let session = read();
  function read() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } }
  function write(s) {
    session = s;
    try { if (s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ }
    listeners.forEach((fn) => fn(session));
  }

  /* ---------- PKCE ---------- */
  function randomVerifier() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const bytes = new Uint8Array(64);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  }
  function b64url(buf) {
    let s = '';
    new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const redirectUrl = () => location.origin + location.pathname;

  async function signIn() {
    if (!configured()) { App.toast('로그인 서버가 설정되지 않았어요.'); return; }
    if (!navigator.onLine) { App.toast('인터넷에 연결된 뒤 로그인해 주세요.'); return; }
    const verifier = randomVerifier();
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    try { localStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, at: Date.now(), back: location.hash || '#trips' })); } catch (e) { /* ignore */ }
    const q = new URLSearchParams({ provider: 'google', redirect_to: redirectUrl(), code_challenge: challenge, code_challenge_method: 's256' });
    location.assign(`${base()}/authorize?${q}`);
  }

  async function tokenRequest(grant, body) {
    const r = await fetch(`${base()}/token?grant_type=${grant}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.msg || j.error || `auth ${r.status}`); e.status = r.status; throw e; }
    return j;
  }
  function toSession(j) {
    const u = j.user || {};
    const m = u.user_metadata || {};
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      user: { id: u.id, email: u.email || m.email || '', name: m.full_name || m.name || '', avatar: m.avatar_url || m.picture || '' },
    };
  }

  /* 구글에서 돌아왔을 때 (?code=… 또는 ?error=…). 처리했으면 true → app.js가 깨끗한 주소로 다시 열어요. */
  async function handleRedirect() {
    const qs = new URLSearchParams(location.search);
    const hs = new URLSearchParams(location.hash.replace(/^#/, ''));
    const err = qs.get('error_description') || hs.get('error_description') || qs.get('error') || (hs.get('error') && hs.get('error'));
    const code = qs.get('code');
    if (!code && !err) return false;
    let pk = null;
    try { pk = JSON.parse(localStorage.getItem(PKCE_KEY) || 'null'); localStorage.removeItem(PKCE_KEY); } catch (e) { /* ignore */ }
    const back = (pk && pk.back) || '#trips';
    let msg = '';
    if (err) msg = '로그인하지 못했어요: ' + err.replace(/\+/g, ' ');
    else if (!pk || !pk.verifier) msg = '로그인을 이어가지 못했어요. 이 앱(또는 같은 브라우저)에서 다시 시도해 주세요.';
    else {
      try {
        write(toSession(await tokenRequest('pkce', { auth_code: code, code_verifier: pk.verifier })));
        msg = 'login-ok';
      } catch (e) { msg = '로그인하지 못했어요: ' + e.message; }
    }
    try { sessionStorage.setItem('trips:flash', msg); } catch (e) { /* ignore */ }
    location.replace(location.origin + location.pathname + back);
    return true;
  }

  /* 유효한 access token (만료 1분 전이면 새로 받음). 세션이 끝났으면 null */
  let refreshing = null;
  async function token() {
    if (!session) return null;
    if (session.expires_at * 1000 - Date.now() > 60e3) return session.access_token;
    if (!refreshing) {
      refreshing = (async () => {
        try {
          const j = await tokenRequest('refresh_token', { refresh_token: session.refresh_token });
          const next = toSession(j);
          if (!next.user.id) next.user = session.user;
          write(next);
          return next.access_token;
        } catch (e) {
          if (e.status === 400 || e.status === 401 || e.status === 403) {
            write(null);
            App.toast('로그인이 만료됐어요. 다시 로그인해 주세요. 이 기기 데이터는 그대로 있어요.');
            return null;
          }
          throw e;
        } finally { refreshing = null; }
      })();
    }
    return refreshing;
  }

  async function signOut() {
    const s = session;
    write(null);
    if (s && navigator.onLine) {
      try { await fetch(`${base()}/logout`, { method: 'POST', headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + s.access_token } }); } catch (e) { /* best effort */ }
    }
  }

  /* ---------- 화면 조각 ---------- */
  const GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  function avatarHTML(u) {
    const letter = App.esc(((u && (u.name || u.email)) || '?').trim().charAt(0).toUpperCase());
    return `<span class="avatar">${u && u.avatar ? `<img src="${App.esc(u.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<b>${letter}</b></span>`;
  }
  function buttonHTML(cls = '') {
    if (!configured()) return '';
    if (!session) return `<button type="button" class="btn g-btn ${cls}" data-act="auth-in">${GOOGLE_G}<span>Google로 로그인</span></button>`;
    const u = session.user;
    return `<button type="button" class="btn acct-chip ${cls}" data-act="auth-menu" aria-label="계정: ${App.esc(u.email)}">${avatarHTML(u)}<span>${App.esc(u.name || u.email)}</span></button>`;
  }

  App.on('auth-in', () => signIn());
  App.on('auth-menu', () => {
    if (!session) return;
    const u = session.user;
    App.UI.openSheet({
      title: '계정', cls: 'dialog',
      body: `<div class="acct-card">${avatarHTML(u)}<div><strong>${App.esc(u.name || '구글 계정')}</strong><span class="muted small">${App.esc(u.email)}</span></div></div>
        <p class="dialog-text small">여행이 이 계정에 저장돼서 같은 계정으로 로그인한 기기 어디서나 보여요.${App.Cloud ? `<br><span class="muted">${App.esc(App.Cloud.statusText())}</span>` : ''}</p>`,
      foot: `<button type="button" class="btn ghost danger-text" data-act="auth-out">로그아웃</button><button type="button" class="btn primary" data-close>닫기</button>`,
    });
  });
  App.on('auth-out', async () => {
    App.UI.closeTop();
    const ok = await App.UI.confirm({ title: '로그아웃', body: '이 기기에 저장된 여행은 그대로 남아요. 계정에 저장된 여행도 지워지지 않아요.', ok: '로그아웃' });
    if (!ok) return;
    if (App.Cloud) await App.Cloud.flush().catch(() => {});
    await signOut();
    try { sessionStorage.setItem('trips:flash', '로그아웃했어요'); } catch (e) { /* ignore */ }
    location.reload();
  });

  App.Auth = {
    configured, signIn, signOut, handleRedirect, token, buttonHTML, avatarHTML,
    signedIn: () => !!(session && session.access_token),
    user: () => (session ? session.user : null),
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(window.App);
