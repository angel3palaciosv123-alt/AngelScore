/* Angel Score · interfaz interactiva (sin dependencias). Lee data/*.json generados por GitHub Actions. */
(() => {
  'use strict';

  // ================================================================ utilidades
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (p, d = 0) => (p == null || !isFinite(p) ? '—' : (p * 100).toFixed(d).replace('.', ',') + '%');
  const dec = (x, d = 1) => (x == null || !isFinite(x) ? '—' : Number(x).toFixed(d).replace('.', ','));
  const odd = (p) => (p > 0 ? (1 / p).toFixed(2).replace('.', ',') : '—');
  const oddN = (x) => (x == null ? '—' : Number(x).toFixed(2).replace('.', ','));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const dayKey = (d) => new Date(d).toLocaleDateString('en-CA');
  const fmtTime = (d) => new Date(d).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const fmtDate = (d) => new Date(d).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
  const SPORT = { basketball: 'NBA' };
  const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
  const html2el = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };

  function relDay(d) {
    const k = dayKey(d);
    if (k === dayKey(Date.now())) return 'Hoy';
    if (k === dayKey(Date.now() + 864e5)) return 'Mañana';
    if (k === dayKey(Date.now() - 864e5)) return 'Ayer';
    return fmtDate(d);
  }
  const when = (m) => (m.state === 'in' ? 'En vivo' : m.state === 'post' ? 'Final' : `${relDay(m.date)} ${fmtTime(m.date)}`);
  function ago(iso) {
    const min = Math.round((Date.now() - new Date(iso)) / 6e4);
    if (min < 1) return 'hace un momento';
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
  }

  // ---------- matemática (igual que el motor) ----------
  const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(z) {
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    z -= 1; let x = LG[0];
    for (let i = 1; i < 9; i++) x += LG[i] / (z + i);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  const pois = (k, l) => (l <= 0 ? (k === 0 ? 1 : 0) : Math.exp(-l + k * Math.log(l) - lgamma(k + 1)));
  function nb(k, mu, r) {
    if (!r) return pois(k, mu);
    if (mu <= 0) return k === 0 ? 1 : 0;
    const p = r / (r + mu);
    return Math.exp(lgamma(k + r) - lgamma(k + 1) - lgamma(r) + r * Math.log(p) + k * Math.log(1 - p));
  }
  function atLeast(k, mu, r) { if (k <= 0) return 1; let s = 0; for (let i = 0; i < k; i++) s += nb(i, mu, r); return clamp(1 - s, 0, 1); }
  const over = (L, mu, r) => atLeast(Math.floor(L) + 1, mu, r);
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
  const ncdf = (x, mu = 0, sd = 1) => 0.5 * (1 + erf((x - mu) / (sd * Math.SQRT2)));

  // ---------- íconos ----------
  const I = {
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.75 1-5.8L3.5 9.7l5.9-.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
    list: '<rect x="3.5" y="4" width="17" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 9.5h8M8 14.5h5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    ai: '<path d="M12 3l1.8 4.6L18.5 9.4l-4.7 1.8L12 16l-1.8-4.8L5.5 9.4l4.7-1.8zM18.5 15l.9 2.2 2.1.8-2.1.9-.9 2.1-.8-2.1-2.2-.9 2.2-.8z" fill="currentColor"/>',
    chart: '<path d="M4 19.5h16M7 16V11M12 16V6M17 16v-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    info: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 11v5.5M12 7.8v.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    search: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.2-4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    chev: '<path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    left: '<path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    ticket: '<path d="M4 7.5A2.5 2.5 0 016.5 5h11A2.5 2.5 0 0120 7.5V10a2 2 0 000 4v2.5a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5V14a2 2 0 000-4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M10 9.5h4M10 14.5h4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    empty: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 15c1-1.2 2.4-1.8 4-1.8s3 .6 4 1.8M9 9.5h.01M15 9.5h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

  const initials = (name) => (name || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  window.AS_imgFail = (img) => { const d = document.createElement('div'); d.className = 'initials'; d.textContent = img.dataset.ini || '?'; img.replaceWith(d); };
  const photo = (src, name) => (src
    ? `<img class="ph" src="${esc(src)}" alt="${esc(name)}" loading="lazy" referrerpolicy="no-referrer" data-ini="${esc(initials(name))}" onerror="AS_imgFail(this)">`
    : `<div class="initials">${esc(initials(name))}</div>`);
  const logo = (src, alt = '', cls = '') => (src
    ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">`
    : `<span class="${cls}" style="display:inline-block;width:22px;height:22px"></span>`);

  // ================================================================ estado
  const TABS = [
    { id: 'destacados', label: 'Destacados', icon: 'star' },
    { id: 'partidos', label: 'Partidos', icon: 'list' },
    { id: 'ia', label: 'Angel IA', icon: 'ai' },
    { id: 'historial', label: 'Historial', icon: 'chart' },
    { id: 'metodo', label: 'Cómo funciona', short: 'Método', icon: 'info' },
  ];
  const STABS = ['Resumen', 'Mercados', 'Jugadores', 'Forma', 'Angel IA'];
  const S = {
    matches: [], leagues: [], history: { picks: [], summary: null }, meta: null, updatedAt: null, loaded: false, error: null,
    tab: 'destacados', pickSport: 'all', pickKind: 'all',
    day: null, sport: 'all', q: '', league: null, closed: new Set(),
    feed: 'all', feedLimit: 40, hSport: 'all', hRes: 'all', hLimit: 30,
    openId: null, starters: {}, graded: {}, pteam: 'home', lines: {}, pstat: {}, cs: null, book: '', liveOk: true,
  };
  let TICKET = [];
  try { TICKET = JSON.parse(localStorage.getItem('as_ticket') || '[]'); } catch { TICKET = []; }
  const REG = new Map(); // selecciones disponibles para la combinada
  const LB = {}; // cajas de línea ajustable (se vuelven a dibujar al cambiar la línea)
  const byId = () => new Map(S.matches.map((m) => [m.id, m]));

  // ================================================================ datos
  async function getData(file) {
    if (window.AS_DATA && window.AS_DATA[file]) return JSON.parse(JSON.stringify(window.AS_DATA[file]));
    const r = await fetch(`data/${file}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.json();
  }
  async function load(silent) {
    try {
      const [m, h, meta] = await Promise.all([getData('matches.json'), getData('history.json').catch(() => ({ picks: [], summary: null })), getData('meta.json').catch(() => null)]);
      if (silent && m.updatedAt === S.updatedAt) return;
      Object.assign(S, { matches: m.matches || [], leagues: m.leagues || [], updatedAt: m.updatedAt, history: h, meta, loaded: true, error: null });
      if (!S.day) S.day = defaultDay();
      S.matches.forEach(applyLineups);
      applyGrades();
    } catch (err) {
      if (silent) return;
      Object.assign(S, { error: err, loaded: true });
    }
    renderAll();
  }
  // Con el quinteto publicado solo quedan los pronósticos de titulares.
  function applyLineups(m) {
    const P = m.prediction;
    if (!P?.lineup) return;
    P.all ||= { players: P.players || [], picks: P.picks || [] };
    const set = {};
    for (const side of ['home', 'away']) {
      const tid = m[side].id, live = S.starters[m.id]?.[tid], L = P.lineup[side];
      const ids = live ? live.map((x) => x.id) : L.starterIds || [];
      if (ids.length !== 5) continue;
      set[tid] = new Set(ids);
      L.confirmed = true;
      if (live) {
        const names = live.map((x) => x.name || P.all.players.find((p) => p.id === x.id)?.name).filter(Boolean);
        if (names.length) L.starters = names;
      }
    }
    P.players = P.all.players.filter((p) => !set[p.teamId] || set[p.teamId].has(p.id)).map((p) => ({ ...p, starter: !!set[p.teamId] }));
    P.picks = P.all.picks.filter((p) => !p.player || !set[p.player.teamId] || set[p.player.teamId].has(p.player.id))
      .map((p) => (p.player ? { ...p, starter: !!set[p.player.teamId] } : p));
  }
  // Quintetos directo de ESPN, sin esperar a que GitHub actualice.
  const near = (m, now = Date.now()) => { const t = new Date(m.date).getTime(); return m.state === 'in' || (m.state === 'pre' && t - now < 90 * 6e4 && now - t < 4 * 36e5); };
  const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  async function fetchStarters(m) {
    const sum = await getJson(`https://site.api.espn.com/apis/site/v2/sports/basketball/${m.league}/summary?event=${m.id}`);
    const out = {};
    for (const side of ['home', 'away']) {
      const tid = m[side].id;
      const box = (sum?.boxscore?.players || []).find((t) => String(t.team?.id) === tid);
      let list = (box?.statistics?.[0]?.athletes || []).filter((a) => a.starter).map((a) => ({ id: String(a.athlete?.id), name: a.athlete?.displayName }));
      if (list.length !== 5) {
        const core = await getJson(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/${m.league}/events/${m.id}/competitions/${m.id}/competitors/${tid}/roster`);
        list = (core?.entries || []).filter((e) => e.starter).map((e) => ({ id: String(e.playerId) }));
      }
      if (list.length === 5) out[tid] = list;
    }
    return out;
  }
  async function liveLineups() {
    if (document.hidden || window.AS_DATA) return;
    let changed = false, openChanged = false;
    await Promise.all(S.matches.filter((m) => m.prediction && near(m)).map(async (m) => {
      const got = await fetchStarters(m);
      const cur = S.starters[m.id] || {}, next = { ...cur, ...got };
      if (JSON.stringify(next) === JSON.stringify(cur)) return;
      S.starters[m.id] = next;
      applyLineups(byId().get(m.id) || m);
      changed = true;
      if (m.id === S.openId) openChanged = true;
    }));
    if (!changed) return;
    renderAll();
    if (openChanged) {
      const tab = $$('.stab', sheet).findIndex((b) => b.classList.contains('on'));
      renderSheet(byId().get(S.openId), Math.max(0, tab));
    }
  }
  // Califica en el navegador los partidos terminados que GitHub todavía no ha procesado.
  async function gradeNow() {
    if (document.hidden || window.AS_DATA) return;
    const due = S.matches.filter((m) => m.prediction && !m.graded?.length && !S.graded[m.id] && Date.now() - new Date(m.date).getTime() > 1.75 * 36e5);
    if (!due.length) return;
    let lib;
    try { lib = await import('../scripts/lib/grading.mjs'); } catch { return; }
    let changed = false;
    await Promise.all(due.map(async (m) => {
      const sum = await getJson(`https://site.api.espn.com/apis/site/v2/sports/basketball/${m.league}/summary?event=${m.id}`);
      const game = finalGame(sum);
      if (!game) return;
      const starters = {};
      for (const p of Object.values(game.players)) if (p.starter) (starters[p.teamId] ||= new Set()).add(p.id);
      const score = { home: Object.values(game.teams).find((t) => t.home)?.score, away: Object.values(game.teams).find((t) => !t.home)?.score };
      const picks = (m.prediction.all?.picks || m.prediction.picks || []).filter((p) => !p.player || starters[p.player.teamId]?.size !== 5 || starters[p.player.teamId].has(p.player.id));
      S.graded[m.id] = { score, picks: picks.map((p) => {
        const g = lib.gradePick(p, game);
        return {
          id: p.id, eventId: m.id, sport: m.sport, league: m.league, leagueName: m.leagueName, date: m.date,
          home: { name: m.home.short, logo: m.home.logo }, away: { name: m.away.short, logo: m.away.logo }, score: `${score.home}-${score.away}`,
          kind: p.kind, market: p.market, label: p.label, short: p.short, prob: p.prob, fair: p.fair, player: p.player || null, team: p.team || null,
          line: p.grade?.line ?? null, result: g.result, actual: g.actual, text: g.text,
        };
      }) };
      changed = true;
    }));
    if (!changed) return;
    applyGrades(lib);
    renderAll();
    if (S.openId && S.graded[S.openId]) renderSheet(byId().get(S.openId), Math.max(0, $$('.stab', sheet).findIndex((b) => b.classList.contains('on'))));
  }
  let summarize = null;
  function applyGrades(lib) {
    if (lib) summarize = lib.summarizeHistory;
    const known = new Set(S.history.picks.map((h) => h.id));
    const extra = [];
    for (const m of S.matches) {
      const g = S.graded[m.id];
      if (!g || m.graded?.length) continue;
      m.state = 'post'; m.status = 'Final';
      m.home.score = g.score.home; m.away.score = g.score.away;
      m.graded = g.picks;
      extra.push(...g.picks.filter((p) => !known.has(p.id)));
    }
    if (!extra.length || !summarize) return;
    const picks = [...extra, ...S.history.picks].sort((a, b) => new Date(b.date) - new Date(a.date));
    S.history = { ...S.history, picks, summary: summarize(picks) };
  }
  function finalGame(sum) {
    const comp = sum?.header?.competitions?.[0];
    if (!comp?.status?.type?.completed) return null;
    const game = { teams: {}, players: {} };
    for (const c of comp.competitors || []) game.teams[c.team?.id ?? c.id] = { home: c.homeAway === 'home', score: Number(c.score) };
    const KEY = { MIN: 'min', PTS: 'pts', REB: 'reb', AST: 'ast', '3PT': '3pm' };
    for (const t of sum.boxscore?.players || []) for (const block of t.statistics || []) {
      const labels = block.labels || block.names || [];
      for (const a of block.athletes || []) {
        if (!a.athlete?.id) continue;
        const s = {};
        (a.stats || []).forEach((v, i) => { const k = KEY[labels[i]]; if (k) s[k] = Number(String(v).split('-')[0]) || 0; });
        const played = !a.didNotPlay && (a.stats || []).length > 0 && s.min !== 0;
        if (played) s.pra = (s.pts || 0) + (s.reb || 0) + (s.ast || 0);
        game.players[a.athlete.id] = { id: String(a.athlete.id), teamId: String(t.team?.id), starter: !!a.starter, played, stats: s };
      }
    }
    return Object.keys(game.players).length ? game : null;
  }
  function defaultDay() {
    const days = [...new Set(S.matches.map((m) => dayKey(m.date)))].sort();
    const today = dayKey(Date.now());
    return days.includes(today) ? today : days.find((d) => d > today) || days[days.length - 1] || today;
  }

  // ================================================================ piezas
  function ring(p, size = 64) {
    const r = 26, c = 2 * Math.PI * r, v = clamp(p || 0, 0, 1);
    const col = v >= 0.75 ? 'var(--green)' : v >= 0.62 ? 'var(--sky)' : 'var(--amber)';
    return `<div class="ring" style="--s:${size}px"><svg viewBox="0 0 64 64"><circle class="trk" cx="32" cy="32" r="${r}" fill="none" stroke-width="6"/><circle class="val" cx="32" cy="32" r="${r}" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 ${c.toFixed(1)}" data-dash="${(v * c).toFixed(1)} ${c.toFixed(1)}"/></svg><b data-count="${Math.round(v * 100)}" data-suf="%">${Math.round(v * 100)}%</b></div>`;
  }
  function bars(values, line, cmp = 'gt') {
    if (!values?.length) return '';
    const vals = [...values].reverse();
    const max = Math.max(line + 1, ...vals.filter((v) => v != null), 1);
    const ok = (v) => (cmp === 'ge' ? v >= line : v > line);
    const items = vals.map((v) => (v == null
      ? '<div class="b na" title="No jugó"><i></i></div>'
      : `<div class="b ${ok(v) ? 'ok' : ''}"><i style="height:${Math.max(5, (v / max) * 100)}%"></i><span>${dec(v, 0)}</span></div>`)).join('');
    const lineY = cmp === 'ge' ? line - 0.5 : line;
    return `<div class="bars">${items}<div class="lnw"><div class="ln" style="bottom:${clamp((lineY / max) * 100, 0, 100)}%"></div></div></div>`;
  }
  function avatar(o, size = 48) {
    if (o.player) return `<div class="av" style="--a:${size}px">${photo(o.player.photo, o.player.name)}${o.player.teamLogo ? logo(o.player.teamLogo, '', 'badge') : ''}</div>`;
    if (o.team?.logo) return `<div class="av team" style="--a:${size}px">${logo(o.team.logo, o.team.name, 'ph')}</div>`;
    return `<div class="av team" style="--a:${size}px">${logo(o.homeLogo, '', 'ph')}${o.awayLogo ? logo(o.awayLogo, '', 'badge') : ''}</div>`;
  }
  const RES = { hit: ['hit', 'Acertó'], miss: ['miss', 'Falló'], void: ['void', 'Anulado'] };
  const resTag = (g) => (g && RES[g.result] ? `<span class="tag ${RES[g.result][0]}">${RES[g.result][1]}</span>` : '');
  const seg = (k, opts) => `<div class="seg" data-k="${k}"><span class="ind"></span>${opts.map(([v, l]) => `<button class="${S[k] === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const empty = (t, txt) => `<div class="empty">${icon('empty')}<b>${esc(t)}</b>${txt ? `<p>${txt}</p>` : ''}</div>`;
  const noData = () => empty('Todavía no hay datos', 'En GitHub abre <code>Actions</code> → <code>Actualizar datos de Angel Score</code> → <code>Run workflow</code>. En unos minutos aparecerán los partidos.');

  // selecciones de la combinada
  function sel(key, o) { REG.set(key, { key, ...o }); return key; }
  const inTicket = (key) => TICKET.some((t) => t.key === key);
  const addInner = (on, lbl) => `${icon(on ? 'check' : 'plus')}${lbl ? `<span>${on ? 'Agregada' : lbl}</span>` : ''}`;
  const addBtn = (key, lbl = 'Combinada') => `<button class="add ${inTicket(key) ? 'on' : ''}" data-add="${esc(key)}" data-lbl="${esc(lbl)}" aria-label="Agregar a la combinada">${addInner(inTicket(key), lbl)}</button>`;
  function pickSel(p, m) {
    return sel(`pk|${p.id}`, {
      label: p.label, short: p.player ? `${p.player.short || p.player.name}: ${p.short}` : p.short, prob: p.prob, matchId: m.id, match: `${m.home.short} vs ${m.away.short}`,
      img: p.player?.photo || p.team?.logo || m.home.logo, name: p.player?.name || p.team?.name || m.home.short, isPlayer: !!p.player,
    });
  }

  // carrusel
  function carousel(id, items, title, sub) {
    return `<div class="car" data-car="${id}"><div class="car-nav sec"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
      <div class="car-btns"><button class="car-btn" data-dir="-1" aria-label="Anterior">${icon('left')}</button><button class="car-btn" data-dir="1" aria-label="Siguiente">${icon('chev')}</button></div></div>
      <div class="car-track">${items.join('')}</div><div class="dots">${items.length > 1 ? items.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('') : ''}</div></div>`;
  }
  function bindCarousels(root) {
    $$('.car', root).forEach((car) => {
      const track = $('.car-track', car), dots = $$('.dots i', car), [bp, bn] = $$('.car-btn', car);
      const step = () => (track.firstElementChild?.offsetWidth || 300) + 14;
      const upd = () => {
        const i = Math.round(track.scrollLeft / step());
        dots.forEach((d, j) => d.classList.toggle('on', j === i));
        bp.disabled = track.scrollLeft < 8;
        bn.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 8;
      };
      track.addEventListener('scroll', () => requestAnimationFrame(upd), { passive: true });
      [bp, bn].forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); track.scrollBy({ left: step() * Number(b.dataset.dir), behavior: 'smooth' }); }));
      upd();
    });
  }

  // animaciones al entrar en pantalla
  const io = new IntersectionObserver((ents) => {
    for (const e of ents) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      io.unobserve(el);
      reveal(el);
    }
  }, { threshold: 0.12 });
  function reveal(el) {
    el.classList.add('in');
    $$('.ring .val', el).forEach((c) => { c.style.strokeDasharray = c.dataset.dash; });
    $$('[data-count]', el).forEach(countUp);
    if (el.classList.contains('typing')) setTimeout(() => el.classList.remove('typing'), 350 + Math.random() * 300);
  }
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = 1;
    const to = Number(el.dataset.count), suf = el.dataset.suf || '';
    if (!isFinite(to)) return;
    const t0 = performance.now(), dur = 900;
    const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; el.textContent = Math.round(to * e) + suf; if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function animateIn(root) {
    $$('.rv:not(.in), .typing', root).forEach((el) => io.observe(el));
    placeSegs(root);
    bindCarousels(root);
  }
  function placeSegs(root = document) {
    $$('.seg', root).forEach((s) => {
      const on = $('button.on', s), ind = $('.ind', s);
      if (on && ind && on.offsetWidth) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft}px)`; }
    });
  }

  // ================================================================ estructura: pestañas + páginas deslizables
  const pager = $('#pager');
  function renderNav() {
    const html = (mobile) => `<span class="tab-ind"></span>` + TABS.map((t) => `<button class="tab ${S.tab === t.id ? 'on' : ''}" data-tab="${t.id}">${icon(t.icon)}<span>${esc(mobile && t.short ? t.short : t.label)}</span></button>`).join('');
    $('#tabs').innerHTML = html(false);
    $('#bottomNav').innerHTML = html(true);
    updStamp();
    $('#searchBtn').innerHTML = icon('search');
    themeIcon();
    requestAnimationFrame(() => moveInd(TABS.findIndex((t) => t.id === S.tab)));
  }
  function updStamp() {
    const up = S.updatedAt;
    $('#updated').innerHTML = up ? `<span class="dot ${Date.now() - new Date(up) > 5 * 36e5 ? 'old' : ''}"></span>Actualizado ${ago(up)}` : '';
  }
  function moveInd(f) {
    for (const nav of [$('#tabs'), $('#bottomNav')]) {
      const tabs = $$('.tab', nav), ind = $('.tab-ind', nav);
      if (!tabs.length || !ind || !tabs[0].offsetWidth) continue;
      const i = clamp(Math.floor(f), 0, tabs.length - 1), j = clamp(i + 1, 0, tabs.length - 1), t = f - i;
      const a = tabs[i], b = tabs[j];
      ind.style.width = (a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t) + 'px';
      ind.style.transform = `translateX(${a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t}px)`;
    }
  }
  let scrollT;
  pager.addEventListener('scroll', () => {
    const f = pager.scrollLeft / pager.clientWidth;
    requestAnimationFrame(() => moveInd(f));
    clearTimeout(scrollT);
    scrollT = setTimeout(() => {
      const id = TABS[Math.round(pager.scrollLeft / pager.clientWidth)]?.id;
      if (id && id !== S.tab) {
        S.tab = id;
        $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
        if (!S.openId) history.replaceState(null, '', '#' + id);
        placeSegs($(`#pg-${id}`));
      }
    }, 90);
  }, { passive: true });
  function goTab(id, smooth = true) {
    const idx = Math.max(0, TABS.findIndex((t) => t.id === id));
    S.tab = TABS[idx].id;
    $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
    pager.scrollTo({ left: idx * pager.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    moveInd(idx);
    if (!S.openId) history.replaceState(null, '', '#' + S.tab);
    setTimeout(() => placeSegs($(`#pg-${S.tab}`)), smooth ? 400 : 0);
  }
  window.addEventListener('resize', () => {
    const idx = TABS.findIndex((t) => t.id === S.tab);
    pager.scrollLeft = idx * pager.clientWidth;
    moveInd(idx);
    placeSegs();
  });

  // tema claro / azul noche
  function themeIcon() { $('#themeBtn').innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'); }
  $('#themeBtn').addEventListener('click', () => {
    const d = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = d;
    try { localStorage.setItem('as_theme', d); } catch { /* sin almacenamiento */ }
    themeIcon();
    toast(d === 'dark' ? 'Modo azul noche' : 'Modo claro');
  });
  if (!document.documentElement.dataset.theme && window.matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark';

  // ================================================================ Destacados
  function featured() {
    const now = Date.now(), out = [];
    for (const m of S.matches) {
      if (!m.prediction?.picks?.length || m.state === 'post') continue;
      if (m.state === 'pre' && new Date(m.date) - now > 60 * 36e5) continue;
      if (S.pickSport !== 'all' && m.sport !== S.pickSport) continue;
      for (const p of m.prediction.picks) {
        if (S.pickKind !== 'all' && p.kind !== S.pickKind) continue;
        if (p.prob < 0.58) continue;
        out.push({ p, m, s: p.prob * (p.kind === 'player' ? 1.05 : 1) * (m.priority === 1 ? 1.03 : 1) });
      }
    }
    out.sort((a, b) => b.s - a.s);
    const per = {};
    return out.filter((x) => (per[x.m.id] = (per[x.m.id] || 0) + 1) <= 2).slice(0, 15);
  }
  function featCard({ p, m }) {
    const key = pickSel(p, m);
    const isP = !!p.player;
    const who = isP ? `${p.player.name} · ${p.player.teamName || ''}` : p.team ? p.team.name : `${m.home.short} vs ${m.away.short}`;
    const pic = isP
      ? `<div class="fc-photo">${photo(p.player.photo, p.player.name)}${p.player.teamLogo ? logo(p.player.teamLogo, '', 'badge') : ''}</div>`
      : `<div class="fc-photo team">${logo(p.team?.logo || m.home.logo, '', 'ph')}${!p.team ? logo(m.away.logo, '', 'badge') : ''}</div>`;
    const rec = p.recent ? `<div>${bars(p.recent.values, p.recent.line)}<div class="bars-cap"><span>Últimos ${p.recent.games}</span><span><b>${p.recent.hits}/${p.recent.games}</b> superó ${dec(p.recent.line)}</span></div></div>` : `<div class="fc-why">${esc(p.why)}</div>`;
    return `<article class="fc rv" data-open="${esc(m.id)}" ${isP ? `data-player="${esc(p.player.id)}"` : ''}>
      <div class="fc-top"><div class="fc-tags"><span class="pill">${esc(p.market)}</span><span class="pill ${esc(p.conf)}">Confianza ${esc(String(p.conf).toLowerCase())}</span></div>${pic}<div class="fc-ring">${ring(p.prob, 74)}</div></div>
      <div class="fc-body"><div><h3>${esc(p.short)}</h3><div class="who">${esc(who)}${p.starter ? ' · <span class="st">Titular</span>' : ''}</div></div>${rec}
        <div class="fc-foot"><div class="m">${logo(m.leagueLogo)}<span>${esc(m.home.short)} vs ${esc(m.away.short)} · ${esc(when(m))}</span></div><b>@${odd(p.prob)}</b>${addBtn(key, '')}</div></div></article>`;
  }
  // Combinada sugerida: líneas con 72%–85%, cuota justa total entre 2 y 3.
  function safeCombo() {
    const now = Date.now(), pool = [];
    for (const m of S.matches) {
      if (m.state !== 'pre') continue;
      const t = new Date(m.date).getTime();
      if (t <= now || t - now > 36 * 36e5) continue;
      for (const p of m.prediction?.picks || []) if (p.odds || (p.prob >= 0.72 && p.prob <= 0.85)) pool.push({ p, m, o: p.odds || 1 / p.prob });
    }
    pool.sort((a, b) => !!b.p.odds - !!a.p.odds || b.p.prob - a.p.prob);
    const legs = [], used = {};
    let prob = 1, total = 1;
    // primero una por partido (independientes); si no alcanza, hasta dos
    for (const maxPerGame of [1, 2]) {
      for (const x of pool) {
        if (total >= 2) break;
        const who = x.p.player?.id || x.p.team?.id;
        if (who && legs.some((l) => (l.p.player?.id || l.p.team?.id) === who)) continue;
        if (legs.includes(x) || (used[x.m.id] || 0) >= maxPerGame || total * x.o > 3) continue;
        legs.push(x); used[x.m.id] = (used[x.m.id] || 0) + 1; prob *= x.p.prob; total *= x.o;
      }
    }
    return total >= 2 ? { legs, prob, total, real: legs.every((l) => l.p.odds), sameGame: Object.values(used).some((n) => n > 1) } : null;
  }
  function comboBox() {
    const c = safeCombo();
    if (!c) return `<div class="sec"><div><h2>Combinada del día</h2></div></div>${empty('Hoy no alcanza para cuota 2', 'No hay suficientes líneas seguras en las próximas 36 horas. Mejor no forzarla.')}`;
    return `<div class="sec"><div><h2>Combinada del día</h2><p>Líneas bajas, cuota total entre 2 y 3</p></div></div>
      <div class="box">${c.legs.map(({ p, m }) => `<div class="mp" data-open="${esc(m.id)}">${avatar({ player: p.player, team: p.team, homeLogo: m.home.logo, awayLogo: m.away.logo }, 44)}<div><b class="${p.starter ? 'st' : ''}">${esc(p.label)}</b><small>${esc(m.home.short)} vs ${esc(m.away.short)} · ${esc(when(m))}${p.player ? (p.starter ? ' · <span class="st">Titular</span>' : ' · alineación por confirmar') : ''}</small></div><div class="rt"><strong>${pct(p.prob)}</strong><small>${p.odds ? `${oddN(p.odds)} ${esc(p.book)}` : `justa ${odd(p.prob)}`}</small>${addBtn(pickSel(p, m), '')}</div></div>`).join('')}
        <div class="tk-sum"><div><small>Probabilidad de acertar todas</small><b>${pct(c.prob)}</b></div><div><small>${c.real ? 'Cuota real' : 'Cuota estimada'}</small><b>${oddN(c.total)}</b></div></div>
        <p style="margin:10px 0;color:var(--muted);font-size:13px">Falla ${pct(1 - c.prob)} de las veces según el modelo. ${c.real ? 'Confirma la cuota en tu casa antes de apostar.' : 'Sin cuota de casa en todas las selecciones: compárala en Betano.'}${c.sameGame ? ' Hay selecciones del mismo partido: la probabilidad es aproximada.' : ''}</p>
        <button class="btn" data-use-combo>Usar esta combinada</button></div>`;
  }
  function probBar(m) {
    const P = m.prediction;
    if (!P) return '';
    if (m.sport === 'soccer') { const r = P.markets.result; return `<div class="pbar"><i class="h" style="width:${r.home * 100}%"></i><i class="d" style="width:${r.draw * 100}%"></i><i class="a" style="width:${r.away * 100}%"></i></div><div class="plab"><span>1 <b>${pct(r.home)}</b></span><span>X <b>${pct(r.draw)}</b></span><span>2 <b>${pct(r.away)}</b></span></div>`; }
    const w = P.markets.win;
    return `<div class="pbar"><i class="h" style="width:${w.home * 100}%"></i><i class="a" style="width:${w.away * 100}%"></i></div><div class="plab"><span>${esc(m.home.abbr || 'Local')} <b>${pct(w.home)}</b></span><span>${esc(m.away.abbr || 'Visita')} <b>${pct(w.away)}</b></span></div>`;
  }
  function matchCard(m) {
    const mid = m.state === 'pre' ? `<div class="vs">${esc(fmtTime(m.date))}<br><small style="font-weight:600">${esc(relDay(m.date))}</small></div>` : `<div class="sc">${m.home.score ?? 0}-${m.away.score ?? 0}</div>`;
    return `<article class="mc rv" data-open="${esc(m.id)}"><div class="mc-h">${logo(m.leagueLogo)}<span>${esc(m.leagueName)}</span>${m.state === 'in' ? `<b class="live">${esc(m.clock || 'Vivo')}</b>` : ''}</div>
      <div class="mc-t"><div>${logo(m.home.logo, m.home.short)}${esc(m.home.short)}</div>${mid}<div>${logo(m.away.logo, m.away.short)}${esc(m.away.short)}</div></div>${probBar(m)}</article>`;
  }
  function renderDestacados() {
    const el = $('#pg-destacados');
    if (!S.loaded) { el.innerHTML = '<div class="sk" style="height:220px"></div><div class="sk" style="height:360px;margin-top:20px"></div>'; return; }
    if (S.error || !S.matches.length) { el.innerHTML = noData(); return; }
    const sum = S.history.summary;
    const active = S.matches.filter((m) => m.state !== 'post' && m.prediction).reduce((s, m) => s + m.prediction.picks.length, 0);
    const today = S.matches.filter((m) => dayKey(m.date) === dayKey(Date.now())).length;
    const picks = featured();
    const upcoming = S.matches.filter((m) => m.state !== 'post')
      .sort((a, b) => (b.state === 'in') - (a.state === 'in') || (!!b.prediction - !!a.prediction) || new Date(a.date) - new Date(b.date)).slice(0, 12);
    const feed = S.history.picks.filter((h) => h.result !== 'void').slice(0, 3);
    const kpi = (v, suf, l) => `<div class="kpi"><div class="v" ${v != null ? `data-count="${v}" data-suf="${suf}"` : ''}>${v != null ? v + suf : '—'}</div><div class="l">${l}</div></div>`;
    el.innerHTML = `
      <div class="hero rv"><div><h1>Pronósticos con datos, no con corazonadas</h1><p>Desliza entre secciones, ajusta las líneas a tu gusto y arma combinadas. Angel IA revisa cada recomendación después del partido.</p></div>
        <div class="kpis">${kpi(sum?.rate != null ? Math.round(sum.rate * 100) : null, '%', `Acierto histórico${sum?.total ? ` · ${sum.hits}/${sum.total}` : ''}`)}${kpi(sum?.last7?.rate != null ? Math.round(sum.last7.rate * 100) : null, '%', 'Últimos 7 días')}${kpi(active, '', 'Recomendaciones activas')}${kpi(today, '', 'Partidos hoy')}</div></div>
      ${comboBox()}
      <div class="row" style="margin-top:22px">${seg('pickKind', [['all', 'Todas'], ['player', 'Jugadores'], ['team', 'Equipos']])}</div>
      ${picks.length ? carousel('top', picks.map(featCard), 'Mejores recomendaciones', 'Desliza o usa las flechas · toca una tarjeta para abrir el partido') : `<div class="sec"><div><h2>Mejores recomendaciones</h2></div></div>${empty('Sin recomendaciones por ahora', 'No hay partidos próximos con datos suficientes para este filtro.')}`}
      ${upcoming.length ? carousel('next', upcoming.map(matchCard), 'Próximos partidos', 'Probabilidades, mercados y jugadores en un toque') : ''}
      ${feed.length ? `<div class="sec"><div><h2>Angel IA dice</h2><p>Lo último que se calificó</p></div><button class="chip" data-tab="ia">Abrir chat</button></div><div class="chat">${feed.map(chatGraded).join('')}</div>` : ''}
      <p class="legal">Probabilidades estimadas con datos públicos de ESPN. No son certezas: +18, juega con responsabilidad.</p>`;
    animateIn(el);
  }

  // ================================================================ Partidos
  function filtered() {
    const q = S.q.trim().toLowerCase();
    return S.matches.filter((m) => {
      if (S.sport !== 'all' && m.sport !== S.sport) return false;
      if (S.league && m.league !== S.league) return false;
      if (q) return [m.home.name, m.away.name, m.home.abbr, m.away.abbr, m.leagueName, ...(m.prediction?.players || []).map((p) => p.name)].join(' ').toLowerCase().includes(q);
      if (S.league) return true;
      return dayKey(m.date) === S.day;
    });
  }
  function matchRow(m) {
    const P = m.prediction, done = m.state !== 'pre';
    const lose = (s) => m.state === 'post' && m.home.score != null && (s === 'h' ? m.home.score < m.away.score : m.away.score < m.home.score);
    const tl = (t, s) => `<div class="tl ${lose(s) ? 'lose' : ''}">${logo(t.logo, t.short)}<span class="nm">${esc(t.name)}</span>${done && t.score != null ? `<span class="sc">${t.score}</span>` : ''}</div>`;
    let pr = '<div class="mr-top" style="color:var(--muted);font-weight:600">Sin pronóstico (pocos datos)</div>';
    if (P) {
      pr = probBar(m);
      const g = (m.graded || []).filter((x) => x.result !== 'void');
      if (g.length) pr += `<div class="mr-top">Angel IA acertó ${g.filter((x) => x.result === 'hit').length} de ${g.length}</div>`;
      else if (P.picks?.[0]) { const p = P.picks[0]; pr += `<div class="mr-top">★ ${esc(p.player ? p.player.short + ': ' : '')}${esc(p.short)} · ${pct(p.prob)}</div>`; }
    }
    const t = m.state === 'in' ? `<span class="live">${esc(m.clock || 'Vivo')}</span>` : m.state === 'post' ? esc(m.status || 'Final') : fmtTime(m.date);
    return `<div class="mr" data-open="${esc(m.id)}"><div class="mr-time">${t}${S.q || S.league ? `<br><small style="font-weight:600">${esc(relDay(m.date))}</small>` : ''}</div><div class="mr-teams">${tl(m.home, 'h')}${tl(m.away, 'a')}</div><div class="mr-prob">${pr}</div>${icon('chev')}</div>`;
  }
  function renderPartidos(keepFocus) {
    const el = $('#pg-partidos');
    if (!S.loaded) { el.innerHTML = '<div class="sk" style="height:420px"></div>'; return; }
    if (S.error || !S.matches.length) { el.innerHTML = noData(); return; }
    const days = [...new Set(S.matches.map((m) => dayKey(m.date)))].sort();
    const cnt = (d) => S.matches.filter((m) => dayKey(m.date) === d && (S.sport === 'all' || m.sport === S.sport)).length;
    const list = filtered();
    const lg = Object.fromEntries(S.leagues.map((l) => [l.slug, l]));
    const groups = new Map();
    for (const m of list) { if (!groups.has(m.league)) groups.set(m.league, []); groups.get(m.league).push(m); }
    const order = [...groups.keys()].sort((a, b) => (lg[a]?.priority ?? 9) - (lg[b]?.priority ?? 9) || String(lg[a]?.name).localeCompare(String(lg[b]?.name)));
    const st = el.scrollTop;
    el.innerHTML = `
      <div class="sec"><div><h2>Partidos</h2><p>${list.length} ${list.length === 1 ? 'partido' : 'partidos'}${S.q ? ` para “${esc(S.q)}”` : ''}</p></div></div>
      <div class="row"><div class="field">${icon('search')}<input id="q" type="search" placeholder="Equipo o jugador…" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search"></div></div>
      ${S.league ? `<div class="row" style="margin-top:10px"><span class="filter-on">${esc(lg[S.league]?.name || S.league)}<button data-clear-league aria-label="Quitar filtro">${icon('close')}</button></span></div>` : ''}
      ${S.q || S.league ? '' : `<div class="chips" style="margin-top:12px">${days.map((d) => `<button class="chip ${S.day === d ? 'on' : ''}" data-day="${d}">${esc(relDay(d + 'T12:00:00'))}<small>${cnt(d)}</small></button>`).join('')}</div>`}
      ${order.length ? order.map((slug) => {
        const ms = groups.get(slug).sort((a, b) => new Date(a.date) - new Date(b.date));
        const L = lg[slug] || { name: ms[0].leagueName, logo: ms[0].leagueLogo };
        return `<div class="lg ${S.closed.has(slug) ? 'closed' : ''}"><button class="lg-h" data-lg="${esc(slug)}">${logo(L.logo || ms[0].leagueLogo)}<b>${esc(L.name || ms[0].leagueName)}</b><small>${SPORT[ms[0].sport]} · ${ms.length}</small>${icon('chev')}</button><div class="lg-b"><div>${ms.map(matchRow).join('')}</div></div></div>`;
      }).join('') : `<div style="margin-top:16px">${empty('Sin partidos', 'Prueba otro día, deporte o búsqueda.')}</div>`}`;
    el.scrollTop = st;
    placeSegs(el);
    if (keepFocus) { const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }

  // ================================================================ Angel IA (chat)
  function chatGraded(h) {
    return `<div class="msg"><div class="ai-ic">${icon('ai')}</div><div class="bub typing" data-open="${esc(h.eventId)}"><span class="dots3"><i></i><i></i><i></i></span><div class="content">
      <p>En <b>${esc(h.home.name)} vs ${esc(h.away.name)}</b> recomendé <b>${esc(h.label)}</b> con ${pct(h.prob)}.</p>
      <div class="meta"><span>${esc(h.leagueName || '')}</span>·<span>${esc(fmtDate(h.date))}</span>·<span>cuota justa ${oddN(h.fair)}</span></div>
      <div class="res ${esc(h.result)}">${resTag(h)}<span>${esc(h.text)}${h.score ? ` · final ${esc(h.score)}` : ''}</span></div></div></div></div>`;
  }
  function chatPending(p, m) {
    return `<div class="msg"><div class="ai-ic">${icon('ai')}</div><div class="bub typing" data-open="${esc(m.id)}" ${p.player ? `data-player="${esc(p.player.id)}"` : ''}><span class="dots3"><i></i><i></i><i></i></span><div class="content">
      <p>Para <b>${esc(m.home.short)} vs ${esc(m.away.short)}</b> recomiendo <b>${esc(p.label)}</b> · ${pct(p.prob)}.</p>
      <div class="meta">${logo(m.leagueLogo)}<span>${esc(when(m))}</span>·<span>cuota justa ${odd(p.prob)}</span></div>
      <p style="margin-top:8px;font-size:13px;color:var(--ink-2)">${esc(p.why)}</p>
      <div class="res ${m.state === 'in' ? 'live' : 'pend'}">${m.state === 'in' ? `<span class="tag live">${esc(m.clock || 'En vivo')}</span>` : '<span class="tag pend">Esperando el partido</span>'}${m.state === 'pre' ? addBtn(pickSel(p, m)) : ''}</div></div></div></div>`;
  }
  // chat con el asistente (funciona en Vercel: /api/asistente)
  const CHAT = [];
  let chatBusy = false;
  function chatBox() {
    const msgs = CHAT.map((m) => `<p style="margin:0 0 10px;white-space:pre-wrap;${m.role === 'user' ? 'text-align:right;font-weight:700' : ''}">${esc(m.text)}</p>`).join('');
    return `<div class="box" id="asist"><h3>Pregúntale a Angel IA<small>Con los datos de hoy</small></h3>${msgs}${chatBusy ? '<p style="color:var(--muted)">Pensando…</p>' : ''}
      <form id="askForm" class="row" style="flex-wrap:nowrap"><div class="field" style="flex:1">${icon('ai')}<input id="ask" maxlength="400" placeholder="Escribe tu pregunta" autocomplete="off" enterkeyhint="send"></div><button class="btn" ${chatBusy ? 'disabled' : ''}>Enviar</button></form></div>`;
  }
  const paintChat = () => { const el = $('#asist'); if (el) el.replaceWith(html2el(chatBox())); };
  async function ask(text) {
    chatBusy = true; CHAT.push({ role: 'user', text }); paintChat();
    let answer;
    try {
      const r = await fetch('api/asistente', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: CHAT.filter((m) => !m.error) }) });
      const j = await r.json();
      answer = r.ok ? { role: 'model', text: j.text } : { role: 'model', text: j.error, error: true };
    } catch {
      answer = { role: 'model', text: 'El asistente solo funciona en la versión publicada en Vercel.', error: true };
    }
    chatBusy = false; CHAT.push(answer); paintChat();
  }
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'askForm') return;
    e.preventDefault();
    const text = $('#ask').value.trim();
    if (text && !chatBusy) ask(text);
  });
  function renderIA() {
    const el = $('#pg-ia');
    if (!S.loaded) { el.innerHTML = '<div class="sk" style="height:420px"></div>'; return; }
    const pend = [];
    for (const m of S.matches) if (m.prediction && m.state !== 'post') for (const p of m.prediction.picks) pend.push({ p, m });
    pend.sort((a, b) => new Date(a.m.date) - new Date(b.m.date));
    const graded = S.feed === 'pend' ? [] : S.history.picks.filter((h) => S.feed === 'all' || S.feed === h.result);
    const sum = S.history.summary;
    const src = S.meta?.ai?.provider === 'gemini' ? `Redacta con Gemini (${esc(S.meta.ai.model)})` : 'Análisis estadístico propio';
    let html = `<div class="sec"><div><h2>Angel IA</h2><p>Lee cada partido, recomienda y después revisa si acertó. ${src}.</p></div></div>
      ${chatBox()}
      <div class="chips">${[['all', 'Todo'], ['pend', `Pendientes · ${pend.length}`], ['hit', `Aciertos · ${sum?.hits || 0}`], ['miss', `Fallos · ${(sum?.total || 0) - (sum?.hits || 0)}`]].map(([v, l]) => `<button class="chip ${S.feed === v ? 'on' : ''}" data-feed="${v}">${l}</button>`).join('')}</div>
      <div class="chat" style="margin-top:14px">`;
    if ((S.feed === 'all' || S.feed === 'pend') && pend.length) html += `<span class="day">Próximos partidos</span>` + pend.slice(0, S.feed === 'pend' ? 300 : 12).map(({ p, m }) => chatPending(p, m)).join('');
    let last = '';
    for (const h of graded.slice(0, S.feedLimit)) {
      const k = dayKey(h.date);
      if (k !== last) { html += `<span class="day">${esc(relDay(h.date))}</span>`; last = k; }
      html += chatGraded(h);
    }
    html += '</div>';
    if (!pend.length && !graded.length) html += empty('Nada por aquí todavía', 'Cuando haya recomendaciones aparecerán en este chat.');
    if (graded.length > S.feedLimit) html += '<button class="btn more" data-more="feedLimit">Ver más</button>';
    el.innerHTML = html;
    animateIn(el);
  }

  // ================================================================ Historial
  function renderHistorial() {
    const el = $('#pg-historial');
    if (!S.loaded) { el.innerHTML = '<div class="sk" style="height:420px"></div>'; return; }
    const sum = S.history.summary;
    if (!sum?.total) { el.innerHTML = `<div class="sec"><div><h2>Historial</h2></div></div>${empty('Aún no hay partidos calificados', 'Cuando terminen los primeros partidos con recomendaciones verás aquí el porcentaje de acierto.')}`; return; }
    const list = S.history.picks.filter((h) => (S.hSport === 'all' || h.sport === S.hSport) && (S.hRes === 'all' || h.result === S.hRes));
    const mk = Object.entries(sum.byMarket || {}).sort((a, b) => b[1].n - a[1].n);
    let sN = 0, sT = null;
    for (const h of S.history.picks) { if (h.result === 'void') continue; if (sT == null) sT = h.result; if (h.result !== sT) break; sN++; }
    const k = (v, suf, l) => `<div class="kpi"><div class="v" ${v != null ? `data-count="${v}" data-suf="${suf}"` : ''}>${v != null ? v + suf : '—'}</div><div class="l">${l}</div></div>`;
    el.innerHTML = `
      <div class="sec"><div><h2>Historial y rendimiento</h2><p>Cada recomendación se califica con el resultado oficial.</p></div></div>
      <div class="kpis flat rv">${k(Math.round(sum.rate * 100), '%', `Acierto global · ${sum.hits}/${sum.total}`)}${k(sum.last7?.rate != null ? Math.round(sum.last7.rate * 100) : null, '%', `Últimos 7 días · ${sum.last7?.n || 0}`)}${k(sum.last30?.rate != null ? Math.round(sum.last30.rate * 100) : null, '%', `Últimos 30 días · ${sum.last30?.n || 0}`)}${k(sN, '', sT === 'hit' ? 'Aciertos seguidos' : 'Fallos seguidos')}</div>
      <div class="box rv" style="margin-top:14px"><h3>Evolución del acierto<small>Toca o pasa el dedo</small></h3><div class="fig" id="chart"><svg></svg><div class="tip"></div></div>
        <div class="legend"><span><i></i>Acierto acumulado</span><span><i style="background:color-mix(in srgb,var(--sky) 45%,transparent)"></i>Recomendaciones por día</span></div></div>
      <div class="two" style="margin-top:14px">
        <div class="box rv"><h3>Calibración<small>¿Se cumple lo prometido?</small></h3><div class="cal">${sum.calibration.filter((c) => c.n).map((c) => `<div class="cal-r"><span>${c.range}</span><div class="cal-t"><i style="width:${(c.actual || 0) * 100}%"></i><u style="left:${(c.expected || 0) * 100}%"></u></div><b class="num">${pct(c.actual)}</b></div>`).join('')}</div>
          <div class="legend"><span><i></i>Acierto real</span><span><u></u>Probabilidad prometida</span></div></div>
        <div class="box rv"><h3>Por mercado</h3>${mk.map(([n, v]) => `<div class="mk-r"><span>${esc(n)}</span><b>${pct(v.rate)} <small>· ${v.hits}/${v.n}</small></b><div class="meter"><i style="width:${(v.rate || 0) * 100}%"></i></div></div>`).join('')}</div>
      </div>
      <div class="sec"><div><h2>Recomendaciones calificadas</h2><p>${list.length} registros</p></div><div class="row">${seg('hRes', [['all', 'Todos'], ['hit', 'Aciertos'], ['miss', 'Fallos']])}</div></div>
      <div class="box" style="padding:0">${list.slice(0, S.hLimit).map((h) => `<div class="hr" data-open="${esc(h.eventId)}">${avatar({ player: h.player, team: h.team, homeLogo: h.home.logo, awayLogo: h.away.logo }, 44)}<div><b>${esc(h.label)}</b><small>${esc(h.home.name)} ${esc(h.score || '')} ${esc(h.away.name)} · ${esc(fmtDate(h.date))}</small><small>Real: ${esc(h.text)}</small></div><div class="rt">${resTag(h)}<small>${pct(h.prob)} · @${oddN(h.fair)}</small></div></div>`).join('') || '<div class="empty" style="border:0">Sin registros para este filtro.</div>'}</div>
      ${list.length > S.hLimit ? '<button class="btn more" data-more="hLimit">Ver más</button>' : ''}`;
    animateIn(el);
    drawChart();
  }
  let chartRO;
  function drawChart() {
    const fig = $('#chart');
    if (!fig) return;
    const svg = $('svg', fig), tip = $('.tip', fig);
    const days = {};
    for (const h of S.history.picks) { if (h.result === 'void') continue; const k = dayKey(h.date); (days[k] ||= { n: 0, hits: 0 }); days[k].n++; if (h.result === 'hit') days[k].hits++; }
    const keys = Object.keys(days).sort();
    let cn = 0, ch = 0;
    const pts = keys.map((k) => { cn += days[k].n; ch += days[k].hits; return { k, n: days[k].n, hits: days[k].hits, cum: ch / cn }; });
    const fmtD = (k) => new Date(k + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
    const draw = () => {
      const W = fig.clientWidth, H = fig.clientHeight, pl = 38, pr = 12, pt = 14, pb = 24;
      if (!W || !pts.length) return;
      const iw = W - pl - pr, ih = H - pt - pb;
      const band = iw / pts.length;
      const x = (i) => pl + band * (i + 0.5);
      const y = (v) => pt + (1 - v) * ih;
      const maxN = Math.max(...pts.map((p) => p.n));
      const bw = Math.max(4, Math.min(26, band * 0.55));
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.cum).toFixed(1)}`).join('');
      const area = `${line}L${x(pts.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
      const grid = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v * 100}%</text>`).join('');
      const step = Math.ceil(pts.length / Math.max(2, Math.floor(iw / 70)));
      const xl = pts.map((p, i) => (i % step === 0 || i === pts.length - 1 ? `<text x="${x(i)}" y="${H - 5}" text-anchor="middle" font-size="11" fill="var(--muted)">${fmtD(p.k)}</text>` : '')).join('');
      svg.innerHTML = `<defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/></linearGradient></defs>${grid}
        ${pts.map((p, i) => `<rect x="${x(i) - bw / 2}" y="${y(0) - (p.n / maxN) * ih * 0.35}" width="${bw}" height="${(p.n / maxN) * ih * 0.35}" rx="3" fill="var(--sky)" opacity=".35"/>`).join('')}
        <path d="${area}" fill="url(#ga)"/><path d="${line}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.cum)}" r="3.5" fill="var(--card)" stroke="var(--blue)" stroke-width="2"/>`).join('')}${xl}
        <line class="guide" x1="0" x2="0" y1="${pt}" y2="${y(0)}" stroke="var(--ink)" stroke-width="1" opacity="0"/>`;
      const move = (ev) => {
        const r = fig.getBoundingClientRect();
        const i = clamp(Math.floor((ev.clientX - r.left - pl) / band), 0, pts.length - 1);
        const p = pts[i], g = $('.guide', svg);
        g.setAttribute('x1', x(i)); g.setAttribute('x2', x(i)); g.setAttribute('opacity', '.3');
        tip.textContent = `${fmtD(p.k)} · ${p.hits}/${p.n} ese día · acumulado ${pct(p.cum)}`;
        tip.style.left = clamp(x(i), 100, W - 100) + 'px'; tip.style.top = y(p.cum) + 'px'; tip.classList.add('on');
      };
      fig.onpointermove = move; fig.onpointerdown = move;
      fig.onpointerleave = () => { tip.classList.remove('on'); $('.guide', svg)?.setAttribute('opacity', '0'); };
    };
    chartRO?.disconnect();
    chartRO = new ResizeObserver(draw);
    chartRO.observe(fig);
  }

  // ================================================================ Método
  function renderMetodo() {
    const meta = S.meta;
    const items = [
      ['Datos gratis y automáticos', '<p>Cada 2 horas un proceso en GitHub descarga de ESPN los partidos, resultados, alineaciones, box scores y estadísticas por jugador, además de logos y fotos.</p>'],
      ['Modelo NBA', '<ul><li><b>Ganador, hándicap y total:</b> puntos anotados y recibidos recientes con ventaja de local y distribución normal.</li><li><b>Jugadores:</b> puntos, rebotes, asistencias, triples y PRA de los últimos 8 juegos. Se excluyen las bajas reportadas.</li></ul>'],
      ['Líneas ajustables', '<p>En cada partido puedes subir o bajar la línea (por ejemplo de 18,5 a 20,5 puntos) y la probabilidad se recalcula al instante con el mismo modelo: 60–65% distribución estadística y 35–40% frecuencia real reciente.</p>'],
      ['Cuota justa y combinadas', '<p>La cuota justa es 1 ÷ probabilidad. Si la casa paga más, la apuesta tiene valor según el modelo. En la combinada se multiplican las probabilidades y, si escribes la cuota de la casa, ves el valor esperado.</p><p>Las selecciones de un mismo partido están relacionadas entre sí: en ese caso la probabilidad conjunta es aproximada.</p>'],
      ['Angel IA y calificación', `<p>Angel IA resume cada partido con los números del modelo${meta?.ai?.provider === 'gemini' ? ' y los redacta con Gemini' : ''}. Al terminar el partido califica cada recomendación (acierto, fallo o anulada si el jugador no jugó) y alimenta el historial y la calibración.</p>`],
    ];
    const el = $('#pg-metodo');
    el.innerHTML = `<div class="prose"><div class="sec"><div><h2>Cómo funciona</h2><p>Todo gratis: datos públicos, cálculo propio y actualización automática.</p></div></div>
      ${items.map(([t, b], i) => `<details class="acc rv" ${i === 0 ? 'open' : ''}><summary><span class="n">${i + 1}</span>${t}${icon('chev')}</summary><div class="in">${b}</div></details>`).join('')}
      <p class="legal">Ningún modelo acierta siempre. Úsalo como apoyo, no como garantía. +18.${meta ? `<br>Última actualización: ${esc(new Date(meta.updatedAt).toLocaleString('es-CO'))} · ${meta.matches} partidos · ${meta.predictions} pronósticos.` : ''}</p></div>`;
    animateIn(el);
  }

  // ================================================================ hoja del partido
  const sheet = $('#sheet'), scrim = $('#scrim');
  function openSheet(id, opts = {}) {
    const m = byId().get(id);
    if (!m) return;
    S.openId = id; S.cs = null;
    const tabIdx = opts.player ? 2 : 0;
    const tp = opts.player && m.prediction?.players?.find((p) => p.id === opts.player);
    S.pteam = tp && tp.teamId === m.away.id ? 'away' : 'home';
    renderSheet(m, tabIdx);
    sheet.classList.add('on'); scrim.classList.add('on');
    if (location.hash !== '#p-' + id) history.pushState({ p: id }, '', '#p-' + id);
    if (opts.player) setTimeout(() => {
      const pc = $(`#pc-${CSS.escape(opts.player)}`, sheet);
      if (pc) { reveal(pc); pc.scrollIntoView({ block: 'center', behavior: 'smooth' }); pc.classList.add('flash'); }
    }, 450);
  }
  function closeSheet(fromPop) {
    if (!S.openId) return;
    S.openId = null;
    sheet.classList.remove('on'); sheet.style.transform = '';
    if (!$('#ticket').classList.contains('on')) scrim.classList.remove('on');
    if (!fromPop && location.hash.startsWith('#p-')) history.back();
  }
  function sheetHead(m) {
    const score = m.state === 'pre'
      ? `<div class="sh-score" style="font-size:24px">${esc(fmtTime(m.date))}<small>${esc(relDay(m.date))}</small></div>`
      : `<div class="sh-score">${m.home.score ?? 0} – ${m.away.score ?? 0}<small>${m.state === 'in' ? `<span class="live" style="color:#fff">${esc(m.clock || 'En vivo')}</span>` : esc(m.status || 'Final')}</small></div>`;
    return `<div class="grab"><i></i></div><div class="sh-bar">${logo(m.leagueLogo)}<span>${esc(m.leagueName)}${m.round ? ' · ' + esc(m.round) : ''}</span><button class="sh-close" data-close aria-label="Cerrar">${icon('close')}</button></div>
      <div class="sh-teams"><div class="sh-team">${logo(m.home.logo, m.home.name)}<b>${esc(m.home.name)}</b><small>${esc(m.home.record || 'Local')}</small></div>${score}<div class="sh-team">${logo(m.away.logo, m.away.name)}<b>${esc(m.away.name)}</b><small>${esc(m.away.record || 'Visitante')}</small></div></div>`;
  }
  function renderSheet(m, tabIdx = 0) {
    const P = m.prediction;
    const pages = P ? [pgResumen(m, P), pgMercados(m, P), pgJugadores(m, P), pgForma(m, P), pgIA(m, P)]
      : [empty('Sin pronóstico para este partido', m.state === 'pre' ? 'ESPN todavía no tiene datos suficientes de los equipos.' : 'El partido empezó antes de generarse un pronóstico.'), '', '', '', ''];
    sheet.innerHTML = `<div class="sh-head" id="shHead">${sheetHead(m)}</div>
      <div class="stabs" id="stabs"><span class="stab-ind"></span>${STABS.map((l, i) => `<button class="stab ${i === tabIdx ? 'on' : ''}" data-stab="${i}">${l}</button>`).join('')}</div>
      <div class="spager" id="spager">${pages.map((h, i) => `<div class="spage" data-sp="${i}">${h}</div>`).join('')}</div>`;
    const sp = $('#spager', sheet);
    requestAnimationFrame(() => { sp.scrollLeft = tabIdx * sp.clientWidth; moveSInd(tabIdx); animateIn(sheet); });
    let t;
    sp.addEventListener('scroll', () => {
      const f = sp.scrollLeft / sp.clientWidth;
      requestAnimationFrame(() => moveSInd(f));
      clearTimeout(t);
      t = setTimeout(() => { const i = Math.round(f); $$('.stab', sheet).forEach((b, j) => b.classList.toggle('on', j === i)); }, 80);
    }, { passive: true });
    bindDrag($('#shHead', sheet));
  }
  function moveSInd(f) {
    const tabs = $$('.stab', sheet), ind = $('.stab-ind', sheet);
    if (!tabs.length || !tabs[0].offsetWidth) return;
    const i = clamp(Math.floor(f), 0, tabs.length - 1), j = clamp(i + 1, 0, tabs.length - 1), t = f - i;
    ind.style.width = (tabs[i].offsetWidth + (tabs[j].offsetWidth - tabs[i].offsetWidth) * t) + 'px';
    ind.style.transform = `translateX(${tabs[i].offsetLeft + (tabs[j].offsetLeft - tabs[i].offsetLeft) * t}px)`;
    const st = $('#stabs', sheet), a = tabs[Math.round(f)];
    if (a && st && st.scrollWidth > st.clientWidth) st.scrollLeft = a.offsetLeft - st.clientWidth / 2 + a.offsetWidth / 2;
  }
  function bindDrag(handle) {
    let y0 = null, dy = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (!isMobile() || e.target.closest('button')) return;
      y0 = e.clientY; dy = 0; sheet.classList.add('drag'); handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 == null) return; y0 = null; sheet.classList.remove('drag'); if (dy > 110) closeSheet(); else sheet.style.transform = ''; };
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  }

  // ---------- Resumen ----------
  const aiBox = (ai) => `<div class="box ai rv"><div class="ai-who"><div class="ai-ic">${icon('ai')}</div><div><b>Angel IA · Análisis previo</b><small>${ai.source === 'gemini' ? 'Redactado con Gemini a partir del modelo' : 'Generado a partir del modelo estadístico'}</small></div></div><p>${esc(ai.text)}</p>${ai.bullets?.length ? `<ul>${ai.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}${ai.risk ? `<div class="risk">${esc(ai.risk)}</div>` : ''}</div>`;
  const reviewBox = (m) => (m.review ? `<div class="box ai rv"><div class="ai-who"><div class="ai-ic">${icon('ai')}</div><div><b>Angel IA · Revisión</b><small>Después del partido</small></div></div><p>${esc(m.review.text)}</p></div>` : '');
  function lineupBox(m, P) {
    if (!P.lineup) return '';
    const line = (label, names, cls = '') => (names.length ? `<small class="${cls}" style="display:block;color:var(--muted)"><b>${label}:</b> ${names.map(esc).join(', ')}</small>` : '');
    return `<div class="box rv"><h3>Alineaciones y bajas<small>${P.lineup.home.confirmed && P.lineup.away.confirmed ? 'Quintetos confirmados' : 'Quintetos por confirmar'}</small></h3>${['home', 'away'].map((s) => {
      const l = P.lineup[s];
      return `<div style="margin-bottom:10px"><b>${esc(m[s].short)}</b>${line('Titulares', l.starters, l.confirmed ? 'st' : '')}${line('No juegan', l.out)}${line('En duda', l.doubt)}${l.out.length + l.doubt.length + l.starters.length ? '' : '<small style="display:block;color:var(--muted)">Sin bajas reportadas.</small>'}</div>`;
    }).join('')}</div>`;
  }
  function pgResumen(m, P) {
    const G = new Map((m.graded || []).map((g) => [g.id, g]));
    const k = P.markets;
    let h = reviewBox(m) + (m.state === 'pre' ? lineupBox(m, P) : '');
    h += m.sport === 'soccer'
      ? `<div class="box rv"><h3>Probabilidades<small>Modelo Poisson</small></h3><div class="pbar" style="height:12px"><i class="h" style="width:${k.result.home * 100}%"></i><i class="d" style="width:${k.result.draw * 100}%"></i><i class="a" style="width:${k.result.away * 100}%"></i></div>
        <div class="kv" style="margin-top:12px"><div><b>${pct(k.result.home)}</b><small>Gana ${esc(m.home.short)}</small></div><div><b>${pct(k.result.draw)}</b><small>Empate</small></div><div><b>${pct(k.result.away)}</b><small>Gana ${esc(m.away.short)}</small></div><div><b>${dec(k.xg.home)}–${dec(k.xg.away)}</b><small>Goles esperados</small></div><div><b>${pct(k.btts.yes)}</b><small>Ambos marcan</small></div></div></div>`
      : `<div class="box rv"><h3>Probabilidades<small>Modelo de puntos</small></h3><div class="pbar" style="height:12px"><i class="h" style="width:${k.win.home * 100}%"></i><i class="a" style="width:${k.win.away * 100}%"></i></div>
        <div class="kv" style="margin-top:12px"><div><b>${pct(k.win.home)}</b><small>Gana ${esc(m.home.short)}</small></div><div><b>${pct(k.win.away)}</b><small>Gana ${esc(m.away.short)}</small></div><div><b>${dec(k.projected.home, 0)}–${dec(k.projected.away, 0)}</b><small>Proyección</small></div><div><b>${dec(k.projected.total)}</b><small>Total proyectado</small></div></div></div>`;
    h += `<div class="box rv"><h3>Recomendaciones<small>${P.picks.length} · toca + para tu combinada</small></h3>${P.picks.map((p) => {
      const g = G.get(p.id);
      return `<div class="mp">${avatar({ player: p.player, team: p.team, homeLogo: m.home.logo, awayLogo: m.away.logo }, 44)}<div><b>${esc(p.short)}</b><small>${esc(p.player ? p.player.name : p.team ? p.team.name : `${m.home.short} vs ${m.away.short}`)} · ${esc(p.market)}</small><div class="why">${esc(p.why)}</div>${g ? `<small style="margin-top:4px">Real: ${esc(g.text)}</small>` : ''}</div>
        <div class="rt"><strong>${pct(p.prob)}</strong><small>@${odd(p.prob)}</small>${g ? resTag(g) : m.state === 'pre' ? addBtn(pickSel(p, m), '') : ''}</div></div>`;
    }).join('') || '<p style="color:var(--muted)">Sin recomendaciones con probabilidad suficiente.</p>'}</div>`;
    if (P.ai) h += aiBox(P.ai);
    return h;
  }

  // ---------- Mercados (líneas ajustables) ----------
  function lineBox(key, title, sub, def, min, max, calc, unit) {
    LB[key] = () => lineBox(key, title, sub, def, min, max, calc, unit);
    if (S.lines[key] == null) S.lines[key] = clamp(def, min, max);
    const L = S.lines[key];
    const r = calc(L);
    const kO = sel(`${key}|o|${L}`, { ...r.selO, prob: r.over });
    const kU = sel(`${key}|u|${L}`, { ...r.selU, prob: 1 - r.over });
    return `<div class="box" id="box-${key}" data-min="${min}" data-max="${max}"><h3>${title}<small>${sub}</small></h3>
      <div class="ln-ctl"><button data-step="${key}" data-d="-1" aria-label="Bajar línea">−</button><div class="val"><b>${dec(L)} ${unit}</b><small>Línea · usa − y +</small></div><button data-step="${key}" data-d="1" aria-label="Subir línea">+</button></div>
      <div class="ou"><div><small>${r.oLabel || 'Más de'} ${dec(L)}</small><b>${pct(r.over)}</b><em>@${odd(r.over)}</em><div class="meter"><i style="width:${r.over * 100}%"></i></div>${addBtn(kO)}</div>
        <div><small>${r.uLabel || 'Menos de'} ${dec(L)}</small><b>${pct(1 - r.over)}</b><em>@${odd(1 - r.over)}</em><div class="meter"><i style="width:${(1 - r.over) * 100}%"></i></div>${addBtn(kU)}</div></div></div>`;
  }
  function choiceBox(title, opts) {
    return `<div class="box rv"><h3>${title}</h3><div class="ou" style="grid-template-columns:repeat(${opts.length}, minmax(0,1fr))">${opts.map(([l, p, key]) => `<div><small>${esc(l)}</small><b>${pct(p)}</b><em>@${odd(p)}</em><div class="meter"><i style="width:${p * 100}%"></i></div>${addBtn(key, opts.length > 2 ? '' : 'Combinada')}</div>`).join('')}</div></div>`;
  }
  function pgMercados(m, P) {
    const k = P.markets, mm = `${m.home.short} vs ${m.away.short}`, base = { matchId: m.id, match: mm, img: m.home.logo, name: mm };
    const H = m.home.short, A = m.away.short;
    const ou = (lab, unit, mu, r) => (L) => ({ over: over(L, mu, r), selO: { ...base, label: `${lab}: más de ${dec(L)} ${unit} · ${mm}`, short: `${lab} +${dec(L)}` }, selU: { ...base, label: `${lab}: menos de ${dec(L)} ${unit} · ${mm}`, short: `${lab} −${dec(L)}` } });
    let h = '';
    if (m.sport === 'soccer') {
      const lh = k.xg.home, la = k.xg.away;
      h += `<div class="box rv" id="box-hm">${heatmap(m, lh, la)}</div>`;
      h += choiceBox('Resultado', [[`Gana ${H}`, k.result.home, sel(`${m.id}|1x2|1`, { ...base, img: m.home.logo, label: `Gana ${H}`, short: `Gana ${H}`, prob: k.result.home })], ['Empate', k.result.draw, sel(`${m.id}|1x2|x`, { ...base, label: `Empate · ${mm}`, short: 'Empate', prob: k.result.draw })], [`Gana ${A}`, k.result.away, sel(`${m.id}|1x2|2`, { ...base, img: m.away.logo, label: `Gana ${A}`, short: `Gana ${A}`, prob: k.result.away })]]);
      h += lineBox(`${m.id}-goals`, 'Goles del partido', `${dec(lh + la)} esperados`, 2.5, 0.5, 7.5, ou('Goles', 'goles', lh + la, 0), 'goles');
      h += lineBox(`${m.id}-hg`, `Goles de ${esc(H)}`, `${dec(lh)} esperados`, 0.5, 0.5, 4.5, ou(`Goles ${H}`, 'goles', lh, 0), 'goles');
      h += lineBox(`${m.id}-ag`, `Goles de ${esc(A)}`, `${dec(la)} esperados`, 0.5, 0.5, 4.5, ou(`Goles ${A}`, 'goles', la, 0), 'goles');
      if (k.corners) h += lineBox(`${m.id}-cor`, 'Córners', `${dec(k.corners.mu)} esperados`, Math.round(k.corners.mu) - 1.5, 4.5, 15.5, ou('Córners', 'córners', k.corners.mu, k.corners.r || 12), 'córners');
      if (k.cards) h += lineBox(`${m.id}-car`, 'Tarjetas', `${dec(k.cards.mu)} esperadas`, Math.max(1.5, Math.round(k.cards.mu) - 0.5), 0.5, 9.5, ou('Tarjetas', 'tarjetas', k.cards.mu, k.cards.r || 8), 'tarjetas');
      h += choiceBox('Ambos marcan', [['Sí', k.btts.yes, sel(`${m.id}|btts|y`, { ...base, label: `Ambos marcan · ${mm}`, short: 'Ambos marcan: Sí', prob: k.btts.yes })], ['No', k.btts.no, sel(`${m.id}|btts|n`, { ...base, label: `No marcan ambos · ${mm}`, short: 'Ambos marcan: No', prob: k.btts.no })]]);
      h += choiceBox('Doble oportunidad', [['1X', k.doubleChance['1X'], sel(`${m.id}|dc|1X`, { ...base, label: `${H} o empate`, short: `${H} o empate`, prob: k.doubleChance['1X'] })], ['12', k.doubleChance['12'], sel(`${m.id}|dc|12`, { ...base, label: `Sin empate · ${mm}`, short: 'Sin empate', prob: k.doubleChance['12'] })], ['X2', k.doubleChance.X2, sel(`${m.id}|dc|X2`, { ...base, label: `${A} o empate`, short: `${A} o empate`, prob: k.doubleChance.X2 })]]);
    } else {
      const pj = k.projected, sg = pj.sigma || 12, sgT = pj.sigmaT || 18;
      const nrm = (lab, mu, s, img) => (L) => ({ over: 1 - ncdf(L, mu, s), selO: { ...base, img: img || base.img, label: `${lab}: más de ${dec(L)} pts · ${mm}`, short: `${lab} +${dec(L)}` }, selU: { ...base, img: img || base.img, label: `${lab}: menos de ${dec(L)} pts · ${mm}`, short: `${lab} −${dec(L)}` } });
      h += choiceBox('Ganador', [[H, k.win.home, sel(`${m.id}|ml|h`, { ...base, img: m.home.logo, label: `Gana ${H}`, short: `Gana ${H}`, prob: k.win.home })], [A, k.win.away, sel(`${m.id}|ml|a`, { ...base, img: m.away.logo, label: `Gana ${A}`, short: `Gana ${A}`, prob: k.win.away })]]);
      h += lineBox(`${m.id}-tot`, 'Total de puntos', `Proyección ${dec(pj.total)}${k.total ? ` · línea ESPN ${dec(k.total.line)}` : ''}`, k.total?.line || Math.round(pj.total) + 0.5, Math.round(pj.total) - 30.5, Math.round(pj.total) + 30.5, nrm('Total', pj.total, sgT), 'pts');
      h += lineBox(`${m.id}-spr`, `Margen de ${esc(H)}`, `Proyección ${pj.margin >= 0 ? '+' : ''}${dec(pj.margin)}`, Math.round(pj.margin) + 0.5, -25.5, 25.5,
        (L) => ({ over: 1 - ncdf(L, pj.margin, sg), oLabel: `${esc(H)} gana por más de`, uLabel: `${esc(H)} no supera`,
          selO: { ...base, img: m.home.logo, label: `${H} gana por más de ${dec(L)}`, short: `${H} −${dec(L)}` }, selU: { ...base, img: m.away.logo, label: `${A} +${dec(L)} (hándicap)`, short: `${A} +${dec(L)}` } }), 'pts');
      h += lineBox(`${m.id}-hp`, `Puntos de ${esc(H)}`, `Proyección ${dec(pj.home)}`, Math.round(pj.home) + 0.5, Math.round(pj.home) - 25.5, Math.round(pj.home) + 25.5, nrm(`Puntos ${H}`, pj.home, sgT * 0.62, m.home.logo), 'pts');
      h += lineBox(`${m.id}-ap`, `Puntos de ${esc(A)}`, `Proyección ${dec(pj.away)}`, Math.round(pj.away) + 0.5, Math.round(pj.away) - 25.5, Math.round(pj.away) + 25.5, nrm(`Puntos ${A}`, pj.away, sgT * 0.62, m.away.logo), 'pts');
    }
    if (m.odds && (m.odds.details || m.odds.overUnder || m.odds.home)) h += `<div class="box"><h3>Línea de referencia<small>${esc(m.odds.provider || 'ESPN')}</small></h3><div class="kv">${m.odds.details ? `<div><b>${esc(m.odds.details)}</b><small>Hándicap</small></div>` : ''}${m.odds.overUnder ? `<div><b>${dec(m.odds.overUnder)}</b><small>Total</small></div>` : ''}${m.odds.home ? `<div><b>${oddN(m.odds.home)}</b><small>${esc(H)}</small></div>` : ''}${m.odds.draw ? `<div><b>${oddN(m.odds.draw)}</b><small>Empate</small></div>` : ''}${m.odds.away ? `<div><b>${oddN(m.odds.away)}</b><small>${esc(A)}</small></div>` : ''}</div></div>`;
    return h;
  }
  function heatmap(m, lh, la) {
    const N = 6, cells = [];
    let max = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = pois(i, lh) * pois(j, la); cells.push({ i, j, p }); max = Math.max(max, p); }
    const c0 = S.cs || cells.reduce((a, b) => (b.p > a.p ? b : a));
    S.cs = c0;
    const key = sel(`${m.id}|cs|${c0.i}-${c0.j}`, { matchId: m.id, match: `${m.home.short} vs ${m.away.short}`, img: m.home.logo, name: m.home.short, label: `Marcador exacto ${m.home.short} ${c0.i}-${c0.j} ${m.away.short}`, short: `Marcador ${c0.i}-${c0.j}`, prob: c0.p });
    const grid = ['<span></span>', ...Array.from({ length: N }, (_, j) => `<span class="lab">${j}</span>`)];
    for (let i = 0; i < N; i++) {
      grid.push(`<span class="lab">${i}</span>`);
      for (let j = 0; j < N; j++) {
        const c = cells[i * N + j], t = Math.round((c.p / max) * 92);
        grid.push(`<button class="${c0.i === i && c0.j === j ? 'sel' : ''}" data-cs="${i}-${j}" style="background:color-mix(in srgb, var(--blue) ${t}%, var(--card-2));color:${t > 50 ? '#fff' : 'var(--ink-2)'}" aria-label="Marcador ${i}-${j}">${(c.p * 100).toFixed(c.p >= 0.1 ? 0 : 1).replace('.', ',')}</button>`);
      }
    }
    return `<h3>Mapa de marcadores<small>Filas: goles ${esc(m.home.short)} · columnas: ${esc(m.away.short)}</small></h3><div class="hm">${grid.join('')}</div>
      <div class="readout"><div><span>${esc(m.home.short)} ${c0.i} – ${c0.j} ${esc(m.away.short)}</span><br><b>${pct(c0.p, 1)}</b> <span>@${odd(c0.p)}</span></div>${addBtn(key)}</div>`;
  }

  // ---------- Jugadores ----------
  const ST_S = { shots: 'Remates', sot: 'A puerta', goals: 'Goles' };
  const ST_B = { pts: 'Puntos', reb: 'Rebotes', ast: 'Asistencias', '3pm': 'Triples', pra: 'PRA' };
  const SNAME = { shots: 'remates', sot: 'remates a puerta', goals: 'goles' };
  function playerCalc(m, p, stat, line) {
    if (m.sport === 'soccer') {
      const d = p.dist?.[stat];
      if (!d) return null;
      const k = Math.max(1, Math.round(line));
      const pm = atLeast(k, d.mu, d.r);
      const vals = (p.recent?.[stat] || []).filter((v) => v != null);
      const hits = vals.filter((v) => v >= k).length;
      const w = stat === 'goals' ? 0.8 : 0.65;
      return { p: w * pm + (1 - w) * ((hits + 2 * pm) / (vals.length + 2)), hits, n: vals.length, line: k, label: `${k}+ ${k === 1 && stat === 'goals' ? 'gol' : SNAME[stat]}`, cmp: 'ge', mu: d.mu };
    }
    const mu = p.proj?.[stat], sd = p.sd?.[stat];
    if (mu == null || !sd) return null;
    const pm = 1 - ncdf(line, mu, sd);
    const vals = (p.recent?.[stat] || []).filter((v) => v != null);
    const hits = vals.filter((v) => v > line).length;
    return { p: 0.6 * pm + 0.4 * ((hits + 2 * pm) / (vals.length + 2)), hits, n: vals.length, line, label: `más de ${dec(line)} ${ST_B[stat].toLowerCase()}`, cmp: 'gt', mu };
  }
  function playerCard(m, p) {
    const stats = m.sport === 'soccer' ? ST_S : ST_B;
    const avail = Object.keys(stats).filter((s) => (m.sport === 'soccer' ? p.dist?.[s] : p.sd?.[s]));
    const head = `<div class="pc-h">${avatar({ player: { photo: p.photo, name: p.name, teamLogo: p.teamLogo } }, 54)}<div class="t"><b class="${p.starter ? 'st' : ''}">${esc(p.name)}</b><small>${esc(p.teamName || '')}${p.pos ? ' · ' + esc(p.pos) : ''}${p.starter ? ' · <span class="st">Titular</span>' : ''}${p.min ? ` · ${dec(p.min, 0)} min` : ''}</small></div>`;
    if (!avail.length) {
      const pr = m.sport === 'soccer' ? `remates ${dec(p.proj?.shots)} · a puerta ${dec(p.proj?.sot)}` : `PTS ${dec(p.proj?.pts)} · REB ${dec(p.proj?.reb)} · AST ${dec(p.proj?.ast)}`;
      return `<div class="pc rv" id="pc-${esc(p.id)}">${head}</div><p style="margin:10px 0 0;color:var(--muted);font-size:13px">Proyección: ${pr}</p></div>`;
    }
    const sk = `${m.id}:${p.id}`;
    const stat = avail.includes(S.pstat[sk]) ? S.pstat[sk] : (m.sport === 'soccer' ? (avail.includes('sot') && p.dist.sot.mu >= 0.7 ? 'sot' : 'shots') : 'pts');
    const lk = `${sk}:${stat}`;
    if (S.lines[lk] == null) {
      // línea inicial: la más exigente que todavía sea probable (≥ 58%)
      if (m.sport === 'soccer') { let k = 1; for (let c = 2; c <= 8; c++) if (playerCalc(m, p, stat, c).p >= 0.58) k = c; S.lines[lk] = k; }
      else { let L = 0.5; for (let c = Math.floor(p.proj[stat]) + 0.5; c >= 0.5; c -= 1) if (playerCalc(m, p, stat, c).p >= 0.6) { L = c; break; } S.lines[lk] = L; }
    }
    const r = playerCalc(m, p, stat, S.lines[lk]);
    const key = sel(`pl|${m.id}|${p.id}|${stat}|${r.line}`, { matchId: m.id, match: `${m.home.short} vs ${m.away.short}`, img: p.photo, name: p.name, isPlayer: true, label: `${p.name}: ${r.label}`, short: `${p.short || p.name}: ${r.label}`, prob: r.p });
    const cap = r.label.charAt(0).toUpperCase() + r.label.slice(1);
    return `<div class="pc rv" id="pc-${esc(p.id)}" data-pc="${esc(sk)}">${head}<div class="pc-p"><b>${pct(r.p)}</b><small>cuota justa ${odd(r.p)}</small></div></div>
      <div class="chips">${avail.map((s) => `<button class="chip ${s === stat ? 'on' : ''}" data-pstat="${esc(sk)}" data-s="${s}">${stats[s]}</button>`).join('')}</div>
      <div class="ln-ctl"><button data-pline="${esc(lk)}" data-d="-1" aria-label="Bajar línea">−</button><div class="val"><b>${esc(cap)}</b><small>Proyección ${dec(r.mu)} · lo logró ${r.hits} de ${r.n}</small></div><button data-pline="${esc(lk)}" data-d="1" aria-label="Subir línea">+</button></div>
      ${bars(p.recent?.[stat], r.line, r.cmp)}<div class="pc-f">${addBtn(key)}</div></div>`;
  }
  function pgJugadores(m, P) {
    const ps = P.players || [];
    if (!ps.length) return empty('Sin datos de jugadores', 'ESPN no publicó estadísticas individuales suficientes para este partido.');
    const teams = [['home', m.home], ['away', m.away]].filter(([, t]) => ps.some((p) => p.teamId === t.id));
    if (!teams.some(([k]) => k === S.pteam)) S.pteam = teams[0]?.[0] || 'home';
    const tabs = teams.length > 1 ? seg('pteam', teams.map(([k, t]) => [k, `${logo(t.logo)}<span>${esc(t.short || t.name)}</span>`])) : '';
    const sects = teams.map(([k, t]) => `<div class="pteam" data-team="${k}"${k === S.pteam ? '' : ' hidden'}>${ps.filter((p) => p.teamId === t.id).map((p) => playerCard(m, p)).join('')}</div>`).join('');
    return `<p style="margin:0;color:var(--muted);font-size:13px">Elige la estadística y mueve la línea con − y +: la probabilidad se recalcula al instante.${m.sport === 'soccer' && !P.lineupsConfirmed ? ' Alineaciones aún sin confirmar.' : ''}</p>${tabs}${sects}`;
  }
  function rerenderPlayer(sk) {
    const m = byId().get(S.openId);
    const p = m?.prediction?.players?.find((x) => x.id === sk.split(':')[1]);
    const el = $(`[data-pc="${CSS.escape(sk)}"]`, sheet);
    if (!p || !el) return;
    const n = html2el(playerCard(m, p));
    n.classList.add('in');
    el.replaceWith(n);
  }

  // ---------- Forma ----------
  function pgForma(m, P) {
    const frChip = (x) => `<span class="fr ${esc(x.result || 'D')}" title="${esc((x.home ? 'vs ' : '@ ') + (x.opp || '') + ' ' + (x.score || ''))}">${x.result === 'W' ? 'G' : x.result === 'L' ? 'P' : 'E'}</span>`;
    const row = (t, f) => (f?.length ? `<div class="form-row"><span class="tn">${logo(t.logo)}<span>${esc(t.short)}</span></span><div class="form">${f.slice(0, 5).map(frChip).join('')}</div></div>` : '');
    const games = (t, f) => (f?.length ? `<div class="box rv"><h3>${logo(t.logo)}${esc(t.short)}<small>Últimos ${Math.min(5, f.length)}</small></h3>${f.slice(0, 5).map((x) => `<div class="mk-r" style="grid-template-columns:auto minmax(0,1fr) auto">${frChip(x)}<span>${x.home ? 'vs' : '@'} ${esc(x.opp || '')}<br><small style="color:var(--muted)">${x.date ? esc(fmtDate(x.date)) : ''}${x.competition ? ' · ' + esc(x.competition) : ''}</small></span><b>${esc(x.score || '')}</b></div>`).join('')}</div>` : '');
    const a = P.teamStats.home, b = P.teamStats.away;
    const rows = m.sport === 'soccer'
      ? [['Goles a favor', a.gf, b.gf], ['Goles en contra', a.ga, b.ga], ['Remates', a.shots, b.shots], ['Remates a puerta', a.sot, b.sot], ['Córners', a.cf, b.cf], ['Tarjetas', a.cards, b.cards]]
      : [['Puntos a favor', a.pf, b.pf], ['Puntos en contra', a.pa, b.pa]];
    const cmp = rows.filter((r) => r[1] != null && r[2] != null).map(([l, x, y]) => { const t = (x || 0) + (y || 0) || 1; return `<div><div class="cmp-r"><b>${dec(x)}</b><span>${l}</span><b>${dec(y)}</b></div><div class="cmp-b"><i style="width:${((x || 0) / t) * 100}%"></i><i style="width:${((y || 0) / t) * 100}%"></i></div></div>`; }).join('');
    return `<div class="box rv"><h3>Forma reciente<small>Más reciente a la izquierda</small></h3>${row(m.home, P.form?.home)}${row(m.away, P.form?.away)}</div>
      ${cmp ? `<div class="box rv"><h3>Comparativa<small>Promedio reciente</small></h3><div class="form-row" style="padding-top:0"><span class="tn">${logo(m.home.logo)}<span>${esc(m.home.short)}</span></span><span class="tn"><span>${esc(m.away.short)}</span>${logo(m.away.logo)}</span></div><div class="cmp">${cmp}</div></div>` : ''}
      ${games(m.home, P.form?.home)}${games(m.away, P.form?.away)}`;
  }

  // ---------- Angel IA ----------
  function pgIA(m, P) {
    const G = m.graded || [];
    let h = reviewBox(m);
    if (P.ai) h += aiBox(P.ai);
    h += `<div class="chat">${G.length ? G.map(chatGraded).join('') : P.picks.slice(0, 6).map((p) => chatPending(p, m)).join('')}</div>`;
    return h;
  }

  // ================================================================ combinada
  const fab = $('#ticketBtn'), tk = $('#ticket');
  function saveTicket() { try { localStorage.setItem('as_ticket', JSON.stringify(TICKET)); } catch { /* sin almacenamiento */ } }
  function renderFab() {
    fab.innerHTML = `${icon('ticket')}<span>Combinada</span><span class="n">${TICKET.length}</span>`;
    fab.classList.toggle('on', TICKET.length > 0);
  }
  function syncAddButtons() { $$('[data-add]').forEach((b) => { const on = inTicket(b.dataset.add); b.classList.toggle('on', on); b.innerHTML = addInner(on, b.dataset.lbl); }); }
  function toggleTicket(key) {
    const i = TICKET.findIndex((t) => t.key === key);
    if (i >= 0) { TICKET.splice(i, 1); toast('Quitada de tu combinada'); }
    else {
      const s = REG.get(key);
      if (!s) return;
      TICKET.push({ key: s.key, label: s.label, short: s.short, prob: s.prob, matchId: s.matchId, match: s.match, img: s.img, name: s.name, isPlayer: !!s.isPlayer });
      toast(`Agregada · ${TICKET.length} en tu combinada`);
      fab.classList.remove('bump'); void fab.offsetWidth; fab.classList.add('bump');
    }
    saveTicket(); renderFab(); syncAddButtons();
    if (tk.classList.contains('on')) renderTicket();
  }
  function renderTicket() {
    const p = TICKET.reduce((s, t) => s * t.prob, 1);
    const sameMatch = new Set(TICKET.map((t) => t.matchId)).size < TICKET.length;
    const book = Number(String(S.book || '').replace(',', '.'));
    const ev = book > 1 && TICKET.length ? p * book - 1 : null;
    tk.innerHTML = `<div class="grab"><i></i></div><div class="tk"><div class="tk-h"><h2>Mi combinada</h2><button class="sh-close" data-close-ticket aria-label="Cerrar" style="margin-left:auto">${icon('close')}</button></div>
      ${TICKET.length ? TICKET.map((t) => `<div class="tk-i">${t.isPlayer ? `<div class="av" style="--a:40px">${photo(t.img, t.name)}</div>` : `<div class="av team" style="--a:40px">${logo(t.img, '', 'ph')}</div>`}<div><b>${esc(t.short)}</b><small>${esc(t.match)}</small></div><strong>${pct(t.prob)}</strong><button class="x" data-rm="${esc(t.key)}" aria-label="Quitar">${icon('close')}</button></div>`).join('') : empty('Tu combinada está vacía', 'Toca + en cualquier recomendación, mercado o jugador.')}
      ${TICKET.length ? `<div class="tk-sum"><div><small>Probabilidad conjunta</small><b>${pct(p, 1)}</b></div><div><small>Cuota justa</small><b>${odd(p)}</b></div></div>
        <div class="tk-ev"><label for="book">Cuota que te ofrece la casa</label><input id="book" inputmode="decimal" placeholder="Ej. 3,50" value="${esc(S.book || '')}"></div>
        <div id="tkOut">${evText(ev)}</div>
        ${sameMatch ? '<div class="warn">Hay varias selecciones del mismo partido: están relacionadas entre sí y la probabilidad conjunta es aproximada.</div>' : ''}
        <div class="row" style="margin-top:12px;justify-content:space-between"><button class="btn" data-clear-ticket>Vaciar</button><button class="btn" data-copy-ticket>Copiar combinada</button></div>` : ''}</div>`;
  }
  const evText = (ev) => (ev == null ? '' : `<div class="tk-out ${ev >= 0 ? 'pos' : 'neg'}">${ev >= 0 ? 'Tiene valor' : 'No tiene valor'} según el modelo: ${ev >= 0 ? '+' : ''}${(ev * 100).toFixed(1).replace('.', ',')}% de retorno esperado por cada peso.</div>`);
  function openTicket() { renderTicket(); tk.classList.add('on'); scrim.classList.add('on'); }
  function closeTicket() { tk.classList.remove('on'); if (!S.openId) scrim.classList.remove('on'); }
  let toastT;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1600); }

  // ================================================================ buscador
  const sbox = $('#search');
  function openSearch() {
    sbox.innerHTML = `<div class="row"><div class="field">${icon('search')}<input id="sq" type="search" placeholder="Busca equipo o jugador" autocomplete="off" enterkeyhint="search"></div><button class="ibtn" data-close-search aria-label="Cerrar">${icon('close')}</button></div><div class="sr" id="sr"></div>`;
    sbox.classList.add('on');
    renderSearch('');
    setTimeout(() => $('#sq')?.focus(), 60);
  }
  function closeSearch() { sbox.classList.remove('on'); }
  function renderSearch(q) {
    q = q.trim().toLowerCase();
    const has = (s) => !q || String(s || '').toLowerCase().includes(q);
    const leagues = S.leagues.filter((l) => has(l.name) || has(l.slug) || has(l.abbr)).slice(0, q ? 8 : 60);
    const teams = new Map();
    if (q) for (const m of S.matches) for (const t of [m.home, m.away]) if (has(t.name) || has(t.abbr)) { const e = teams.get(t.id) || { t, n: 0, league: m.leagueName }; e.n++; teams.set(t.id, e); }
    const players = [];
    if (q) for (const m of S.matches) for (const p of m.prediction?.players || []) if (has(p.name)) players.push({ p, m });
    const out = [];
    if (leagues.length) out.push(`<h4>Competiciones</h4>${leagues.map((l) => `<button class="sr-i" data-sr-league="${esc(l.slug)}">${logo(l.logo, l.name)}<div><b>${esc(l.name)}</b><small>${SPORT[l.sport] || ''} · ${S.matches.filter((m) => m.league === l.slug).length} partidos</small></div></button>`).join('')}`);
    if (teams.size) out.push(`<h4>Equipos</h4>${[...teams.values()].slice(0, 8).map(({ t, n, league }) => `<button class="sr-i" data-sr-team="${esc(t.name)}">${logo(t.logo, t.name)}<div><b>${esc(t.name)}</b><small>${esc(league)} · ${n} ${n === 1 ? 'partido' : 'partidos'}</small></div></button>`).join('')}`);
    if (players.length) out.push(`<h4>Jugadores</h4>${players.slice(0, 8).map(({ p, m }) => `<button class="sr-i" data-open="${esc(m.id)}" data-player="${esc(p.id)}">${avatar({ player: { photo: p.photo, name: p.name, teamLogo: p.teamLogo } }, 34)}<div><b>${esc(p.name)}</b><small>${esc(m.home.short)} vs ${esc(m.away.short)} · ${esc(when(m))}</small></div></button>`).join('')}`);
    if (q && !out.length) out.push(empty('Sin resultados', 'Solo aparecen equipos y jugadores con partidos cercanos.'));
    if (!S.leagues.length) out.push(empty('Todavía no hay datos', ''));
    $('#sr').innerHTML = out.join('');
  }

  // ================================================================ eventos
  document.addEventListener('click', (e) => {
    const t = e.target;
    const add = t.closest('[data-add]');
    if (add) { e.stopPropagation(); toggleTicket(add.dataset.add); return; }
    const tab = t.closest('[data-tab]');
    if (tab) { closeSheet(); goTab(tab.dataset.tab); return; }
    if (t.closest('[data-close]')) { closeSheet(); return; }
    if (t.id === 'scrim') { if (tk.classList.contains('on')) closeTicket(); else closeSheet(); return; }
    if (t.closest('[data-close-ticket]')) { closeTicket(); return; }
    if (t.closest('#ticketBtn')) { openTicket(); return; }
    const rm = t.closest('[data-rm]');
    if (rm) { toggleTicket(rm.dataset.rm); return; }
    if (t.closest('[data-clear-ticket]')) { TICKET = []; saveTicket(); renderFab(); syncAddButtons(); renderTicket(); return; }
    if (t.closest('[data-copy-ticket]')) {
      const p = TICKET.reduce((s, x) => s * x.prob, 1);
      const txt = `Combinada Angel Score\n${TICKET.map((x) => `• ${x.label} (${pct(x.prob)})`).join('\n')}\nProbabilidad: ${pct(p, 1)} · cuota justa ${odd(p)}`;
      (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Combinada copiada'), () => toast('No se pudo copiar'));
      return;
    }
    if (t.closest('[data-use-combo]')) {
      const c = safeCombo();
      if (!c) return;
      TICKET = [];
      c.legs.forEach(({ p, m }) => toggleTicket(pickSel(p, m)));
      openTicket();
      return;
    }
    if (t.closest('#searchBtn')) { openSearch(); return; }
    if (t.closest('[data-close-search]')) { closeSearch(); return; }
    const srl = t.closest('[data-sr-league]');
    if (srl) { S.league = srl.dataset.srLeague; S.q = ''; closeSearch(); closeSheet(); renderPartidos(); goTab('partidos'); return; }
    const srt = t.closest('[data-sr-team]');
    if (srt) { S.q = srt.dataset.srTeam; S.league = null; closeSearch(); closeSheet(); renderPartidos(); goTab('partidos'); return; }
    const sg = t.closest('.seg button');
    if (sg) {
      const k = sg.parentElement.dataset.k; S[k] = sg.dataset.v;
      if (k === 'pteam') {
        $$('button', sg.parentElement).forEach((b) => b.classList.toggle('on', b === sg));
        $$('.pteam', sheet).forEach((d) => { d.hidden = d.dataset.team !== S.pteam; });
        placeSegs(sheet); animateIn(sheet);
        return;
      }
      if (k === 'pickSport' || k === 'pickKind') renderDestacados();
      else if (k === 'sport') renderPartidos();
      else { S.hLimit = 30; renderHistorial(); }
      return;
    }
    const day = t.closest('[data-day]');
    if (day) { S.day = day.dataset.day; renderPartidos(); return; }
    if (t.closest('[data-clear-league]')) { S.league = null; renderPartidos(); return; }
    const lgb = t.closest('[data-lg]');
    if (lgb) { const s = lgb.dataset.lg; if (S.closed.has(s)) S.closed.delete(s); else S.closed.add(s); lgb.parentElement.classList.toggle('closed'); return; }
    const fd = t.closest('[data-feed]');
    if (fd) { S.feed = fd.dataset.feed; S.feedLimit = 40; renderIA(); return; }
    const more = t.closest('[data-more]');
    if (more) { S[more.dataset.more] += 30; (more.dataset.more === 'feedLimit' ? renderIA : renderHistorial)(); return; }
    const st = t.closest('[data-stab]');
    if (st) { const sp = $('#spager', sheet); sp.scrollTo({ left: Number(st.dataset.stab) * sp.clientWidth, behavior: 'smooth' }); return; }
    const step = t.closest('[data-step]');
    if (step) {
      const k = step.dataset.step, box = step.closest('.box');
      S.lines[k] = clamp((S.lines[k] ?? 0) + Number(step.dataset.d), Number(box.dataset.min), Number(box.dataset.max));
      if (LB[k]) box.replaceWith(html2el(LB[k]()));
      return;
    }
    const cs = t.closest('[data-cs]');
    if (cs) { const [i, j] = cs.dataset.cs.split('-').map(Number); const m = byId().get(S.openId); const { home: lh, away: la } = m.prediction.markets.xg; S.cs = { i, j, p: pois(i, lh) * pois(j, la) }; $('#box-hm', sheet).innerHTML = heatmap(m, lh, la); return; }
    const ps = t.closest('[data-pstat]');
    if (ps) { S.pstat[ps.dataset.pstat] = ps.dataset.s; rerenderPlayer(ps.dataset.pstat); return; }
    const pl = t.closest('[data-pline]');
    if (pl) {
      const lk = pl.dataset.pline, sk = lk.split(':').slice(0, 2).join(':');
      const minL = byId().get(S.openId)?.sport === 'soccer' ? 1 : 0.5;
      S.lines[lk] = Math.max(minL, (S.lines[lk] ?? minL) + Number(pl.dataset.d));
      rerenderPlayer(sk);
      return;
    }
    const op = t.closest('[data-open]');
    if (op) { closeSearch(); openSheet(op.dataset.open, { player: op.dataset.player }); }
  });
  let qT;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'q') { clearTimeout(qT); qT = setTimeout(() => { S.q = e.target.value; renderPartidos(true); }, 220); }
    if (e.target.id === 'sq') renderSearch(e.target.value);
    if (e.target.id === 'book') {
      S.book = e.target.value;
      const p = TICKET.reduce((s, x) => s * x.prob, 1), b = Number(S.book.replace(',', '.'));
      $('#tkOut').innerHTML = evText(b > 1 && TICKET.length ? p * b - 1 : null);
    }
  });
  document.addEventListener('keydown', (e) => {
    const typing = /input|textarea/i.test(document.activeElement?.tagName || '');
    if (e.key === 'Escape') { if (sbox.classList.contains('on')) closeSearch(); else if (tk.classList.contains('on')) closeTicket(); else closeSheet(); }
    if (e.key === '/' && !typing) { e.preventDefault(); openSearch(); }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !typing && !S.openId && !sbox.classList.contains('on')) {
      const i = TABS.findIndex((t) => t.id === S.tab) + (e.key === 'ArrowRight' ? 1 : -1);
      if (TABS[i]) goTab(TABS[i].id);
    }
  });
  function onHash() {
    const h = location.hash.slice(1);
    if (h.startsWith('p-')) { if (S.openId !== h.slice(2)) openSheet(h.slice(2)); return; }
    if (S.openId) closeSheet(true);
    if (TABS.some((t) => t.id === h) && h !== S.tab) goTab(h);
  }
  window.addEventListener('popstate', onHash);
  window.addEventListener('hashchange', onHash);

  // ================================================================ marcador en vivo
  async function live() {
    if (!S.liveOk || !S.matches.length || document.hidden || window.AS_DATA) return;
    const now = Date.now(), keys = new Set();
    for (const m of S.matches) { const t = new Date(m.date).getTime(); if (m.state === 'in' || (m.state === 'pre' && t - now < 10 * 6e4 && now - t < 4 * 36e5)) keys.add(`${m.sport}/${m.league}`); }
    if (!keys.size) return;
    const ymd = (d) => d.toLocaleDateString('en-CA').replace(/-/g, '');
    const days = [ymd(new Date(now - 864e5)), ymd(new Date(now))];
    let changed = false;
    for (const key of keys) {
      try {
        const res = await Promise.all(days.map((d) => fetch(`https://site.api.espn.com/apis/site/v2/sports/${key}/scoreboard?dates=${d}`).then((r) => (r.ok ? r.json() : null))));
        const j = { events: res.flatMap((x) => x?.events || []) }, map = byId();
        for (const ev of j.events || []) {
          const m = map.get(String(ev.id));
          if (!m) continue;
          const st = ev.status?.type || {}, cs = ev.competitions?.[0]?.competitors || [];
          const h = cs.find((c) => c.homeAway === 'home'), a = cs.find((c) => c.homeAway === 'away');
          const hs = h?.score != null ? Number(h.score) : m.home.score, as = a?.score != null ? Number(a.score) : m.away.score;
          const clk = ev.status?.displayClock || m.clock;
          if ((st.state || m.state) !== m.state || hs !== m.home.score || as !== m.away.score || clk !== m.clock) {
            Object.assign(m, { state: st.state || m.state, status: st.shortDetail || m.status, clock: clk });
            m.home.score = hs; m.away.score = as; changed = true;
          }
        }
      } catch { S.liveOk = false; return; }
    }
    if (changed) { renderPartidos(); if (S.openId) { const m = byId().get(S.openId); if (m) $('#shHead').innerHTML = sheetHead(m); } }
  }

  // ================================================================ inicio
  function renderAll() {
    renderNav();
    renderDestacados(); renderPartidos(); renderIA(); renderHistorial(); renderMetodo();
    renderFab();
  }
  const startHash = location.hash.slice(1);
  S.tab = TABS.some((t) => t.id === startHash) ? startHash : 'destacados';
  renderAll();
  requestAnimationFrame(() => goTab(S.tab, false));
  load().then(() => {
    requestAnimationFrame(() => goTab(S.tab, false));
    if (startHash.startsWith('p-')) openSheet(startHash.slice(2));
    live(); liveLineups(); gradeNow();
  });
  // con partidos en vivo o por empezar, todo se revisa cada minuto
  let lastLoad = Date.now();
  setInterval(() => { if (S.matches.some((m) => near(m)) || Date.now() - lastLoad >= 5 * 6e4) { lastLoad = Date.now(); load(true); } }, 60e3);
  setInterval(liveLineups, 60e3);
  setInterval(gradeNow, 60e3);
  setInterval(live, 60e3);
  setInterval(updStamp, 60e3);
})();
