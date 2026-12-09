/* Journey Log — 내 여행 (앱 첫 화면)
   - 다가오는(또는 지금 진행 중인) 여행을 커버 사진과 함께 크게 보여 주고, 바로가기로 동선·일정·리스트·준비에 들어가요.
   - 다가오는 / 지난 여행을 나눠 보고, 누적 기록(여행 · 나라 · 여행한 날 · 방문한 곳), 내 발자취 지도, 카테고리별 방문을 보여 줘요.
   - 통계는 직접 입력한 데이터만 세요. 예시 데이터(sample)는 빼요.
   - '방문'은 장소에 방문 체크를 했거나, 그 장소가 들어간 일정을 완료 체크한 경우예요. */
(function (App) {
  'use strict';
  const { S, UI, esc, icon, CATS, DOW_KO, diffDays, dateRange, mdDot, hasLoc, addDays } = App;

  let root = null, map = null;
  let tab = null; // 'up' | 'past'

  /* ---------- 계산 ---------- */
  function phaseOf(t) {
    const dates = dateRange(t.start, t.end);
    const today = App.jstNow(t).date;
    if (!dates.length) return { k: 'before', d: 0, dates };
    if (today < dates[0]) return { k: 'before', d: diffDays(today, dates[0]), dates };
    if (today > dates[dates.length - 1]) return { k: 'after', dates, ago: diffDays(dates[dates.length - 1], today) };
    return { k: 'during', idx: dates.indexOf(today), dates };
  }
  function statsOf(d) {
    const ph = phaseOf(d.trip);
    const places = d.places.filter((p) => !p.sample);
    const items = ph.dates.flatMap((date) => ((d.days[date] || {}).items || [])).filter((i) => !i.sample);
    const doneIds = new Set(items.filter((i) => i.done && i.placeId).map((i) => i.placeId));
    const isVisited = (p) => !!(p.visited || doneIds.has(p.id));
    const visited = places.filter(isVisited);
    const daysGone = ph.k === 'after' ? ph.dates.length : ph.k === 'during' ? ph.idx + 1 : 0;
    const cl = d.info.checklist || [];
    return {
      ph, places, items, visited, isVisited,
      itemsDone: items.filter((i) => i.done).length,
      days: ph.dates.length, daysGone,
      prep: { done: cl.filter((c) => c.done).length, all: cl.length },
      sampleOnly: !!d.meta.sample && !places.length,
      country: App.loc(d.trip).country,
    };
  }
  const byStart = (dir) => (a, b) => dir * a.data.trip.start.localeCompare(b.data.trip.start);
  const nights = (n) => (n <= 1 ? '당일' : `${n - 1}박 ${n}일`);
  const dayLabel = (ds) => `${mdDot(ds)} (${DOW_KO[App.dowOf(ds)]})`;

  /* ---------- 화면 조각 ---------- */
  function statusText(ph) {
    if (ph.k === 'before') return ph.d === 0 ? '오늘 출발' : `D-${ph.d}`;
    if (ph.k === 'during') return `여행 중 · ${ph.idx + 1}일차`;
    return '다녀옴';
  }
  const badge = (ph) => `<span class="tr-badge is-${ph.k} ${ph.k === 'before' ? 'mono' : ''}">${statusText(ph)}</span>`;
  const where = (cc) => (cc ? `${App.Loc.flag(cc)} ${esc(App.Loc.countryName(cc))}` : '');

  // 커버: 사진이 있으면 사진, 없으면 하카타오리 줄무늬 위에 세로 글자 (사진은 나중에 찾아지면 그 자리에 들어가요)
  function coverHTML(t, cls = '') {
    const tr = t.data.trip;
    const file = App.Loc.coverFile(t.id, tr);
    return `<span class="cover ${cls}" data-cover-for="${esc(t.id)}" aria-hidden="true">
      <span class="cover-mark" lang="${App.langAttr(tr)}">${esc(S.markOf(tr, t.id))}</span>
      ${file ? `<img src="${esc(App.Loc.coverUrl(file, cls === 'is-hero' ? 1280 : 240))}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}
    </span>`;
  }
  function heroHTML(t) {
    const tr = t.data.trip, s = t.s, ph = s.ph;
    const first = ph.dates[0], last = ph.dates[ph.dates.length - 1];
    const kicker = ph.k === 'during' ? '지금 여행 중' : ph.k === 'before' ? '다가오는 여행' : '최근 여행';
    const file = App.Loc.coverFile(t.id, tr);
    const pct = s.prep.all ? Math.round((s.prep.done / s.prep.all) * 100) : 0;
    const big = ph.k === 'before' ? `<b class="mono">${ph.d === 0 ? 'D-DAY' : `D-${ph.d}`}</b><span>${ph.d === 0 ? '오늘 출발해요' : '출발까지'}</span>`
      : ph.k === 'during' ? `<b class="mono">${ph.idx + 1}<small>/${ph.dates.length}</small></b><span>일차 · 여행 중</span>`
      : `<b>${ph.ago <= 1 ? '어제' : `${ph.ago}일 전`}</b><span>돌아왔어요</span>`;
    const go = (hash, ic, label) => `<button type="button" class="quick" data-act="trip-go" data-id="${esc(t.id)}" data-hash="${hash}"><span class="quick-ic">${icon(ic)}</span><span>${label}</span></button>`;
    return `<article class="hero is-${ph.k}">
      <button type="button" class="hero-media" data-act="trip-open" data-id="${esc(t.id)}" aria-label="${esc(tr.title || '여행')} 열기">
        ${coverHTML(t, 'is-hero')}
        <span class="hero-chip">${statusText(ph)}</span>
      </button>
      <div class="hero-body">
        <div class="hero-top">
          <div class="hero-txt">
            <p class="hero-kicker">${kicker}${s.country ? ` · ${where(s.country)}` : ''}</p>
            <h2>${esc(tr.title || '이름 없는 여행')}</h2>
            <p class="hero-dates"><span class="mono">${first ? dayLabel(first) : ''}</span> — <span class="mono">${last ? dayLabel(last) : ''}</span> · ${nights(s.days)}</p>
          </div>
          <div class="hero-count">${big}</div>
        </div>
        <div class="hero-meter">
          <span class="hm-l">준비</span><span class="tr-bar"><i style="width:${pct}%"></i></span><span class="hm-n mono">${s.prep.done}/${s.prep.all}</span>
        </div>
        <div class="hero-nums"><span>장소 <b class="mono">${s.places.length}</b></span><span>일정 <b class="mono">${s.items.length}</b></span><span>방문 <b class="mono">${s.visited.length}</b></span>${s.sampleOnly ? '<span class="tr-tag">예시 데이터</span>' : ''}</div>
        <nav class="hero-quick" aria-label="바로가기">
          ${go('#home', 'map', '동선')}${go('#plan', 'calendar', '일정')}${go('#list-food', 'list', '리스트')}${go('#info', 'note', '준비')}
        </nav>
      </div>
      <a class="hero-credit" data-credit-for="${esc(t.id)}" href="${esc(App.Loc.coverPage(file))}" target="_blank" rel="noopener" ${file ? '' : 'hidden'}>사진 · Wikimedia Commons</a>
    </article>`;
  }
  function emptyHero() {
    return `<article class="hero is-empty">
      <div class="hero-media"><span class="cover is-hero"><span class="cover-mark" lang="ja">旅</span></span></div>
      <div class="hero-body">
        <p class="hero-kicker">${App.Auth && App.Auth.signedIn() ? `${esc((App.Auth.user().name || '').split(' ')[0] || '여행자')}님, 반가워요` : '첫 여행'}</p>
        <h2>어디로 떠나세요?</h2>
        <p class="hero-dates">도시를 고르면 나라 · 통화 · 현지 시간 · 준비 목록까지 알아서 맞춰 드려요.</p>
        <button type="button" class="btn primary pill" data-act="trip-add">${icon('plus')}새 여행 계획하기</button>
      </div>
    </article>`;
  }
  function statsHTML(all) {
    const sum = (f) => all.reduce((a, t) => a + f(t.s), 0);
    const countries = new Set(all.map((t) => t.s.country).filter(Boolean));
    const cell = (label, value, unit, sub) => `<div class="st-cell"><span class="st-l">${label}</span><strong><span class="mono">${value}</span><small>${unit}</small></strong><span class="st-s">${sub}</span></div>`;
    const done = all.filter((t) => t.s.ph.k === 'after').length;
    return `<section class="st-strip" aria-label="누적 기록">
      ${cell('여행', all.length, '번', `다녀옴 ${done}`)}
      ${cell('나라', countries.size, '곳', [...countries].slice(0, 4).map(App.Loc.flag).join(' ') || '—')}
      ${cell('여행한 날', sum((s) => s.daysGone), '일', `계획 ${sum((s) => s.days)}일`)}
      ${cell('방문', sum((s) => s.visited.length), '곳', `저장 ${sum((s) => s.places.length)}곳`)}
    </section>`;
  }
  function rowHTML(t) {
    const tr = t.data.trip, s = t.s;
    const first = s.ph.dates[0], last = s.ph.dates[s.ph.dates.length - 1];
    return `<button type="button" class="tr-row ${t.current ? 'is-current' : ''}" data-act="trip-open" data-id="${esc(t.id)}">
      ${coverHTML(t, 'is-thumb')}
      <span class="tr-row-body">
        <strong>${esc(tr.title || '이름 없는 여행')}</strong>
        <span class="tr-row-dates"><span class="mono">${first ? mdDot(first) : ''}</span> — <span class="mono">${last ? mdDot(last) : ''}</span> · ${nights(s.days)}${first ? ` · <span class="mono">${first.slice(0, 4)}</span>` : ''}</span>
        <span class="tr-row-meta">${s.country ? `${where(s.country)} · ` : ''}장소 ${s.places.length} · 방문 ${s.visited.length}${t.current ? ' · <em>보고 있는 여행</em>' : ''}${s.sampleOnly ? ' · 예시' : ''}</span>
      </span>
      ${badge(s.ph)}
    </button>`;
  }
  function catsHTML(all) {
    const rows = CATS.map((c) => {
      let n = 0, v = 0;
      all.forEach((t) => t.s.places.forEach((p) => { if (p.cat === c.id) { n++; if (t.s.isVisited(p)) v++; } }));
      return { c, n, v };
    });
    if (!rows.some((r) => r.n)) return `<p class="muted small">아직 저장한 장소가 없어요. 여행의 리스트 탭에서 장소를 추가하면 여기서 카테고리별로 모여요.</p>`;
    const max = Math.max(...rows.map((r) => r.n));
    return `<ul class="tr-cats">${rows.map(({ c, n, v }) => `<li style="--cc:${c.color}">
      <span class="tr-cat-l">${icon(c.id === 'visit' ? 'landmark' : c.icon)}${esc(c.label)}</span>
      <span class="tr-cat-track" aria-hidden="true"><i class="all" style="width:${max ? (n / max) * 100 : 0}%"></i><i class="done" style="width:${max ? (v / max) * 100 : 0}%"></i></span>
      <span class="tr-cat-n mono">${v}<small>/${n}</small></span></li>`).join('')}</ul>
      <p class="muted small tr-cat-note"><i class="lg-solid"></i>방문 <i class="lg-soft"></i>저장만</p>`;
  }

  function render() {
    if (!root) return;
    const all = S.tripList().map((t) => Object.assign(t, { s: statsOf(t.data) }));
    const during = all.filter((t) => t.s.ph.k === 'during').sort(byStart(1));
    const before = all.filter((t) => t.s.ph.k === 'before').sort(byStart(1));
    const after = all.filter((t) => t.s.ph.k === 'after').sort(byStart(-1));
    const up = [...during, ...before];
    const feature = during[0] || before[0] || after[0] || null;
    if (!tab || (tab === 'up' && !up.length && after.length) || (tab === 'past' && !after.length && up.length)) tab = up.length || !after.length ? 'up' : 'past';
    const list = tab === 'up' ? up : after;
    const today = App.nowIn('Asia/Seoul');
    const [, mm, dd] = today.date.split('-').map(Number);
    const auth = App.Auth && App.Auth.configured();
    const signed = auth && App.Auth.signedIn();
    const login = auth && !signed
      ? `<div class="jl-login"><div><strong>로그인하고 어디서나 보기</strong><p>구글 계정에 여행이 저장돼서 폰과 PC에서 똑같이 보여요.</p></div>${App.Auth.buttonHTML('sm')}</div>` : '';
    root.innerHTML = `<div class="trips-page">
      <header class="jl-head">
        <div><p class="jl-date">${mm}월 ${dd}일 ${DOW_KO[today.dow]}요일</p><h1>내 여행</h1></div>
        <div class="jl-acts">
          <span class="save-state"><i></i><span data-save-state>${S.saveState()}</span></span>
          ${signed ? `<button type="button" class="circle-btn" data-act="auth-menu" aria-label="계정">${App.Auth.avatarHTML(App.Auth.user())}</button>` : ''}
          <button type="button" class="circle-btn is-primary" data-act="trip-add" aria-label="새 여행 만들기">${icon('plus')}</button>
        </div>
      </header>
      ${login}
      <div class="tr-grid">
        <div class="tr-main">
          ${feature ? heroHTML(feature) : emptyHero()}
          <section class="tr-sec">
            <div class="tr-sec-h">
              <h2>여행 목록</h2>
              <div class="seg-ctl" role="tablist" aria-label="여행 나눠 보기">
                <button type="button" role="tab" class="${tab === 'up' ? 'on' : ''}" aria-selected="${tab === 'up'}" data-act="trip-tab" data-tab="up">다가오는 <b class="mono">${up.length}</b></button>
                <button type="button" role="tab" class="${tab === 'past' ? 'on' : ''}" aria-selected="${tab === 'past'}" data-act="trip-tab" data-tab="past">지난 여행 <b class="mono">${after.length}</b></button>
              </div>
            </div>
            <div class="tr-rows">${list.length ? list.map(rowHTML).join('') : `<p class="tr-none">${tab === 'up' ? '계획 중인 여행이 없어요.' : '아직 다녀온 여행이 없어요.'}</p>`}</div>
            <button type="button" class="tr-new" data-act="trip-add"><span class="tr-new-ic">${icon('plus')}</span><span><strong>새 여행 계획하기</strong><small>도시만 고르면 통화 · 시간 · 준비 목록을 맞춰 드려요</small></span></button>
          </section>
        </div>
        <div class="tr-side">
          ${statsHTML(all)}
          <section class="card-sec tr-map-sec">
            <h2 class="sec-h">${icon('globe')}내 발자취</h2>
            <div class="tr-map map" id="trMap"></div>
            <p class="muted small tr-map-note"><i class="lg-solid"></i>방문한 곳 <i class="lg-soft"></i>저장만 한 곳 · 핀을 누르면 어느 여행인지 보여요</p>
          </section>
          <section class="card-sec">
            <h2 class="sec-h">${icon('check')}카테고리별 방문</h2>
            ${catsHTML(all)}
          </section>
        </div>
      </div>
    </div>`;
    if (App.Cloud) App.Cloud.paint();
    drawMap(all);
    fillCovers(root, all);
  }

  // 사진 정보가 없는 여행은 이름으로 대표 사진을 찾아서 그 자리에 넣어요 (이 기기에만 기억)
  function fillCovers(scope, all) {
    all.forEach((t) => {
      if (App.Loc.coverFile(t.id, t.data.trip)) return;
      App.Loc.findCover(t.id, t.data.trip).then((file) => {
        if (!file || !scope || !scope.isConnected) return;
        scope.querySelectorAll(`[data-cover-for="${CSS.escape(t.id)}"]`).forEach((el) => {
          if (el.querySelector('img')) return;
          const hero = el.classList.contains('is-hero');
          el.insertAdjacentHTML('beforeend', `<img src="${esc(App.Loc.coverUrl(file, hero ? 1280 : 240))}" alt="" decoding="async" onerror="this.remove()">`);
        });
        scope.querySelectorAll(`[data-credit-for="${CSS.escape(t.id)}"]`).forEach((a) => { a.href = App.Loc.coverPage(file); a.hidden = false; });
      });
    });
  }

  function drawMap(all) {
    App.Geo.destroyMap(map); map = null;
    const el = root.querySelector('#trMap');
    if (!el || !window.L) return;
    map = App.Geo.createMap(el, { zoom: 4, scrollWheelZoom: false });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const pts = [];
    all.forEach((t) => {
      const title = t.data.trip.title || '여행';
      t.s.places.filter(hasLoc).forEach((p) => {
        const v = t.s.isVisited(p);
        L.marker([p.lat, p.lng], { icon: App.Geo.dotIcon(p.cat), opacity: v ? 1 : 0.45, title: p.name, zIndexOffset: v ? 100 : 0 })
          .bindPopup(`<div class="pop"><strong>${esc(p.name)}</strong><span>${esc(title)} · ${v ? '방문함' : '저장만'}</span></div>`, { closeButton: false })
          .addTo(map);
        pts.push([p.lat, p.lng]);
      });
      const st = t.data.info.stay;
      if (hasLoc(st) && !st.sample) {
        L.marker([st.lat, st.lng], { icon: App.Geo.stayIcon(), title: '숙소', zIndexOffset: -10 })
          .bindPopup(`<div class="pop"><strong>${esc(st.name || '숙소')}</strong><span>${esc(title)} · 숙소</span></div>`, { closeButton: false }).addTo(map);
        pts.push([st.lat, st.lng]);
      }
    });
    if (pts.length) {
      const m = map;
      App.Geo.whenSized(m, () => (pts.length === 1 ? m.setView(pts[0], 15) : m.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 15 })));
    } else {
      const c = all.map((t) => t.data.trip.center).find((x) => x && Number.isFinite(x.lat));
      const m = map;
      if (c) App.Geo.whenSized(m, () => m.setView([c.lat, c.lng], 9));
      el.insertAdjacentHTML('beforeend', '<p class="tr-map-empty">위치를 넣은 장소가 생기면 여기에 핀으로 모여요</p>');
    }
  }

  /* ---------- 새 여행: "어디로 떠나세요?" ----------
     도시·나라 이름을 치면 바로 후보가 떠요(Wikidata). 고르면 나라 · 통화 · 현지 시간 · 환율 · 커버 사진을 알아서 채워요. */
  const DURATIONS = [[1, '당일'], [2, '1박 2일'], [3, '2박 3일'], [4, '3박 4일'], [5, '4박 5일'], [7, '6박 7일']];
  function openAdd() {
    const start = addDays(App.nowIn('Asia/Seoul').date, 14), end = addDays(start, 2);
    let dest = null;      // 고른 목적지 상세
    let loading = null;   // 상세 불러오는 중인 Promise
    let titleTouched = false, markTouched = false;
    UI.openSheet({
      title: '새 여행', cls: 'tr-add sheet-narrow',
      body: `<form id="trAdd" class="tr-form" novalidate autocomplete="off">
        <div class="dest">
          <p class="dest-q">어디로 떠나세요?</p>
          <label class="dest-search">${icon('search')}<input id="taDest" type="search" enterkeyhint="search" placeholder="도시나 나라 (예: 오사카, 다낭, 파리)" aria-label="여행지 검색" autofocus></label>
          <ul class="dest-list" id="taResults" hidden></ul>
          <div class="dest-picked" id="taPicked" hidden></div>
        </div>
        <label class="field"><span class="field-label">여행 이름</span><input class="input" id="taTitle" placeholder="예: 오사카 가족여행" maxlength="40"></label>
        <div class="row2">
          <label class="field"><span class="field-label">출발일</span><input type="date" class="input" id="taStart" value="${start}"></label>
          <label class="field"><span class="field-label">돌아오는 날</span><input type="date" class="input" id="taEnd" value="${end}"></label>
        </div>
        <div class="chip-row" role="group" aria-label="여행 기간">${DURATIONS.map(([n, l]) => `<button type="button" class="chip ${n === 3 ? 'on' : ''}" data-dur="${n}">${l}</button>`).join('')}</div>
        <label class="field"><span class="field-label">세로 표시 글자 <em>선택 · 1~3자</em></span><input class="input" id="taMark" maxlength="3" placeholder="여행지를 고르면 채워져요"></label>
      </form>`,
      foot: `<button type="button" class="btn ghost pill" data-close>취소</button><button type="submit" form="trAdd" class="btn primary pill" id="taGo">${icon('plus')}여행 만들기</button>`,
      onMount(sheet) {
        const $ = (q) => sheet.querySelector(q);
        const results = $('#taResults'), picked = $('#taPicked');
        const titleIn = $('#taTitle'), markIn = $('#taMark'), sIn = $('#taStart'), eIn = $('#taEnd');
        titleIn.addEventListener('input', () => (titleTouched = !!titleIn.value.trim()));
        markIn.addEventListener('input', () => (markTouched = !!markIn.value.trim()));

        const syncChips = () => {
          const n = sIn.value && eIn.value ? diffDays(sIn.value, eIn.value) + 1 : 0;
          sheet.querySelectorAll('[data-dur]').forEach((b) => b.classList.toggle('on', +b.dataset.dur === n));
        };
        sheet.querySelectorAll('[data-dur]').forEach((b) => b.addEventListener('click', () => { if (sIn.value) { eIn.value = addDays(sIn.value, +b.dataset.dur - 1); syncChips(); } }));
        sIn.addEventListener('change', () => { if (sIn.value && (!eIn.value || eIn.value < sIn.value)) eIn.value = sIn.value; syncChips(); });
        eIn.addEventListener('change', syncChips);

        let seq = 0;
        const runSearch = App.debounce(async (q) => {
          const my = ++seq;
          if (!q) { results.hidden = true; return; }
          results.hidden = false;
          results.innerHTML = '<li class="lp-empty">찾는 중…</li>';
          try {
            const list = await App.Loc.search(q);
            if (my !== seq) return;
            if (!list.length) { results.innerHTML = '<li class="lp-empty">못 찾았어요. 영어나 현지 이름으로도 적어 보세요.</li>'; return; }
            results.innerHTML = list.map((r, i) => `<li><button type="button" data-i="${i}">${icon('pin')}<span><strong>${esc(r.label)}</strong><small>${esc(r.desc)}</small></span></button></li>`).join('');
            results.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => pick(list[+b.dataset.i])));
          } catch (e) {
            if (my === seq) results.innerHTML = '<li class="lp-empty">검색 서버에 연결하지 못했어요. 이름만 적고 만들어도 돼요.</li>';
          }
        }, 320);
        $('#taDest').addEventListener('input', (e) => { dest = null; loading = null; picked.hidden = true; runSearch(e.target.value.trim()); });
        $('#taDest').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = results.querySelector('[data-i]'); if (b && !results.hidden) b.click(); } });

        function paintPicked(r, x) {
          picked.hidden = false;
          const d = x && x.d;
          const cc = d && d.cc;
          picked.innerHTML = `<span class="dp-cover">${d && d.cover ? `<img src="${esc(App.Loc.coverUrl(d.cover, 480))}" alt="" onerror="this.remove()">` : ''}<span class="cover-mark">${esc(d ? App.Loc.markFor(d, r.label) : '…')}</span></span>
            <span class="dp-txt">
              <strong>${esc(r.label)}</strong>
              <small>${d ? (cc ? where(cc) : esc(r.desc)) : '정보를 불러오는 중…'}</small>
              ${x ? `<span class="dp-chips">
                <span class="chip static">${esc(x.currency)} · ${esc(App.curName(x.currency))}</span>
                <span class="chip static">${icon('clock')}현지 ${esc(App.nowIn(x.tz).hm)}</span>
                ${x.rate100 ? `<span class="chip static">${esc(App.unitLabel(x.currency))} ≈ ${Number(App.ratePerUnit(x.rate100, x.currency)).toLocaleString('ko-KR')}원</span>` : ''}
              </span>` : ''}
            </span>
            <button type="button" class="icon-btn xs" id="taUnpick" aria-label="다시 고르기">${icon('x')}</button>`;
          $('#taUnpick').addEventListener('click', () => { dest = null; loading = null; picked.hidden = true; $('#taDest').value = ''; $('#taDest').focus(); });
        }
        async function resolve(r) {
          const d = await App.Loc.details(r.id);
          if (d.lat == null) throw new Error('nocoord');
          const ci = App.Loc.info(d.cc);
          const currency = (ci && ci.cur) || 'KRW';
          const [tz, rate100] = await Promise.all([
            App.Loc.timezone(d.lat, d.lng, d.cc),
            App.Loc.rate100(currency).catch(() => null),
          ]);
          return { r, d, currency, tz, rate100, lang: (ci && ci.lang) || 'ko' };
        }
        const titleFrom = (x) => `${(x.d.ko || x.r.label).replace(/(특별자치도|특별자치시|특별시|광역시)$/u, '')} 여행`;
        function pick(r) {
          results.hidden = true;
          $('#taDest').value = r.label;
          paintPicked(r, null);
          const job = resolve(r);
          loading = job;
          job.then((x) => {
            if (loading !== job) return;
            dest = x; loading = null;
            paintPicked(r, x);
            if (!titleTouched) titleIn.value = titleFrom(x);
            if (!markTouched) markIn.value = App.Loc.markFor(x.d, r.label);
          }).catch(() => {
            if (loading !== job) return;
            loading = null; dest = null;
            picked.innerHTML = `<span class="dp-txt"><strong>${esc(r.label)}</strong><small>이 항목은 위치 정보가 없어요. 다른 후보를 골라 주세요.</small></span>`;
          });
        }

        $('#trAdd').addEventListener('submit', async (e) => {
          e.preventDefault();
          const go = $('#taGo');
          const s = sIn.value, en = eIn.value;
          const typed = $('#taDest').value.trim();
          if (!s || !en || s > en) { App.toast('출발일이 돌아오는 날보다 늦을 수 없어요.'); return; }
          if (diffDays(s, en) > 13) { App.toast('최대 14일까지 지원해요.'); return; }
          if (!titleIn.value.trim() && !typed) { App.toast('여행지나 여행 이름을 적어 주세요.'); $('#taDest').focus(); return; }
          go.disabled = true; go.textContent = '만드는 중…';
          try {
            if (loading) await loading.catch(() => {});
            // 후보를 고르지 않았으면, 적은 이름으로 찾아서 위치가 있는 첫 후보를 써요
            if (!dest) {
              try {
                const list = (await App.Loc.search(typed || titleIn.value.trim().replace(/\s*여행$/u, ''))).slice(0, 3);
                for (const r of list) { try { dest = await resolve(r); break; } catch (err) { /* 다음 후보 */ } }
              } catch (err) { /* 목적지 없이 만들어요 */ }
            }
          } finally { go.disabled = false; go.innerHTML = `${icon('plus')}여행 만들기`; }
          const d = dest && dest.d;
          const title = titleIn.value.trim() || (dest ? titleFrom(dest) : typed);
          const id = S.createTrip({
            title, start: s, end: en,
            center: d ? { lat: d.lat, lng: d.lng } : null,
            mark: markIn.value.trim() || (d ? App.Loc.markFor(d, title) : ''),
            country: d ? d.cc : '', currency: dest ? dest.currency : 'KRW', tz: dest ? dest.tz : 'Asia/Seoul', lang: dest ? dest.lang : 'ko',
            rate100: dest ? dest.rate100 : null, wikidata: d ? d.id : '', cover: d ? d.cover : '', place: d ? (d.ko || dest.r.label) : '',
          });
          try { sessionStorage.setItem('trips:flash', `새 여행 '${title}' 준비 완료! 리스트 탭에서 가고 싶은 곳부터 담아 보세요.`); } catch (err) { /* ignore */ }
          S.switchTrip(id, '#home');
        });
      },
    });
  }

  /* ---------- 여행 바꾸기 (상단 여행 이름을 누르면) ---------- */
  function openSwitcher() {
    const all = S.tripList().map((t) => Object.assign(t, { s: statsOf(t.data) }));
    const rank = (t) => (t.s.ph.k === 'during' ? 0 : t.s.ph.k === 'before' ? 1 : 2);
    all.sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? byStart(-1)(a, b) : byStart(1)(a, b)));
    UI.openSheet({
      title: '여행 바꾸기', cls: 'tr-switch sheet-narrow',
      body: `<div class="tr-rows">${all.map(rowHTML).join('')}</div>`,
      foot: `<button type="button" class="btn ghost pill" data-act="trip-home">${icon('suitcase')}내 여행</button><button type="button" class="btn primary pill" data-act="trip-add">${icon('plus')}새 여행</button>`,
      onMount(sheet) { fillCovers(sheet, all); },
    });
  }

  // 열린 시트를 모두 닫은 다음(뒤로 가기 처리 후) 실행
  function afterLayers(fn) {
    if (!App.UI.layers.length) { fn(); return; }
    const done = () => { window.removeEventListener('popstate', done); setTimeout(fn, 30); };
    window.addEventListener('popstate', done);
    App.UI.closeLayers();
  }
  App.on('trip-add', () => afterLayers(openAdd));
  App.on('trip-switch', () => openSwitcher());
  App.on('trip-home', () => afterLayers(() => (location.hash = '#trips')));
  App.on('trip-tab', (el) => { tab = el.dataset.tab; render(); });
  App.on('trip-open', (el) => {
    const id = el.dataset.id;
    afterLayers(() => { if (id === S.tripId()) location.hash = '#home'; else S.switchTrip(id, '#home'); });
  });
  App.on('trip-go', (el) => {
    const id = el.dataset.id, hash = el.dataset.hash || '#home';
    if (id === S.tripId()) location.hash = hash;
    else S.switchTrip(id, hash);
  });

  App.Trips = {
    mount(el) { root = el; render(); },
    unmount() { App.Geo.destroyMap(map); map = null; root = null; },
    refresh() { if (!root) return; const y = window.scrollY; render(); window.scrollTo(0, y); },
    resize() { if (map) map.invalidateSize(); },
    switcher: openSwitcher,
  };
})(window.App);
