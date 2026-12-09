/* Journey Log — 앱 셸, 라우터, 테마, 시작 */
(function (App) {
  'use strict';
  const { S, icon, esc, jstNow, diffDays } = App;

  const NAV = [
    { id: 'trips', label: '내 여행', icon: 'suitcase', hash: '#trips' },
    { id: 'home', label: '동선', icon: 'map', hash: '#home' },
    { id: 'plan', label: '일정', icon: 'calendar', hash: '#plan' },
    { id: 'list', label: '리스트', icon: 'list', hash: '#list-food' },
    { id: 'info', label: '준비', icon: 'note', hash: '#info' },
  ];
  const VIEWS = () => ({ trips: App.Trips, home: App.Home, plan: App.Plan, list: App.List, info: App.Info });

  function applyTheme() {
    const t = S.get().meta.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    App.Geo.retheme();
    if (App.Home && App.router && App.router.current() === 'home') App.Home.onTheme();
    if (App.Trips && App.router && App.router.current() === 'trips') App.Trips.refresh();
  }

  function dday() {
    const dates = S.tripDates();
    const today = jstNow().date;
    if (today < dates[0]) return `D-${diffDays(today, dates[0])}`;
    if (today > dates[dates.length - 1]) return '여행 끝';
    return `${dates.indexOf(today) + 1}일차`;
  }

  const APP_NAME = 'Journey Log';
  const tripName = () => S.get().trip.title || '여행';

  function shell() {
    const app = document.getElementById('app');
    app.innerHTML = `
      <aside class="rail">
        <a class="brand" href="#trips" aria-label="내 여행으로">
          <span class="brand-mark is-app" lang="ja">旅</span>
          <span class="brand-txt"><strong>${APP_NAME}</strong><span>나의 여행 기록</span></span>
        </a>
        <button type="button" class="trip-pick" data-act="trip-switch" aria-label="여행 바꾸기">
          <span class="brand-mark" lang="${App.langAttr()}" data-trip-mark>${esc(S.mark())}</span>
          <span class="trip-pick-txt"><strong data-trip-title>${esc(tripName())}</strong><span class="mono" data-trip-range></span></span>
          ${icon('swap')}
        </button>
        <nav class="rail-nav" aria-label="주 메뉴">
          ${NAV.map((n) => `<a href="${n.hash}" class="nav-a" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}
        </nav>
        <div class="rail-cats">
          <p class="eyebrow">리스트</p>
          ${App.CATS.map((c) => `<a href="#list-${c.id}" class="rail-cat" data-navcat="${c.id}" style="--cc:${c.color}"><i></i>${c.label}<b class="mono" data-railcount="${c.id}"></b></a>`).join('')}
        </div>
        <div class="rail-foot">
          <span class="dday-pill" data-dday></span>
          <span class="save-state"><i></i><span data-save-state>${S.saveState()}</span></span>
        </div>
      </aside>
      <header class="topbar">
        <a class="brand is-app" href="#trips" aria-label="${APP_NAME}"><span class="brand-mark is-app" lang="ja">旅</span><strong>${APP_NAME}</strong></a>
        <button type="button" class="brand is-trip" data-act="trip-switch" aria-label="여행 바꾸기">
          <span class="brand-mark" lang="${App.langAttr()}" data-trip-mark>${esc(S.mark())}</span><strong data-trip-title>${esc(tripName())}</strong>${icon('down')}
        </button>
        <span class="grow"></span>
        <span class="clock mono" data-clock></span>
        <span class="dday-pill" data-dday></span>
      </header>
      <main class="view" id="view" tabindex="-1"></main>
      <nav class="tabbar" aria-label="주 메뉴">
        ${NAV.map((n) => `<a href="${n.hash}" class="tab-a" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}
      </nav>`;
    updateChrome();
  }
  function updateChrome() {
    const dates = S.tripDates();
    document.querySelectorAll('[data-dday]').forEach((el) => (el.textContent = dday()));
    document.querySelectorAll('[data-trip-range]').forEach((el) => (el.textContent = `${App.mdDot(dates[0])} – ${App.mdDot(dates[dates.length - 1])}`));
    document.querySelectorAll('[data-railcount]').forEach((el) => (el.textContent = S.places(el.dataset.railcount).length || ''));
    const tz = App.loc().tz;
    document.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = `현지 ${jstNow().hm}`; el.title = `현지 시각 (${tz.replace(/_/g, ' ')})`; });
    document.querySelectorAll('[data-trip-title]').forEach((el) => (el.textContent = tripName()));
    document.querySelectorAll('[data-trip-mark]').forEach((el) => (el.textContent = S.mark()));
    document.title = App.router && App.router.current() === 'trips' ? APP_NAME : `${tripName()} · ${APP_NAME}`;
  }

  /* ---------- 라우터 ---------- */
  let current = null, currentName = '', currentKey = '';
  function parse() {
    const h = location.hash.replace(/^#/, '');
    const [name, arg] = h.split('-');
    if (!S.hasTrip()) return { name: 'trips', arg: undefined };   // 여행이 없으면 내 여행 화면만
    return VIEWS()[name] ? { name, arg } : { name: 'trips', arg: undefined };
  }
  function sync() {
    if (App.UI.layers.length) return; // 시트가 열려 있으면 화면 전환을 미룸
    if (!document.getElementById('view')) return; // 로그인 화면
    const r = parse();
    const key = `${r.name}-${r.arg || ''}`;
    if (key === currentKey) return;
    const view = document.getElementById('view');
    if (current && currentName === r.name && current.update) {
      currentKey = key;
      current.update(r.arg);
    } else {
      if (current && current.unmount) current.unmount();
      current = VIEWS()[r.name];
      currentName = r.name;
      currentKey = key;
      view.innerHTML = '';
      document.documentElement.dataset.route = r.name;
      updateChrome();
      current.mount(view, r.arg);
      window.scrollTo(0, 0);
    }
    document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === r.name;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-navcat]').forEach((a) => a.classList.toggle('on', r.name === 'list' && a.dataset.navcat === (r.arg || 'food')));
  }
  App.router = { sync, current: () => currentName };
  App.applyTheme = applyTheme;

  /* ---------- 로그인 화면 (계정마다 여행이 따로 저장돼요) ---------- */
  function takeFlash() {
    let flash = null;
    try { flash = sessionStorage.getItem('trips:flash'); sessionStorage.removeItem('trips:flash'); } catch (e) { /* ignore */ }
    return flash;
  }
  function welcome() {
    document.title = APP_NAME;
    document.documentElement.dataset.route = 'welcome';
    const feat = (ic, t, d) => `<li>${icon(ic)}<div><strong>${t}</strong><span>${d}</span></div></li>`;
    document.getElementById('app').innerHTML = `
      <main class="welcome">
        <div class="wl-card">
          <div class="wl-cover cover" aria-hidden="true"><span class="cover-mark" lang="ja">旅</span></div>
          <h1 class="wl-title">${APP_NAME}</h1>
          <p class="wl-lead">가고 싶은 곳을 모으고, 하루하루 동선을 짜고,<br>다녀온 여행을 한곳에 남겨요.</p>
          <ul class="wl-feats">
            ${feat('suitcase', '여행마다 따로', '도시만 고르면 통화 · 현지 시간 · 준비 목록을 맞춰 드려요')}
            ${feat('map', '지도 위 동선', '저장한 장소와 하루 일정을 지도에서 한눈에')}
            ${feat('globe', '내 발자취', '다녀온 나라와 장소가 차곡차곡 쌓여요')}
          </ul>
          <div class="wl-cta">${App.Auth.buttonHTML('wl-google')}</div>
          <p class="wl-fine">처음이면 Google 계정으로 바로 가입돼요. 여행은 계정마다 따로 저장돼서 다른 사람에게 보이지 않아요. <a href="privacy.html">개인정보처리방침</a></p>
        </div>
      </main>`;
    const flash = takeFlash();
    if (flash && flash !== 'login-ok') setTimeout(() => App.toast(flash), 300);
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ---------- 시작 ---------- */
  async function start() {
    // 구글 로그인에서 돌아온 경우: 토큰을 받고 깨끗한 주소로 다시 열어요
    if (App.Auth && (await App.Auth.handleRedirect())) return;
    if (App.Auth && App.Auth.configured()) {
      if (!App.Auth.signedIn()) { welcome(); return; }
      S.useAccount(App.Auth.user());   // 이 계정의 저장 공간만 열어요
    }
    if (!window.L) {
      document.getElementById('app').innerHTML = '<p class="boot-error">지도 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.</p>';
      return;
    }
    S.load();
    document.documentElement.toggleAttribute('data-notrip', !S.hasTrip());
    if (S.hasTrip()) App.Sync.init();
    if (history.state && history.state.layer) history.replaceState({ layer: 0 }, '');
    shell();
    applyTheme();
    window.addEventListener('hashchange', sync);
    sync();
    S.subscribe(() => {
      updateChrome();
      if (current && current.refresh) current.refresh();
      App.UI.refreshLayers();
    });
    window.addEventListener('resize', App.debounce(() => { if (current && current.resize) current.resize(); }, 200));
    App.Sync.paint();
    if (App.Cloud) App.Cloud.init();
    const flash = takeFlash();
    if (flash) setTimeout(() => App.toast(flash === 'login-ok' ? (S.hasTrip() ? '로그인했어요. 여행을 계정과 맞추는 중이에요.' : '환영해요! 첫 여행을 만들어 보세요.') : flash), 300);
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker', e));
    }
    setInterval(() => {
      updateChrome();
      if (currentName === 'home' && !App.UI.layers.length && current.tick) current.tick();
    }, 60 * 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window.App);
