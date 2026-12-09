/* Journey Log — 구글 계정 동기화 (Supabase user_trips 테이블, 여행 하나 = 행 하나)
   - 로그인하면 이 기기의 모든 여행을 계정과 맞춰요. 계정에 없는 여행은 올리고, 이 기기에 없는 여행은 받아요.
   - 같은 여행이 양쪽에 있고 내용이 다르면 어느 쪽을 남길지 물어봐요. 아무것도 몰래 덮어쓰지 않아요.
   - 지금 보는 여행을 고치면 몇 초 뒤 올리고, 앱을 다시 볼 때와 1분마다 다른 기기 변경을 받아요.
   - 예전 코드 동기화 테이블(trip_sync)은 건드리지 않아요. */
(function (App) {
  'use strict';
  const { S, UI, esc } = App;
  const CFG = window.TRIP_CONFIG || {};
  const metaKey = () => S.nsKey('trips:cloud');   // 계정 공간마다 따로 (store.js 참고)
  const listeners = new Set();

  let meta = {};           // { uid, trips: { [id]: { v, dirty } }, removed: [id] } — init()에서 읽어요
  let status = 'off';      // off | idle | waiting | pushing | pulling | offline | error | conflict
  let lastError = '';
  let busy = false;
  let pushTimer = null;
  let editSeq = 0;
  const prompts = [];
  let prompting = false;

  const active = () => App.Auth && App.Auth.signedIn();
  function readMeta() { try { return JSON.parse(localStorage.getItem(metaKey())) || {}; } catch (e) { return {}; } }
  function writeMeta() { try { localStorage.setItem(metaKey(), JSON.stringify(meta)); } catch (e) { /* ignore */ } }
  function tm(id) { meta.trips = meta.trips || {}; return (meta.trips[id] = meta.trips[id] || {}); }
  function setStatus(s, err = '') { status = s; lastError = err; paint(); listeners.forEach((fn) => fn()); }

  /* ---------- REST ---------- */
  async function api(path, opts = {}) {
    const tok = await App.Auth.token();
    if (!tok) { const e = new Error('로그인이 필요해요'); e.auth = true; throw e; }
    const r = await fetch(`${CFG.supabaseUrl.replace(/\/+$/, '')}/rest/v1/${path}`, {
      method: opts.method || 'GET',
      headers: Object.assign({ apikey: CFG.supabaseKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      keepalive: !!opts.keepalive,
    });
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      const e = new Error(`${r.status} ${text.slice(0, 160)}`);
      e.status = r.status;
      throw e;
    }
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }
  const listRemote = () => api('user_trips?select=trip_id,version,updated_at,deleted');
  const getRemote = (id) => api(`user_trips?select=data,version,updated_at,deleted&trip_id=eq.${encodeURIComponent(id)}`).then((rows) => rows[0] || null);
  const pushRemote = (id, data, base, opts) => api('rpc/user_trip_push', { method: 'POST', body: { p_trip_id: id, p_data: data, p_base_version: base }, keepalive: opts && opts.keepalive }).then((rows) => rows[0]);
  const removeRemote = (id) => api('rpc/user_trip_remove', { method: 'POST', body: { p_trip_id: id } });

  /* ---------- 비교 도우미 ---------- */
  function comparable(d) {
    if (!d) return '';
    const c = JSON.parse(JSON.stringify(d));
    if (c.meta) { delete c.meta.theme; delete c.meta.updatedAt; }
    return JSON.stringify(c);
  }
  // 손대지 않은 예시 데이터인지 (그렇다면 묻지 않고 계정 내용을 받아도 안전)
  function untouchedSample(d) { return !!(d && d.meta && d.meta.sample && !d.places.some((p) => !p.sample)); }
  const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  /* ---------- 충돌 질문 (한 번에 하나씩) ---------- */
  function ask(id, local, remoteRow) {
    return new Promise((resolve) => {
      prompts.push({ id, local, remoteRow, resolve });
      if (!prompting) nextPrompt();
    });
  }
  function nextPrompt() {
    const p = prompts.shift();
    if (!p) { prompting = false; return; }
    prompting = true;
    setStatus('conflict');
    let choice = null;
    const title = (p.local && p.local.trip.title) || (p.remoteRow.data && p.remoteRow.data.trip && p.remoteRow.data.trip.title) || '여행';
    const entry = UI.openSheet({
      title: `'${title}' 여행이 서로 달라요`, cls: 'dialog',
      body: `<p class="dialog-text">이 기기와 구글 계정에 같은 여행이 있는데 내용이 달라요. 어느 쪽을 남길까요?</p>
        <ul class="cmp-list">
          <li><strong>이 기기</strong><span class="muted small">장소 ${p.local.places.length}곳 · 마지막 수정 ${esc(when(p.local.meta.updatedAt))}</span></li>
          <li><strong>구글 계정</strong><span class="muted small">장소 ${((p.remoteRow.data && p.remoteRow.data.places) || []).length}곳 · 마지막 저장 ${esc(when(p.remoteRow.updated_at))}</span></li>
        </ul>
        <p class="muted small">남기지 않은 쪽의 내용은 사라져요. 걱정되면 '나중에'를 누르고 준비 → 화면 · 데이터에서 먼저 JSON 내보내기를 하세요.</p>`,
      foot: `<button type="button" class="btn ghost" data-c="later">나중에</button>
             <button type="button" class="btn" data-c="mine">이 기기 내용</button>
             <button type="button" class="btn primary" data-c="theirs">계정 내용</button>`,
      onClose: () => setTimeout(() => { p.resolve(choice || 'later'); nextPrompt(); if (!prompting) setStatus(navigator.onLine ? 'idle' : 'offline'); }, 0),
    });
    entry.sheet.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { choice = b.dataset.c; UI.closeTop(); }));
  }

  /* ---------- 올리기 / 받기 ---------- */
  async function pushTrip(id, force = false) {
    const data = S.tripSnapshot(id);
    if (!data) return true;
    const m = tm(id);
    const seq = id === S.tripId() ? editSeq : null;
    if (!force && !m.linked) {
      // 아직 계정과 맞춰 본 적 없는 여행: 계정에 같은 여행이 있으면 덮어쓰지 않고 먼저 비교
      const row = await getRemote(id);
      if (row && !row.deleted) {
        if (comparable(data) === comparable(row.data)) { m.v = Number(row.version); m.linked = true; m.dirty = false; writeMeta(); return true; }
        const choice = await ask(id, S.readTrip(id), row);
        if (choice === 'mine') return pushTrip(id, true);
        if (choice === 'theirs') { applyRemote(id, row); return true; }
        return false;
      }
    }
    const res = await pushRemote(id, data, force ? null : (m.linked ? m.v ?? null : null));
    if (res && res.out_ok) {
      m.v = Number(res.out_version); m.linked = true;
      m.dirty = seq != null && seq !== editSeq;
      writeMeta();
      return true;
    }
    // 다른 기기가 먼저 저장함
    const row = await getRemote(id);
    if (!row) return pushTrip(id, true);
    const choice = await ask(id, S.readTrip(id), row);
    if (choice === 'mine') return pushTrip(id, true);
    if (choice === 'theirs') { applyRemote(id, row); return true; }
    return false;
  }
  function applyRemote(id, row) {
    S.writeTrip(id, row.data);
    const m = tm(id);
    m.v = Number(row.version); m.linked = true; m.dirty = false;
    writeMeta();
  }

  /* 계정과 이 기기의 여행 전체 맞추기 */
  async function reconcile({ quiet = true } = {}) {
    if (!active() || busy || prompting) return;
    if (!navigator.onLine) { setStatus('offline'); return; }
    busy = true;
    setStatus('pulling');
    let changed = false;
    try {
      const user = App.Auth.user();
      if (meta.uid !== user.id) meta = { uid: user.id, trips: {}, removed: [] };
      // 이 기기에서 지운 여행을 계정에도 반영
      for (const id of (meta.removed || []).slice()) {
        await removeRemote(id).catch((e) => { if (e.status !== 404) throw e; });
        meta.removed = meta.removed.filter((x) => x !== id);
        delete meta.trips[id];
        writeMeta();
      }
      const rows = await listRemote();
      const remote = Object.fromEntries(rows.map((r) => [r.trip_id, r]));
      const local = Object.fromEntries(S.tripList().map((t) => [t.id, t.data]));
      const ids = [...new Set([...Object.keys(local), ...Object.keys(remote)])];
      for (const id of ids) {
        const L = local[id], R = remote[id], m = tm(id);
        if (L && !R) { await pushTrip(id, true); continue; }
        if (!L && R) {
          if (R.deleted) continue;
          const row = await getRemote(id);
          if (row && !row.deleted) { applyRemote(id, row); changed = true; }
          continue;
        }
        // 양쪽에 다 있음
        if (R.deleted) {
          if (m.linked && !m.dirty) {
            // 다른 기기에서 지운 여행: 지금 보고 있는 여행이 아니면 이 기기 목록에서도 빼요 (처음 후쿠오카 여행은 제외)
            if (!(S.isOwner() && id === S.LEGACY_ID) && id !== S.tripId() && S.removeTrip(id)) { delete meta.trips[id]; writeMeta(); changed = true; }
          }
          else await pushTrip(id, true); // 이 기기에서 계속 쓰던 여행이면 되살림
          continue;
        }
        const rv = Number(R.version);
        if (!m.linked) {
          const row = await getRemote(id);
          if (!row) { await pushTrip(id, true); continue; }
          if (comparable(L) === comparable(row.data)) { m.v = rv; m.linked = true; m.dirty = false; writeMeta(); continue; }
          if (untouchedSample(L)) { applyRemote(id, row); changed = true; continue; }
          const choice = await ask(id, L, row);
          if (choice === 'mine') await pushTrip(id, true);
          else if (choice === 'theirs') { applyRemote(id, row); changed = true; }
          continue;
        }
        if (m.dirty) { await pushTrip(id); continue; }
        if (rv > (m.v || 0)) {
          const row = await getRemote(id);
          if (row) { applyRemote(id, row); changed = true; if (id === S.tripId() && quiet) App.toast('다른 기기에서 바뀐 내용을 받았어요'); }
        }
      }
      meta.lastSync = Date.now();
      writeMeta();
      setStatus(Object.values(meta.trips || {}).some((x) => x.dirty) ? 'waiting' : 'idle');
      if (!quiet) App.toast('계정과 맞췄어요');
    } catch (e) {
      setStatus(e.auth ? 'off' : navigator.onLine ? 'error' : 'offline', e.message);
    } finally {
      busy = false;
    }
    if (changed && !S.hasTrip()) {
      // 여행이 없던 기기에서 계정 여행을 처음 받았으면 그 여행으로 다시 열어요
      const first = S.tripList()[0];
      if (first) { S.switchTrip(first.id, '#trips'); return; }
    }
    if (changed && App.Trips) App.Trips.refresh();
  }

  async function pushCurrent() {
    if (!active()) return;
    if (busy || prompting) { schedulePush(1500); return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    busy = true;
    setStatus('pushing');
    try {
      await pushTrip(S.tripId());
      setStatus(tm(S.tripId()).dirty ? 'waiting' : 'idle');
      if (tm(S.tripId()).dirty) schedulePush(800);
    } catch (e) {
      setStatus(navigator.onLine ? 'error' : 'offline', e.message);
    } finally { busy = false; }
  }
  function schedulePush(ms = 1500) { clearTimeout(pushTimer); pushTimer = setTimeout(pushCurrent, ms); }

  // 로그아웃 전에 밀린 변경 올리기
  async function flush() {
    clearTimeout(pushTimer);
    if (!active() || !navigator.onLine) return;
    for (const [id, m] of Object.entries(meta.trips || {})) if (m.dirty) await pushTrip(id).catch(() => {});
  }
  // 여행을 지웠을 때 (계정에도 '지움' 표시. 오프라인이면 다음에 처리)
  function forget(id) {
    if (!meta.uid) return;
    meta.removed = [...new Set([...(meta.removed || []), id])];
    if (meta.trips) delete meta.trips[id];
    writeMeta();
  }

  /* ---------- 상태 표시 ---------- */
  const LABEL = { off: '', idle: '계정 동기화됨', waiting: '계정에 올릴 준비', pushing: '계정에 올리는 중…', pulling: '계정 확인 중…', offline: '오프라인 · 연결되면 동기화', conflict: '동기화 확인 필요', error: '계정 동기화 오류' };
  function paint() {
    if (!active()) return;
    document.querySelectorAll('[data-save-state]').forEach((el) => {
      el.textContent = LABEL[status] || '저장됨';
      const wrap = el.closest('.save-state');
      if (wrap) { wrap.dataset.sync = status === 'idle' ? 'idle' : status; wrap.title = meta.lastSync ? `마지막 동기화 ${when(meta.lastSync)}` : ''; }
    });
  }
  function statusText() {
    if (!active()) return '';
    const t = LABEL[status] || '';
    return `${t}${meta.lastSync ? ` · 마지막 동기화 ${when(meta.lastSync)}` : ''}${status === 'error' && lastError ? ` (${lastError})` : ''}`;
  }

  /* ---------- 시작 ---------- */
  function init() {
    if (!active()) return;
    meta = readMeta();
    setStatus('idle');
    S.onSave((origin) => {
      if (!active() || origin !== 'local' || !S.hasTrip()) return;
      editSeq++;
      tm(S.tripId()).dirty = true;
      writeMeta();
      if (status !== 'conflict') setStatus('waiting');
      schedulePush();
    });
    reconcile();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reconcile(); });
    window.addEventListener('online', () => reconcile());
    window.addEventListener('offline', () => setStatus('offline'));
    window.addEventListener('pagehide', () => {
      const id = S.tripId();
      if (!id) return;
      const m = tm(id);
      if (!active() || !m.dirty || !m.linked) return;
      try { pushRemote(id, S.tripSnapshot(id), m.v ?? null, { keepalive: true }).catch(() => {}); } catch (e) { /* best effort */ }
    });
    setInterval(() => { if (document.visibilityState === 'visible') reconcile(); }, 60 * 1000);
    setInterval(paint, 30 * 1000);
  }

  App.Cloud = {
    init, reconcile, flush, forget, paint, statusText,
    active: () => !!active(),
    status: () => status,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(window.App);
