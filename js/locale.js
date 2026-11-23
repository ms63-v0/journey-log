/* Journey Log — 여행지 정보
   - 나라별 통화 · 언어 · 시간대 · 긴급번호 · 전원 플러그 · 입국 준비 (자주 가는 나라 위주, 나머지는 기본값)
   - 목적지 검색(Wikidata, 한국어 이름 지원), 현지 시간대(Open-Meteo), 환율(ExchangeRate-API), 커버 사진(Wikimedia Commons)
   - 모두 키가 필요 없는 공개 API예요. 실패해도 앱은 기본값으로 그대로 동작해요. */
(function (App) {
  'use strict';

  const EU_PLUG = 'C·F타입 · 230V — 한국 플러그 그대로 사용';
  const SCHENGEN = '셍겐 체류 기간(90일) · ETIAS 시행 여부 확인';
  const C = (cur, lang, tz, sos, plug, entry) => ({ cur, lang, tz, sos, plug, entry });
  const EU = (cur, lang, tz) => C(cur, lang, tz, [['긴급(경찰·구급·화재)', '112']], EU_PLUG, SCHENGEN);
  const COUNTRY = {
    kr: C('KRW', 'ko', 'Asia/Seoul', [['경찰', '112'], ['구급차 · 화재', '119']], '', ''),
    jp: C('JPY', 'ja', 'Asia/Tokyo', [['경찰', '110'], ['구급차 · 화재', '119']], 'A타입(11자) · 100V — 돼지코 필요', 'Visit Japan Web 등록 · 입국 QR 캡처'),
    cn: C('CNY', 'zh', 'Asia/Shanghai', [['경찰', '110'], ['구급차', '120'], ['화재', '119']], 'A·C·I타입 · 220V — 멀티 어댑터 권장', '중국 입국 요건(무비자·비자) 확인'),
    tw: C('TWD', 'zh-TW', 'Asia/Taipei', [['경찰', '110'], ['구급차 · 화재', '119']], 'A타입(11자) · 110V — 돼지코 필요', '대만 온라인 입국신고서 작성'),
    hk: C('HKD', 'zh-HK', 'Asia/Hong_Kong', [['긴급(경찰·구급·화재)', '999']], 'G타입 · 220V — 변환 플러그 필요', ''),
    mo: C('MOP', 'zh-HK', 'Asia/Macau', [['긴급(경찰·구급·화재)', '999']], 'G타입 · 220V — 변환 플러그 필요', ''),
    th: C('THB', 'th', 'Asia/Bangkok', [['관광경찰', '1155'], ['경찰', '191'], ['구급차', '1669']], 'A·C타입 · 220V — 대부분 그대로 사용', '태국 디지털 입국카드(TDAC) 작성'),
    vn: C('VND', 'vi', 'Asia/Ho_Chi_Minh', [['경찰', '113'], ['구급차', '115'], ['화재', '114']], 'A·C타입 · 220V — 대부분 그대로 사용', '베트남 무비자 체류 기간 확인'),
    ph: C('PHP', 'en', 'Asia/Manila', [['긴급', '911']], 'A타입(11자) · 220V — 돼지코 필요', '필리핀 eTravel 등록'),
    sg: C('SGD', 'en', 'Asia/Singapore', [['경찰', '999'], ['구급차 · 화재', '995']], 'G타입 · 230V — 변환 플러그 필요', 'SG Arrival Card 작성'),
    my: C('MYR', 'ms', 'Asia/Kuala_Lumpur', [['긴급', '999']], 'G타입 · 240V — 변환 플러그 필요', '말레이시아 디지털 입국카드(MDAC) 작성'),
    id: C('IDR', 'id', 'Asia/Makassar', [['경찰', '110'], ['구급차', '118']], 'C·F타입 · 230V — 그대로 사용', '도착비자(e-VOA) 확인'),
    kh: C('KHR', 'km', 'Asia/Phnom_Penh', [['경찰', '117'], ['구급차', '119']], 'A·C타입 · 230V — 대부분 그대로 사용', '캄보디아 e-Visa 확인'),
    la: C('LAK', 'lo', 'Asia/Vientiane', [['경찰', '1191'], ['구급차', '1195']], 'A·C타입 · 230V — 대부분 그대로 사용', ''),
    mn: C('MNT', 'mn', 'Asia/Ulaanbaatar', [['경찰', '102'], ['구급차', '103']], 'C·E타입 · 230V — 그대로 사용', ''),
    in: C('INR', 'hi', 'Asia/Kolkata', [['긴급', '112']], 'C·D·M타입 · 230V — 멀티 어댑터 권장', '인도 e-Visa 신청'),
    us: C('USD', 'en', 'America/New_York', [['긴급(경찰·구급·화재)', '911']], 'A·B타입 · 120V — 돼지코 필요', 'ESTA 승인 확인'),
    ca: C('CAD', 'en', 'America/Toronto', [['긴급', '911']], 'A·B타입 · 120V — 돼지코 필요', '캐나다 eTA 승인 확인'),
    mx: C('MXN', 'es', 'America/Mexico_City', [['긴급', '911']], 'A·B타입 · 127V — 돼지코 필요', ''),
    gb: C('GBP', 'en', 'Europe/London', [['긴급', '999']], 'G타입 · 230V — 변환 플러그 필요', '영국 전자여행허가(ETA) 확인'),
    ie: EU('EUR', 'en', 'Europe/Dublin'),
    fr: EU('EUR', 'fr', 'Europe/Paris'), de: EU('EUR', 'de', 'Europe/Berlin'), it: EU('EUR', 'it', 'Europe/Rome'),
    es: EU('EUR', 'es', 'Europe/Madrid'), pt: EU('EUR', 'pt', 'Europe/Lisbon'), nl: EU('EUR', 'nl', 'Europe/Amsterdam'),
    be: EU('EUR', 'fr', 'Europe/Brussels'), at: EU('EUR', 'de', 'Europe/Vienna'), gr: EU('EUR', 'el', 'Europe/Athens'),
    fi: EU('EUR', 'fi', 'Europe/Helsinki'), hr: EU('EUR', 'hr', 'Europe/Zagreb'), cz: EU('CZK', 'cs', 'Europe/Prague'),
    hu: EU('HUF', 'hu', 'Europe/Budapest'), pl: EU('PLN', 'pl', 'Europe/Warsaw'), dk: EU('DKK', 'da', 'Europe/Copenhagen'),
    se: EU('SEK', 'sv', 'Europe/Stockholm'), no: EU('NOK', 'no', 'Europe/Oslo'), is: EU('ISK', 'is', 'Atlantic/Reykjavik'),
    ch: Object.assign(EU('CHF', 'de', 'Europe/Zurich'), { plug: 'J타입 · 230V — 변환 플러그 권장' }),
    tr: C('TRY', 'tr', 'Europe/Istanbul', [['긴급', '112']], EU_PLUG, ''),
    ae: C('AED', 'ar', 'Asia/Dubai', [['경찰', '999'], ['구급차', '998']], 'G타입 · 230V — 변환 플러그 필요', ''),
    au: C('AUD', 'en', 'Australia/Sydney', [['긴급', '000']], 'I타입 · 230V — 변환 플러그 필요', '호주 전자여행허가(ETA) 신청'),
    nz: C('NZD', 'en', 'Pacific/Auckland', [['긴급', '111']], 'I타입 · 230V — 변환 플러그 필요', 'NZeTA 신청'),
  };
  const info = (cc) => (cc && COUNTRY[String(cc).toLowerCase()]) || null;

  /* ---------- 이름 표시 (브라우저 내장 번역) ---------- */
  function displayName(type, code) {
    if (!code) return '';
    try { return new Intl.DisplayNames(['ko'], { type }).of(type === 'region' ? code.toUpperCase() : code) || code; } catch (e) { return code; }
  }
  const countryName = (cc) => displayName('region', cc);
  const langName = (lang) => displayName('language', lang);
  const FLAG = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...cc.toUpperCase().split('').map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)) : '');

  /* ---------- 입력칸 예시 (나라별) ---------- */
  const HINTS_JP = { name: '예: 이치란 본점', local: '例: 一蘭 本社総本店', addr: '福岡県福岡市博多区…', sub: '예: 라멘', area: '예: 나카스', stay: '예: ○○ 호텔 하카타', note: '예: 후쿠오카 시티패스' };
  function hints() {
    const l = App.loc();
    if (App.S && App.S.tripId && App.S.tripId() === App.S.LEGACY_ID) return HINTS_JP;
    const ln = langName(l.lang) || '현지어';
    return {
      name: '예: 꼭 가고 싶은 식당 이름', local: l.lang === 'ko' ? '선택' : `${ln} 표기 (선택)`, addr: l.country === 'kr' ? '예: 제주특별자치도 제주시 …' : '현지 주소 (구글맵에서 복사)',
      sub: l.country === 'jp' ? '예: 라멘' : '예: 현지 음식', area: '예: 구시가지', stay: '예: ○○ 호텔', note: '예: 교통 패스 정보',
    };
  }
  const localLabel = () => { const l = App.loc(); return l.lang === 'ko' ? '' : (langName(l.lang) || '현지어'); };

  /* ---------- 준비 목록 · 연락처 기본값 ---------- */
  function checklist(cc) {
    const c = info(cc);
    const abroad = cc !== 'kr';
    const cur = (c && c.cur) || '';
    const rows = abroad ? [
      ['서류', '여권 (유효기간 6개월 이상)'], ['서류', (c && c.entry) || '비자 · 입국 요건 확인'], ['서류', '항공권 e티켓 저장'],
      ['서류', '숙소 예약 확인서 저장'], ['서류', '여행자 보험'],
      ['돈', cur && cur !== 'KRW' ? `${displayName('currency', cur) || App.curName(cur)} 환전` : '현지 통화 환전'], ['돈', '해외결제 카드 / 트래블카드 확인'],
      ['기기', 'eSIM 또는 포켓와이파이'], ['기기', c && c.plug ? `전원 어댑터 (${c.plug})` : '전원 어댑터 (현지 플러그·전압 확인)'], ['기기', '보조배터리 · 충전 케이블'],
      ['짐', '상비약'], ['짐', '접이식 우산'], ['짐', '쇼핑용 에코백'],
    ] : [
      ['서류', '신분증'], ['서류', '교통편 예약 확인'], ['서류', '숙소 예약 확인서 저장'],
      ['기기', '보조배터리 · 충전 케이블'], ['짐', '상비약'], ['짐', '접이식 우산'],
    ];
    return rows.map(([group, text]) => ({ id: App.uid('c'), group, text, done: false }));
  }
  function contacts(cc) {
    const c = info(cc);
    const where = cc ? `${countryName(cc)} 현지` : '현지';
    const out = c ? c.sos.map(([name, phone]) => ({ id: App.uid('k'), name, phone, note: where }))
      : [{ id: App.uid('k'), name: '현지 긴급번호', phone: '112', note: '나라마다 달라요 · 출발 전 확인' }];
    if (cc !== 'kr') out.push({ id: App.uid('k'), name: '외교부 영사콜센터', phone: '+82-2-3210-0404', note: '24시간' });
    return out;
  }

  /* ---------- 네트워크 ---------- */
  async function getJSON(url, ms = 9000) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : null;
    try {
      const r = await fetch(url, { signal: ctl ? ctl.signal : undefined, headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('http ' + r.status);
      return await r.json();
    } finally { if (t) clearTimeout(t); }
  }
  const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';

  // 목적지 자동완성: 도시·나라·섬 이름을 한국어로 찾아요
  async function search(q) {
    if (!q) return [];
    const j = await getJSON(`${WD}action=wbsearchentities&type=item&limit=7&language=ko&uselang=ko&search=${encodeURIComponent(q)}`);
    return (j.search || []).map((d) => ({ id: d.id, label: d.label || d.match && d.match.text || q, desc: d.description || '' }));
  }
  const claim = async (id, prop) => {
    const j = await getJSON(`${WD}action=wbgetclaims&entity=${id}&property=${prop}`);
    const c = j.claims && j.claims[prop] && j.claims[prop].find((x) => x.rank === 'preferred') || (j.claims && j.claims[prop] && j.claims[prop][0]);
    return c && c.mainsnak && c.mainsnak.datavalue ? c.mainsnak.datavalue.value : null;
  };
  // 고른 목적지의 좌표 · 나라 · 사진 · 현지 표기
  async function details(id) {
    const [coord, img, country, ent] = await Promise.all([
      claim(id, 'P625').catch(() => null),
      claim(id, 'P18').catch(() => null),
      claim(id, 'P17').catch(() => null),
      getJSON(`${WD}action=wbgetentities&ids=${id}&props=labels&languages=ko|ja|zh|zh-tw|zh-hant|en`).catch(() => null),
    ]);
    let cc = '';
    if (country && country.id) { const iso = await claim(country.id, 'P297').catch(() => null); if (typeof iso === 'string') cc = iso.toLowerCase(); }
    const labels = (ent && ent.entities && ent.entities[id] && ent.entities[id].labels) || {};
    const lab = (k) => (labels[k] && labels[k].value) || '';
    return {
      id, cc,
      lat: coord ? +coord.latitude.toFixed(5) : null, lng: coord ? +coord.longitude.toFixed(5) : null,
      cover: typeof img === 'string' ? img : '',
      ko: lab('ko'), en: lab('en'), native: cc === 'jp' ? lab('ja') : (['cn', 'tw', 'hk', 'mo'].includes(cc) ? (lab(cc === 'cn' ? 'zh' : 'zh-tw') || lab('zh-hant') || lab('zh')) : ''),
    };
  }
  // 세로 표시 글자: 한자권은 현지 표기(大阪市 → 大阪), 그 밖에는 한국어 이름 앞 두 글자
  function markFor(d, title) {
    const n = (d && d.native || '').replace(/[市県府都道省区區]$/u, '');
    if (n && n.length <= 3) return n;
    if (n) return n.slice(0, 2);
    return String((d && d.ko) || title || '여행').replace(/\s+/g, '').replace(/(특별|광역)?(시|도|섬)$/u, '').slice(0, 2) || '旅';
  }
  async function timezone(lat, lng, cc) {
    try {
      if (lat == null) throw new Error('no coord');
      const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&timezone=auto&forecast_days=1&daily=sunrise`, 7000);
      if (j && j.timezone && j.timezone !== 'GMT') return j.timezone;
    } catch (e) { /* 기본값 */ }
    const c = info(cc);
    return (c && c.tz) || 'Asia/Seoul';
  }

  /* 환율: 원화 기준 최신 환율 (하루 한 번 갱신되는 무료 데이터, 12시간 캐시) */
  const FX_KEY = 'trips:fx';
  async function rates(force) {
    try {
      const c = JSON.parse(localStorage.getItem(FX_KEY) || 'null');
      if (!force && c && c.rates && Date.now() - c.at < 12 * 3600e3) return c;
    } catch (e) { /* ignore */ }
    const j = await getJSON('https://open.er-api.com/v6/latest/KRW');
    if (!j || j.result !== 'success' || !j.rates) throw new Error('fx');
    const c = { at: Date.now(), updated: j.time_last_update_utc || '', rates: j.rates };
    try { localStorage.setItem(FX_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
    return c;
  }
  // 현지 통화 100단위당 원화 (trip.rate100 형식)
  async function rate100(cur, force) {
    if (!cur || cur === 'KRW') return null;
    const c = await rates(force);
    const r = c.rates[cur];
    if (!r) throw new Error('no rate');
    const v = 100 / r;
    return v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  }
  const currencies = () => {
    const set = new Set(Object.values(COUNTRY).map((c) => c.cur));
    try { const c = JSON.parse(localStorage.getItem(FX_KEY) || 'null'); if (c && c.rates) Object.keys(c.rates).forEach((k) => set.add(k)); } catch (e) { /* ignore */ }
    return Array.from(set).sort();
  };

  /* ---------- 커버 사진 ----------
     새 여행은 만들 때 고른 목적지의 대표 사진(trip.cover)을 써요.
     예전 여행처럼 사진 정보가 없으면, 여행 이름으로 찾아서 이 기기에만 기억해요(trips:covers). 여행 데이터는 바꾸지 않아요. */
  const COVER_KEY = 'trips:covers';
  const coverUrl = (file, w = 1200) => (file ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}` : '');
  const coverPage = (file) => (file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}` : '');
  function readCovers() { try { return JSON.parse(localStorage.getItem(COVER_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function coverFile(id, t) {
    if (t && t.cover) return t.cover;
    const c = readCovers()[id];
    return c && c.title === (t && t.title) ? c.file || '' : '';
  }
  const pending = new Map();
  function findCover(id, t) {
    if (!t || t.cover || !t.title) return Promise.resolve(t && t.cover || '');
    const all = readCovers();
    const c = all[id];
    if (c && c.title === t.title && (c.file || Date.now() - c.at < 3 * 864e5)) return Promise.resolve(c.file || '');
    if (pending.has(id)) return pending.get(id);
    const job = (async () => {
      let file = '';
      try {
        const list = (await search(t.title.replace(/\s*(여행|가족여행|여행기)$/u, ''))).slice(0, 4);
        for (const r of list) {
          const [coord, img] = await Promise.all([claim(r.id, 'P625').catch(() => null), claim(r.id, 'P18').catch(() => null)]);
          if (!coord || typeof img !== 'string') continue;
          const ce = t.center;
          if (ce && Number.isFinite(ce.lat) && App.distKm({ lat: ce.lat, lng: ce.lng }, { lat: coord.latitude, lng: coord.longitude }) > 150) continue;
          file = img; break;
        }
      } catch (e) { /* 다음에 다시 */ }
      const next = readCovers();
      next[id] = { title: t.title, file, at: Date.now() };
      try { localStorage.setItem(COVER_KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
      pending.delete(id);
      return file;
    })();
    pending.set(id, job);
    return job;
  }

  App.Loc = {
    COUNTRY, info, countryName, langName, flag: FLAG, hints, localLabel, checklist, contacts,
    search, details, markFor, timezone, rates, rate100, currencies,
    coverUrl, coverPage, coverFile, findCover,
  };
})(window.App);
