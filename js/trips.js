/* 여행 노트 — 내 여행 대시보드 (앱 첫 화면): 누적 통계 · 여행 목록 · 카테고리별 방문 · 전체 여행 지도 · 여행 추가
   - 통계는 직접 입력한 데이터만 세요. 예시 데이터(sample)는 빼요.
   - '방문'은 장소에 방문 체크를 했거나, 그 장소가 들어간 일정을 완료 체크한 경우예요. */
(function (App) {
  'use strict';
  const { S, UI, esc, icon, CAT, CATS, DOW_JA, jstNow, diffDays, dateRange, mdDot, hasLoc, addDays } = App;

  let root = null, map = null;

  /* ---------- 계산 ---------- */
  function phaseOf(t) {
    const dates = dateRange(t.start, t.end);
    const today = jstNow().date;
    if (!dates.length) return { k: 'before', d: 0, dates };
    if (today < dates[0]) return { k: 'before', d: diffDays(today, dates[0]), dates };
    if (today > dates[dates.length - 1]) return { k: 'after', dates };
    return { k: 'during', idx: dates.indexOf(today), dates };
  }
  function statsOf(d) {
    const ph = phaseOf(d.trip);
    const places = d.places.filter((p) => !p.sample);
    const items = ph.dates.flatMap((date) => ((d.days[date] || {}).items || [])).filter((i) => !i.sample);
    const doneIds = new Set(items.filter((i) => i.done && i.placeId).map((i) => i.placeId));
    const isVisited = (p) => !!(p.visited || doneIds.has(p.id));
    const visited = places.filter(isVisited);
    const today = jstNow().date;
    const daysGone = ph.k === 'after' ? ph.dates.length : ph.k === 'during' ? ph.idx + 1 : 0;
    return {
      ph, places, items, visited, isVisited,
      itemsDone: items.filter((i) => i.done).length,
      days: ph.dates.length, daysGone,
      sampleOnly: !!d.meta.sample && !places.length,
      hasSample: d.places.some((p) => p.sample),
      today,
    };
  }
  function ordered(list) {
    const rank = (t) => (t.s.ph.k === 'during' ? 0 : t.s.ph.k === 'before' ? 1 : 2);
    return list.slice().sort((a, b) => rank(a) - rank(b)
      || (a.s.ph.k === 'before' ? a.data.trip.start.localeCompare(b.data.trip.start) : b.data.trip.start.localeCompare(a.data.trip.start)));
  }
  const nights = (n) => (n <= 1 ? '당일' : `${n - 1}박 ${n}일`);

  /* ---------- 화면 조각 ---------- */
  function statusBadge(ph) {
    if (ph.k === 'before') return `<span class="tr-badge is-before mono">D-${ph.d}</span>`;
    if (ph.k === 'during') return `<span class="tr-badge is-during">여행 중 · ${ph.idx + 1}일차</span>`;
    return `<span class="tr-badge is-after">다녀옴</span>`;
  }
  function statsHTML(all) {
    const sum = (f) => all.reduce((a, t) => a + f(t.s), 0);
    const trips = all.length;
    const done = all.filter((t) => t.s.ph.k === 'after').length;
    const upcoming = all.filter((t) => t.s.ph.k !== 'after').length;
    const places = sum((s) => s.places.length), visited = sum((s) => s.visited.length);
    const items = sum((s) => s.items.length), itemsDone = sum((s) => s.itemsDone);
    const daysGone = sum((s) => s.daysGone), daysAll = sum((s) => s.days);
    const tile = (label, value, unit, sub) => `<div class="tr-stat"><span class="eyebrow">${label}</span><strong><span class="mono">${value}</span><small>${unit}</small></strong><span class="muted small">${sub}</span></div>`;
    return `<section class="tr-stats" aria-label="누적 통계">
      ${tile('여행', trips, '번', `다녀옴 ${done} · 예정 ${upcoming}`)}
      ${tile('여행한 날', daysGone, '일', `계획 포함 ${daysAll}일`)}
      ${tile('방문한 곳', visited, '곳', `저장한 ${places}곳 중`)}
      ${tile('완료한 일정', itemsDone, '개', `전체 일정 ${items}개`)}
    </section>`;
  }
  function tripCard(t) {
    const d = t.data, s = t.s, tr = d.trip;
    const pct = s.places.length ? Math.round((s.visited.length / s.places.length) * 100) : 0;
    const first = s.ph.dates[0], last = s.ph.dates[s.ph.dates.length - 1];
    return `<button type="button" class="tr-card ${t.current ? 'is-current' : ''}" data-act="trip-open" data-id="${esc(t.id)}">
      <span class="tr-mark" lang="ja" aria-hidden="true">${esc(S.markOf(tr, t.id))}</span>
      <span class="tr-body">
        <span class="tr-top"><strong>${esc(tr.title || '이름 없는 여행')}</strong>${statusBadge(s.ph)}</span>
        <span class="tr-dates"><span class="mono">${first ? mdDot(first) : ''}</span> <span lang="ja">${first ? DOW_JA[App.dowOf(first)] : ''}</span> — <span class="mono">${last ? mdDot(last) : ''}</span> · ${nights(s.days)} · <span class="mono">${first ? first.slice(0, 4) : ''}</span></span>
        <span class="tr-nums"><span>일정 <b class="mono">${s.items.length}</b></span><span>장소 <b class="mono">${s.places.length}</b></span><span>방문 <b class="mono">${s.visited.length}</b></span></span>
        <span class="tr-bar" role="img" aria-label="장소 ${s.places.length}곳 중 ${s.visited.length}곳 방문"><i style="width:${pct}%"></i></span>
        <span class="tr-tags">${t.current ? '<span class="tr-tag on">지금 보는 여행</span>' : ''}${s.sampleOnly ? '<span class="tr-tag">예시 데이터만 있어요</span>' : s.hasSample ? '<span class="tr-tag">예시 포함 · 통계에서 제외</span>' : ''}</span>
      </span>
      <span class="tr-go">${icon('right')}</span>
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
      <span class="tr-cat-l">${icon(c.icon)}${esc(c.label)}</span>
      <span class="tr-cat-track" aria-hidden="true"><i class="all" style="width:${max ? (n / max) * 100 : 0}%"></i><i class="done" style="width:${max ? (v / max) * 100 : 0}%"></i></span>
      <span class="tr-cat-n mono">${v}<small>/${n}</small></span></li>`).join('')}</ul>
      <p class="muted small tr-cat-note"><i class="lg-solid"></i>방문 <i class="lg-soft"></i>저장만</p>`;
  }

  function render() {
    if (!root) return;
    const all = ordered(S.tripList().map((t) => Object.assign(t, { s: statsOf(t.data) })));
    const login = App.Auth && App.Auth.configured() && !App.Auth.signedIn()
      ? `<div class="banner tr-login"><div><strong>구글로 로그인하면 여행이 계정에 저장돼요</strong><p>폰과 PC에서 같은 여행을 이어서 볼 수 있어요. 로그인하지 않아도 이 기기에서는 지금처럼 쓸 수 있어요.</p></div>${App.Auth.buttonHTML('sm')}</div>` : '';
    root.innerHTML = `<div class="trips-page">
      <header class="page-head"><div><p class="eyebrow">My trips</p><h1>내 여행</h1></div>
        <div class="tr-head-r"><span class="save-state"><i></i><span data-save-state>${S.saveState()}</span></span>${App.Auth && App.Auth.signedIn() ? App.Auth.buttonHTML('sm') : ''}</div></header>
      ${login}
      ${statsHTML(all)}
      <div class="tr-grid">
        <section class="card-sec tr-list-sec">
          <h2 class="sec-h">${icon('calendar')}여행 목록 <span class="muted">${all.length}개</span>
            <button type="button" class="btn sm primary" data-act="trip-add">${icon('plus')}여행 추가</button></h2>
          <div class="tr-list">${all.map(tripCard).join('')}</div>
        </section>
        <div class="tr-side">
          <section class="card-sec tr-map-sec">
            <h2 class="sec-h">${icon('map')}전체 여행 지도</h2>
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
  }

  function drawMap(all) {
    App.Geo.destroyMap(map); map = null;
    const el = root.querySelector('#trMap');
    if (!el || !window.L) return;
    map = App.Geo.createMap(el, { zoom: 11, scrollWheelZoom: false });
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
      el.insertAdjacentHTML('beforeend', '<p class="tr-map-empty">위치를 넣은 장소가 생기면 여기에 핀으로 모여요</p>');
    }
  }

  /* ---------- 여행 추가 ---------- */
  async function searchCity(q) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ko,ja,en&q=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('search ' + r.status);
    return (await r.json()).map((d) => ({ lat: +d.lat, lng: +d.lon, title: d.name || d.display_name.split(',')[0], label: d.display_name }));
  }
  function openAdd() {
    const start = addDays(jstNow().date, 14), end = addDays(start, 2);
    let center = null;
    UI.openSheet({
      title: '여행 추가', cls: 'dialog tr-add',
      body: `<form id="trAdd" class="tr-form" novalidate>
        <label class="field"><span class="field-label">여행 이름</span><input class="input" id="taTitle" placeholder="예: 오사카, 도쿄 가족여행" required autofocus maxlength="40"></label>
        <div class="row2">
          <label class="field"><span class="field-label">출발일</span><input type="date" class="input" id="taStart" value="${start}"></label>
          <label class="field"><span class="field-label">돌아오는 날</span><input type="date" class="input" id="taEnd" value="${end}"></label>
        </div>
        <label class="field"><span class="field-label">지도 중심 도시 <em>지도·주소 검색·날씨 기준</em></span>
          <span class="sync-join"><input class="input" id="taCity" placeholder="예: 오사카, 大阪" autocomplete="off"><button type="button" class="btn" id="taFind">${icon('search')}찾기</button></span></label>
        <ul class="lp-results" id="taResults" hidden></ul>
        <p class="muted small" id="taPicked">도시를 고르지 않으면 여행 이름으로 찾아보고, 그래도 없으면 후쿠오카를 기준으로 해요.</p>
        <label class="field"><span class="field-label">세로 표시 글자 <em>선택 · 1~3자</em></span><input class="input" id="taMark" maxlength="3" placeholder="예: 大阪"></label>
        <p class="callout">${icon('info')}<span>새 여행은 빈 상태로 시작해요. 금액은 지금처럼 엔화 기준, 시간은 일본 시간 기준이에요.</span></p>
      </form>`,
      foot: `<button type="button" class="btn ghost" data-close>취소</button><button type="submit" form="trAdd" class="btn primary">${icon('plus')}여행 만들기</button>`,
      onMount(sheet) {
        const $ = (q) => sheet.querySelector(q);
        const results = $('#taResults');
        const pick = (r) => { center = { lat: +r.lat.toFixed(5), lng: +r.lng.toFixed(5) }; results.hidden = true; $('#taPicked').innerHTML = `${icon('pin')} <strong>${esc(r.title)}</strong> <span class="muted">${esc(r.label)}</span>`; };
        async function find() {
          const q = $('#taCity').value.trim() || $('#taTitle').value.trim();
          if (!q) { App.toast('도시 이름을 적어 주세요.'); return; }
          results.hidden = false; results.innerHTML = '<li class="lp-empty">찾는 중…</li>';
          try {
            const list = await searchCity(q);
            if (!list.length) { results.innerHTML = '<li class="lp-empty">못 찾았어요. 한자나 영어로도 적어 보세요.</li>'; return; }
            results.innerHTML = list.map((r, i) => `<li><button type="button" data-i="${i}"><strong>${esc(r.title)}</strong><span>${esc(r.label)}</span></button></li>`).join('');
            results.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => pick(list[+b.dataset.i])));
          } catch (e) { results.innerHTML = '<li class="lp-empty">검색 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.</li>'; }
        }
        $('#taFind').addEventListener('click', find);
        $('#taCity').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
        $('#trAdd').addEventListener('submit', async (e) => {
          e.preventDefault();
          const title = $('#taTitle').value.trim();
          const s = $('#taStart').value, en = $('#taEnd').value;
          if (!title) { App.toast('여행 이름을 적어 주세요.'); $('#taTitle').focus(); return; }
          if (!s || !en || s > en) { App.toast('출발일이 돌아오는 날보다 늦을 수 없어요.'); return; }
          if (diffDays(s, en) > 13) { App.toast('최대 14일까지 지원해요.'); return; }
          if (!center) {
            try { const list = await searchCity($('#taCity').value.trim() || title); if (list[0]) center = { lat: +list[0].lat.toFixed(5), lng: +list[0].lng.toFixed(5) }; } catch (err) { /* 후쿠오카 기준 */ }
          }
          const id = S.createTrip({ title, start: s, end: en, center, mark: $('#taMark').value.trim() });
          try { sessionStorage.setItem('trips:flash', `'${title}' 여행을 만들었어요. 리스트 탭에서 장소부터 담아 보세요.`); } catch (err) { /* ignore */ }
          S.switchTrip(id, '#home');
        });
      },
    });
  }

  App.on('trip-add', () => openAdd());
  App.on('trip-open', (el) => {
    const id = el.dataset.id;
    if (id === S.tripId()) location.hash = '#home';
    else S.switchTrip(id, '#home');
  });

  App.Trips = {
    mount(el) { root = el; render(); },
    unmount() { App.Geo.destroyMap(map); map = null; root = null; },
    refresh() { if (!root) return; const y = window.scrollY; render(); window.scrollTo(0, y); },
    resize() { if (map) map.invalidateSize(); },
  };
})(window.App);
