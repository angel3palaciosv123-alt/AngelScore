// Modelo de fútbol: Poisson (goles), binomial negativa (córners, tarjetas, remates) y props de jugador.
import { num, clamp, round, poissonPmf, probAtLeast, probOver, recencyMean, mean, shrink, fairOdds, confidenceLabel } from './stats.mjs';
import { logoOf, headshot } from './espn.mjs';

export const SOCCER_PRIORS = { goals: 1.35, corners: 4.9, cards: 2.2, shots: 11.5, sot: 4.1 };

const subFlag = (v) => (v && typeof v === 'object' ? !!v.didSub : !!v);

/** Convierte un summary de ESPN en un registro compacto del partido. */
export function parseSoccerSummary(sum, league = 'all') {
  const comp = sum?.header?.competitions?.[0];
  if (!comp) return null;
  const st = comp.status?.type || {};
  const game = {
    id: String(sum.header?.id ?? comp.id),
    sport: 'soccer',
    date: comp.date,
    state: st.state || null,
    completed: !!st.completed,
    detail: st.shortDetail || st.detail || '',
    league: sum.header?.league?.slug || league,
    teams: {},
    players: {},
    hasTeamStats: false,
    hasPlayerStats: false,
  };
  for (const c of comp.competitors || []) {
    const id = String(c.team?.id ?? c.id);
    game.teams[id] = { id, home: c.homeAway === 'home', score: num(c.score), name: c.team?.displayName, logo: logoOf(c.team), stats: {} };
  }
  for (const t of sum.boxscore?.teams || []) {
    const id = String(t.team?.id ?? '');
    if (!game.teams[id]) continue;
    for (const s of t.statistics || []) game.teams[id].stats[s.name] = num(s.value ?? s.displayValue);
    if (game.teams[id].stats.wonCorners != null || game.teams[id].stats.totalShots != null) game.hasTeamStats = true;
  }
  for (const r of sum.rosters || []) {
    const tid = String(r.team?.id ?? '');
    for (const e of r.roster || []) {
      const a = e.athlete;
      if (!a?.id) continue;
      const s = {};
      for (const x of e.stats || []) s[x.name] = num(x.value ?? x.displayValue);
      const subIn = subFlag(e.subbedIn) || (s.subIns || 0) > 0;
      const subOut = subFlag(e.subbedOut);
      const played = !!e.starter || subIn || (s.appearances || 0) > 0;
      if (s.totalShots != null || s.shotsOnTarget != null) game.hasPlayerStats = true;
      game.players[String(a.id)] = {
        id: String(a.id),
        teamId: tid,
        name: a.displayName || a.fullName || a.shortName,
        short: a.shortName || a.displayName,
        pos: e.position?.abbreviation || a.position?.abbreviation || '',
        jersey: e.jersey || a.jersey || '',
        starter: !!e.starter,
        subIn, subOut, played,
        photo: headshot('soccer', league, a),
        stats: {
          shots: s.totalShots ?? null,
          sot: s.shotsOnTarget ?? null,
          goals: s.totalGoals ?? null,
          assists: s.goalAssists ?? null,
          yc: s.yellowCards ?? null,
          fouls: s.foulsCommitted ?? null,
          saves: s.saves ?? null,
        },
      };
    }
  }
  return game;
}

/** Alineaciones confirmadas del partido que viene (si ESPN ya las publicó). */
export function parseLineups(sum) {
  const out = {};
  for (const r of sum?.rosters || []) {
    const tid = String(r.team?.id ?? '');
    const starters = (r.roster || []).filter((e) => e.starter && e.athlete?.id).map((e) => String(e.athlete.id));
    if (starters.length >= 10) out[tid] = new Set(starters);
  }
  return out;
}

/** Últimos partidos de cada equipo según el summary del partido que viene. */
export function parseLastFive(sum) {
  const out = {};
  for (const t of sum?.lastFiveGames || []) {
    const tid = String(t.team?.id ?? '');
    const evs = (t.events || []).map((ev) => {
      const home = String(ev.homeTeamId) === tid;
      const hs = num(ev.homeTeamScore), as = num(ev.awayTeamScore);
      return {
        id: String(ev.id),
        date: ev.gameDate,
        home,
        gf: home ? hs : as,
        ga: home ? as : hs,
        result: ev.gameResult || (hs == null ? null : (home ? hs - as : as - hs) > 0 ? 'W' : hs === as ? 'D' : 'L'),
        score: ev.score || (hs != null ? `${hs}-${as}` : ''),
        opp: ev.opponent?.displayName || ev.opponent?.shortDisplayName || '',
        oppLogo: ev.opponentLogo || logoOf(ev.opponent),
        competition: ev.leagueAbbreviation || ev.leagueName || ev.competitionName || '',
      };
    });
    evs.sort((a, b) => new Date(b.date) - new Date(a.date));
    out[tid] = evs;
  }
  return out;
}

function teamLine(game, tid) {
  const t = game?.teams?.[tid];
  if (!t) return null;
  const o = Object.values(game.teams).find((x) => x.id !== tid);
  if (!o) return null;
  const cards = (x) => (x.stats.yellowCards == null ? null : (x.stats.yellowCards || 0) + (x.stats.redCards || 0));
  return {
    gf: t.score, ga: o.score,
    cf: t.stats.wonCorners ?? null, ca: o.stats.wonCorners ?? null,
    cardsF: cards(t), cardsA: cards(o),
    shotsF: t.stats.totalShots ?? null, shotsA: o.stats.totalShots ?? null,
    sotF: t.stats.shotsOnTarget ?? null, sotA: o.stats.shotsOnTarget ?? null,
  };
}

/** Perfil de un equipo a partir de sus últimos partidos (y sus box scores si existen). */
export function buildTeamProfile(tid, recent, gamesById) {
  const lines = recent.map((ev) => {
    const g = gamesById[ev.id];
    const l = g && g.completed ? teamLine(g, tid) : null;
    return l || { gf: ev.gf, ga: ev.ga };
  });
  const col = (k) => lines.map((l) => l[k] ?? null);
  const count = (k) => col(k).filter((v) => v != null).length;
  const p = { n: count('gf') };
  for (const k of ['gf', 'ga', 'cf', 'ca', 'cardsF', 'cardsA', 'shotsF', 'shotsA', 'sotF', 'sotA']) {
    p[k] = recencyMean(col(k));
    p['n_' + k] = count(k);
  }
  p.form = recent.map((ev) => ({ result: ev.result, score: ev.score, opp: ev.opp, oppLogo: ev.oppLogo, home: ev.home, date: ev.date, competition: ev.competition }));
  return p;
}

/** Estadísticas de cada jugador del equipo en sus últimos partidos. */
export function buildPlayerPool(tid, recent, gamesById) {
  const pool = {};
  const games = recent.map((ev) => gamesById[ev.id]).filter((g) => g && g.completed && g.hasPlayerStats);
  games.forEach((g, gi) => {
    for (const pl of Object.values(g.players)) {
      if (pl.teamId !== tid) continue;
      const P = (pool[pl.id] ||= { id: pl.id, name: pl.name, short: pl.short, pos: pl.pos, photo: pl.photo, jersey: pl.jersey, games: games.length, log: Array(games.length).fill(null) });
      if (pl.played) {
        P.log[gi] = { starter: pl.starter, subIn: pl.subIn, subOut: pl.subOut, ...pl.stats };
      }
    }
  });
  for (const P of Object.values(pool)) {
    const played = P.log.filter(Boolean);
    P.apps = played.length;
    P.starts = played.filter((x) => x.starter).length;
    P.recentStart = !!P.log[0]?.starter;
  }
  return { pool, games: games.length };
}

const isKeeper = (pos) => /^(G|GK|POR)$/i.test(pos || '');
const isDefender = (pos) => /^(D|CB|LB|RB|LWB|RWB|SW|CD|DF|CB-L|CB-R)$/i.test(pos || '');

const minuteWeight = (x) => (!x ? 0 : x.starter ? (x.subOut ? 0.85 : 1) : 0.3);

function chooseLine(lines, pOverFn, { lo = 0.6, hi = 0.86 } = {}) {
  const cands = [];
  for (const L of lines) {
    const po = pOverFn(L);
    cands.push({ line: L, side: 'over', p: po });
    cands.push({ line: L, side: 'under', p: 1 - po });
  }
  const inBand = cands.filter((c) => c.p >= lo && c.p <= hi).sort((a, b) => b.p - a.p);
  if (inBand.length) return inBand[0];
  const below = cands.filter((c) => c.p < hi && c.p >= 0.55).sort((a, b) => b.p - a.p);
  return below[0] || null;
}

const pct = (p) => Math.round(p * 100) + '%';
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toString().replace('.', ','));

/** Predicción completa de un partido de fútbol. */
export function predictSoccer(match, { home, away, base, pools, lineups, injuries }) {
  const B = { ...SOCCER_PRIORS, ...(base || {}) };
  const hfa = match.neutral ? 1 : 1.1, afa = match.neutral ? 1 : 0.93;

  const att = (p) => shrink(p.gf, p.n_gf, B.goals, 3) / B.goals;
  const def = (p) => shrink(p.ga, p.n_ga, B.goals, 3) / B.goals;
  const lh = clamp(B.goals * att(home) * def(away) * hfa, 0.15, 4.5);
  const la = clamp(B.goals * att(away) * def(home) * afa, 0.15, 4.5);

  // Matriz de marcadores
  const N = 9;
  let pH = 0, pD = 0, pA = 0, btts = 0;
  const scores = [];
  const totalDist = Array(2 * N).fill(0);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const p = poissonPmf(i, lh) * poissonPmf(j, la);
    if (i > j) pH += p; else if (i === j) pD += p; else pA += p;
    if (i > 0 && j > 0) btts += p;
    totalDist[i + j] += p;
    scores.push({ s: `${i}-${j}`, p });
  }
  const S = pH + pD + pA;
  pH /= S; pD /= S; pA /= S; btts /= S;
  scores.sort((a, b) => b.p - a.p);
  const pOverGoals = (L) => totalDist.reduce((s, p, k) => (k > L ? s + p : s), 0) / S;

  const markets = {
    result: { home: round(pH, 4), draw: round(pD, 4), away: round(pA, 4) },
    doubleChance: { '1X': round(pH + pD, 4), X2: round(pD + pA, 4), '12': round(pH + pA, 4) },
    xg: { home: round(lh, 2), away: round(la, 2) },
    topScores: scores.slice(0, 5).map((x) => ({ score: x.s, p: round(x.p / S, 4) })),
    goals: [0.5, 1.5, 2.5, 3.5, 4.5].map((L) => ({ line: L, over: round(pOverGoals(L), 4) })),
    btts: { yes: round(btts, 4), no: round(1 - btts, 4) },
  };

  // Córners
  let cornersMu = null;
  if (home.n_cf >= 2 && away.n_cf >= 2) {
    const ch = shrink(((home.cf ?? B.corners) + (away.ca ?? B.corners)) / 2, Math.min(home.n_cf, away.n_ca || 0), B.corners, 2);
    const caa = shrink(((away.cf ?? B.corners) + (home.ca ?? B.corners)) / 2, Math.min(away.n_cf, home.n_ca || 0), B.corners, 2);
    cornersMu = ch * (match.neutral ? 1 : 1.05) + caa * (match.neutral ? 1 : 0.95);
    markets.corners = { r: 12, mu: round(cornersMu, 2), home: round(ch, 2), away: round(caa, 2), lines: [7.5, 8.5, 9.5, 10.5, 11.5, 12.5].map((L) => ({ line: L, over: round(probOver(L, cornersMu, 12), 4) })) };
  }
  // Tarjetas
  let cardsMu = null;
  if (home.n_cardsF >= 2 && away.n_cardsF >= 2) {
    const kh = shrink(((home.cardsF ?? B.cards) + (away.cardsA ?? B.cards)) / 2, Math.min(home.n_cardsF, away.n_cardsA || 0), B.cards, 2);
    const ka = shrink(((away.cardsF ?? B.cards) + (home.cardsA ?? B.cards)) / 2, Math.min(away.n_cardsF, home.n_cardsA || 0), B.cards, 2);
    cardsMu = kh + ka;
    markets.cards = { r: 8, mu: round(cardsMu, 2), home: round(kh, 2), away: round(ka, 2), lines: [2.5, 3.5, 4.5, 5.5, 6.5].map((L) => ({ line: L, over: round(probOver(L, cardsMu, 8), 4) })) };
  }

  // ---------- Picks de equipo ----------
  const picks = [];
  const H = match.home, A = match.away;
  const team = (t) => ({ id: t.id, name: t.name, logo: t.logo });
  const push = (o) => { o.fair = fairOdds(o.prob); o.conf = confidenceLabel(o.prob); o.prob = round(o.prob, 4); picks.push(o); };

  const fav = pH >= pA ? { side: 'home', t: H, p: pH } : { side: 'away', t: A, p: pA };
  if (fav.p >= 0.55) {
    push({ kind: 'team', market: 'Resultado', short: `Gana ${fav.t.short}`, label: `${fav.t.name} gana`, prob: fav.p, team: team(fav.t),
      why: `Goles esperados ${f1(lh)} – ${f1(la)}. ${fav.t.short} gana en el ${pct(fav.p)} de las simulaciones.`,
      grade: { type: 'result', pick: fav.side } });
  } else {
    const dc = pH + pD >= pD + pA ? { k: '1X', p: pH + pD, t: H } : { k: 'X2', p: pD + pA, t: A };
    if (dc.p >= 0.7) push({ kind: 'team', market: 'Doble oportunidad', short: `${dc.t.short} o empate`, label: `${dc.t.name} o empate`, prob: dc.p, team: team(dc.t),
      why: `Partido parejo: ${pct(pH)} local, ${pct(pD)} empate, ${pct(pA)} visitante.`, grade: { type: 'doubleChance', pick: dc.k } });
  }
  const g = chooseLine([1.5, 2.5, 3.5], pOverGoals);
  if (g) push({ kind: 'team', market: 'Goles', short: `${g.side === 'over' ? 'Más' : 'Menos'} de ${f1(g.line)} goles`, label: `${g.side === 'over' ? 'Más' : 'Menos'} de ${f1(g.line)} goles en el partido`, prob: g.p,
    why: `Se proyectan ${f1(lh + la)} goles. ${H.short} marca ${f1(home.gf)} y recibe ${f1(home.ga)}; ${A.short} marca ${f1(away.gf)} y recibe ${f1(away.ga)} (últimos ${home.n}).`,
    grade: { type: 'totalGoals', side: g.side, line: g.line } });
  if (btts >= 0.6 || btts <= 0.38) {
    const yes = btts >= 0.6;
    push({ kind: 'team', market: 'Ambos marcan', short: yes ? 'Ambos marcan: Sí' : 'Ambos marcan: No', label: yes ? 'Ambos equipos marcan' : 'Al menos un equipo no marca', prob: yes ? btts : 1 - btts,
      why: yes ? `Los dos generan peligro: ${f1(lh)} y ${f1(la)} goles esperados.` : `Uno de los dos llega con poco gol (${f1(Math.min(lh, la))} esperado).`,
      grade: { type: 'btts', pick: yes ? 'yes' : 'no' } });
  }
  if (cornersMu) {
    const c = chooseLine([7.5, 8.5, 9.5, 10.5, 11.5], (L) => probOver(L, cornersMu, 12));
    if (c) push({ kind: 'team', market: 'Córners', short: `${c.side === 'over' ? 'Más' : 'Menos'} de ${f1(c.line)} córners`, label: `${c.side === 'over' ? 'Más' : 'Menos'} de ${f1(c.line)} tiros de esquina`, prob: c.p,
      why: `Promedio esperado: ${f1(cornersMu)} córners (${H.short} saca ${f1(home.cf)}, ${A.short} ${f1(away.cf)} por partido).`,
      grade: { type: 'totalCorners', side: c.side, line: c.line } });
  }
  if (cardsMu) {
    const c = chooseLine([2.5, 3.5, 4.5, 5.5], (L) => probOver(L, cardsMu, 8));
    if (c) push({ kind: 'team', market: 'Tarjetas', short: `${c.side === 'over' ? 'Más' : 'Menos'} de ${f1(c.line)} tarjetas`, label: `${c.side === 'over' ? 'Más' : 'Menos'} de ${f1(c.line)} tarjetas en el partido`, prob: c.p,
      why: `Se esperan ${f1(cardsMu)} tarjetas según el historial reciente de ambos.`,
      grade: { type: 'totalCards', side: c.side, line: c.line } });
  }

  // ---------- Props de jugador ----------
  const players = [];
  for (const [t, prof, opp, oppProf] of [[H, home, A, away], [A, away, H, home]]) {
    const P = pools[t.id];
    if (!P || P.games < 3) continue;
    const xi = lineups?.[t.id];
    const out = new Set((injuries?.[t.id] || []).filter((i) => /out|baja|injur|susp/i.test(i.status)).map((i) => i.id));
    const shotsF = shrink(oppProf.shotsA, oppProf.n_shotsA, B.shots, 3) / B.shots;
    const sotF = shrink(oppProf.sotA, oppProf.n_sotA, B.sot, 3) / B.sot;
    const goalF = shrink(oppProf.ga, oppProf.n_ga, B.goals, 3) / B.goals;
    for (const pl of Object.values(P.pool)) {
      if (out.has(pl.id)) continue;
      const willStart = xi ? xi.has(pl.id) : pl.starts / P.games >= 0.6 && pl.recentStart;
      if (!willStart || pl.apps < 3 || isKeeper(pl.pos)) continue;
      const w = pl.log.map(minuteWeight);
      const mins = w.reduce((s, x) => s + x, 0);
      if (mins < 2) continue;
      const rate = (k) => {
        let s = 0, ww = 0;
        pl.log.forEach((x, i) => { if (x && x[k] != null) { const d = 0.9 ** i; s += x[k] * d; ww += w[i] * d; } });
        return ww ? s / ww : null;
      };
      const shotsMu = rate('shots'), sotMu = rate('sot'), goalsMu = rate('goals');
      if (shotsMu == null) continue;
      const mShots = shotsMu * clamp(shotsF, 0.75, 1.35);
      const mSot = (sotMu ?? 0) * clamp(sotF, 0.7, 1.4);
      const mGoal = (goalsMu ?? 0) * clamp(goalF, 0.7, 1.45);
      const valuesOf = (k) => pl.log.map((x) => (x ? x[k] ?? 0 : null));
      const entry = {
        id: pl.id, name: pl.name, short: pl.short, pos: pl.pos, photo: pl.photo, jersey: pl.jersey,
        teamId: t.id, teamName: t.short, teamLogo: t.logo, confirmed: !!xi,
        avg: { shots: round(mean(valuesOf('shots').filter((v) => v != null)), 2), sot: round(mean(valuesOf('sot').filter((v) => v != null)), 2), goals: round(mean(valuesOf('goals').filter((v) => v != null)), 2) },
        proj: { shots: round(mShots, 2), sot: round(mSot, 2), goals: round(mGoal, 2) },
        pGoal: round(1 - Math.exp(-mGoal), 4),
        apps: pl.apps, games: P.games,
        // para recalcular cualquier línea en la página
        dist: { shots: { mu: round(mShots, 3), r: 6 }, sot: { mu: round(mSot, 3), r: 30 }, goals: { mu: round(mGoal, 3), r: 0 } },
        recent: { shots: valuesOf('shots'), sot: valuesOf('sot'), goals: valuesOf('goals') },
      };
      players.push(entry);
      const cands = [];
      for (const [k, mu, r, label, ks] of [['shots', mShots, 6, 'remates', [1, 2, 3, 4, 5]], ['sot', mSot, 30, 'remates a puerta', [1, 2, 3]]]) {
        for (const kk of ks) {
          const pm = probAtLeast(kk, mu, r);
          const vals = valuesOf(k);
          const played = vals.filter((v) => v != null);
          const hits = played.filter((v) => v >= kk).length;
          const emp = (hits + 2 * pm) / (played.length + 2);
          const p = 0.65 * pm + 0.35 * emp;
          cands.push({ k, kk, p, label, mu, vals, hits, n: played.length });
        }
      }
      // 1 remate es poco interesante: se exige 2+ remates o 1+ a puerta; los defensas solo entran si rematan mucho
      const good = cands
        .filter((c) => c.p >= 0.6 && c.p <= 0.92 && (c.k === 'sot' || c.kk >= 2))
        .filter((c) => !isDefender(pl.pos) || c.mu >= 1.6)
        .sort((a, b) => b.kk * (b.k === 'sot' ? 1.6 : 1) - a.kk * (a.k === 'sot' ? 1.6 : 1) || b.p - a.p);
      // la línea más exigente que todavía sea probable
      const best = good[0];
      if (best) {
        push({
          kind: 'player', market: best.k === 'sot' ? 'Remates a puerta' : 'Remates',
          short: `${best.kk}+ ${best.label}`, label: `${pl.name}: ${best.kk}+ ${best.label}`, prob: best.p,
          player: { id: pl.id, name: pl.name, short: pl.short, photo: pl.photo, pos: pl.pos, teamId: t.id, teamName: t.short, teamLogo: t.logo },
          recent: { values: best.vals, line: best.kk - 0.5, hits: best.hits, games: best.n },
          model: { dist: 'nb', stat: best.k, mu: round(best.mu, 3), r: best.k === 'sot' ? 30 : 6, w: 0.65 },
          why: `Promedia ${f1(best.k === 'sot' ? entry.avg.sot : entry.avg.shots)} ${best.label} por partido; lo logró en ${best.hits} de sus últimos ${best.n}. ${opp.short} ${best.k === 'sot' ? `concede ${f1(oppProf.sotA)} remates a puerta` : `permite ${f1(oppProf.shotsA)} remates`} por juego.`,
          grade: { type: 'playerStat', athleteId: pl.id, stat: best.k, line: best.kk - 0.5 },
        });
      }
      if (entry.pGoal >= 0.42) {
        const vals = valuesOf('goals');
        const played = vals.filter((v) => v != null);
        push({
          kind: 'player', market: 'Goleador', short: 'Marca en cualquier momento', label: `${pl.name} marca`, prob: entry.pGoal,
          player: { id: pl.id, name: pl.name, short: pl.short, photo: pl.photo, pos: pl.pos, teamId: t.id, teamName: t.short, teamLogo: t.logo },
          recent: { values: vals, line: 0.5, hits: played.filter((v) => v >= 1).length, games: played.length },
          model: { dist: 'nb', stat: 'goals', mu: round(mGoal, 3), r: 0, w: 1 },
          why: `${f1(entry.avg.goals)} goles por partido reciente y ${f1(mGoal)} esperados ante ${opp.short}.`,
          grade: { type: 'playerStat', athleteId: pl.id, stat: 'goals', line: 0.5 },
        });
      }
    }
  }
  players.sort((a, b) => (b.proj.sot ?? 0) - (a.proj.sot ?? 0));

  // máximo 4 props de jugador por partido: primero los de mayor exigencia (más remates esperados)
  const playerPicks = picks.filter((p) => p.kind === 'player').sort((a, b) => b.prob * (1 + 0.15 * b.grade.line) - a.prob * (1 + 0.15 * a.grade.line)).slice(0, 4);
  const finalPicks = [...picks.filter((p) => p.kind === 'team'), ...playerPicks].sort((a, b) => b.prob - a.prob);
  finalPicks.forEach((p, i) => { p.id = `${match.id}:${p.grade.type}:${p.grade.athleteId || p.grade.pick || p.grade.side}:${p.grade.line ?? ''}:${i}`; });

  return {
    model: 'poisson-v1',
    markets,
    players: players.slice(0, 12),
    form: { home: home.form, away: away.form },
    teamStats: {
      home: { gf: round(home.gf, 2), ga: round(home.ga, 2), cf: round(home.cf, 2), ca: round(home.ca, 2), cards: round(home.cardsF, 2), shots: round(home.shotsF, 2), sot: round(home.sotF, 2), n: home.n },
      away: { gf: round(away.gf, 2), ga: round(away.ga, 2), cf: round(away.cf, 2), ca: round(away.ca, 2), cards: round(away.cardsF, 2), shots: round(away.shotsF, 2), sot: round(away.sotF, 2), n: away.n },
    },
    lineupsConfirmed: !!(lineups && Object.keys(lineups).length),
    picks: finalPicks,
  };
}
