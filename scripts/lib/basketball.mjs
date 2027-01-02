// Modelo de baloncesto: puntos esperados por eficiencia reciente (normal) y props de jugador.
import { num, clamp, round, normCdf, recencyMean, mean, sd, fairOdds, confidenceLabel } from './stats.mjs';
import { logoOf, headshot } from './espn.mjs';
import { playerStatus } from './availability.mjs';

export const BASKET_PARAMS = {
  nba: { avg: 114, hca: 2.5, sigma: 12, sigmaT: 18, minMin: 20 },
  wnba: { avg: 82, hca: 2.5, sigma: 10.5, sigmaT: 15, minMin: 18 },
  'mens-college-basketball': { avg: 73, hca: 3.5, sigma: 10.5, sigmaT: 14, minMin: 20 },
  'womens-college-basketball': { avg: 66, hca: 3.5, sigma: 10.5, sigmaT: 14, minMin: 20 },
  default: { avg: 80, hca: 3, sigma: 11, sigmaT: 15, minMin: 18 },
};
export const paramsFor = (league) => BASKET_PARAMS[league] || BASKET_PARAMS.default;

const LABEL_MAP = { MIN: 'min', PTS: 'pts', REB: 'reb', AST: 'ast', STL: 'stl', BLK: 'blk', TO: 'to', '3PT': '3pt', FG: 'fg' };

/** Convierte un summary de baloncesto en un registro compacto. */
export function parseBasketballSummary(sum, league) {
  const comp = sum?.header?.competitions?.[0];
  if (!comp) return null;
  const st = comp.status?.type || {};
  const game = {
    id: String(sum.header?.id ?? comp.id), sport: 'basketball', league, date: comp.date,
    state: st.state || null, completed: !!st.completed, detail: st.shortDetail || st.detail || '',
    teams: {}, players: {}, hasPlayerStats: false,
  };
  for (const c of comp.competitors || []) {
    const id = String(c.team?.id ?? c.id);
    game.teams[id] = { id, home: c.homeAway === 'home', score: num(c.score), name: c.team?.displayName, logo: logoOf(c.team) };
  }
  for (const tp of sum.boxscore?.players || []) {
    const tid = String(tp.team?.id ?? '');
    for (const block of tp.statistics || []) {
      const labels = block.labels || block.names || [];
      for (const a of block.athletes || []) {
        const ath = a.athlete;
        if (!ath?.id || game.players[ath.id]?.played) continue;
        const s = {};
        (a.stats || []).forEach((v, i) => {
          const key = LABEL_MAP[labels[i]];
          if (!key) return;
          if (key === '3pt' || key === 'fg') { const [m, at] = String(v).split('-'); s[key + 'm'] = num(m); s[key + 'a'] = num(at); }
          else s[key] = num(v);
        });
        const played = !a.didNotPlay && (a.stats || []).length > 0 && (s.min == null || s.min > 0);
        if (played) game.hasPlayerStats = true;
        game.players[String(ath.id)] = {
          id: String(ath.id), teamId: tid, name: ath.displayName, short: ath.shortName || ath.displayName,
          pos: ath.position?.abbreviation || '', jersey: ath.jersey || '', starter: !!a.starter, played,
          photo: headshot('basketball', league, ath),
          stats: played ? { min: s.min ?? null, pts: s.pts ?? 0, reb: s.reb ?? 0, ast: s.ast ?? 0, '3pm': s['3ptm'] ?? 0, pra: (s.pts ?? 0) + (s.reb ?? 0) + (s.ast ?? 0) } : {},
        };
      }
    }
  }
  return game;
}

export function buildTeamProfileBK(recent) {
  const pf = recent.map((g) => g.pf), pa = recent.map((g) => g.pa);
  return {
    n: recent.length,
    pf: recencyMean(pf), pa: recencyMean(pa),
    form: recent.slice(0, 5).map((g) => ({ result: g.result, score: `${g.pf}-${g.pa}`, opp: g.opp, oppLogo: g.oppLogo, home: g.home, date: g.date })),
  };
}

export function buildPlayerPoolBK(tid, games) {
  const pool = {};
  const gs = games.filter((g) => g && g.completed && g.hasPlayerStats && g.teams[tid]);
  gs.forEach((g, gi) => {
    for (const pl of Object.values(g.players)) {
      if (pl.teamId !== tid) continue;
      const P = (pool[pl.id] ||= { id: pl.id, name: pl.name, short: pl.short, pos: pl.pos, photo: pl.photo, log: Array(gs.length).fill(null) });
      if (pl.played) P.log[gi] = pl.stats;
    }
  });
  return { pool, games: gs.length };
}

const STAT_META = {
  pts: { label: 'puntos', market: 'Puntos', min: 7.5, floor: 3 },
  reb: { label: 'rebotes', market: 'Rebotes', min: 3.5, floor: 1.6 },
  ast: { label: 'asistencias', market: 'Asistencias', min: 2.5, floor: 1.4 },
  '3pm': { label: 'triples', market: 'Triples', min: 1.5, floor: 0.9 },
  pra: { label: 'pts+reb+ast', market: 'PRA', min: 14.5, floor: 4 },
};

const pct = (p) => Math.round(p * 100) + '%';
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toString().replace('.', ','));

function parseSpread(details, match) {
  // "BOS -5.5" → favorito BOS por 5.5
  const m = String(details || '').match(/^([A-Za-z.&' ]{2,})\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const abbr = m[1].trim().toUpperCase();
  const v = Number(m[2]);
  const side = match.home.abbr?.toUpperCase() === abbr ? 'home' : match.away.abbr?.toUpperCase() === abbr ? 'away' : null;
  if (!side) return null;
  return { side, line: v }; // line negativa = favorito
}

export function predictBasketball(match, { home, away, leagueAvg, pools, avail }) {
  const P = paramsFor(match.league);
  const avg = leagueAvg || P.avg;
  const hca = match.neutral ? 0 : P.hca;
  const reg = (x, n) => (x == null ? avg : (x * n + avg * 2) / (n + 2));
  // puntos que se pierden con las bajas confirmadas (solo una parte: otros los compensan)
  const missing = (tid) => Math.min(8, Object.values(pools?.[tid]?.pool || {}).reduce((total, pl) => {
    const played = pl.log.filter(Boolean);
    if (played.length < 3 || !pl.log.slice(0, 3).some(Boolean)) return total; // si lleva tiempo fuera, ya está en el promedio
    const st = playerStatus(avail?.[tid], pl, true);
    return st.gone || st.level === 'out' ? total + 0.3 * mean(played.map((x) => x.pts)) : total;
  }, 0));
  const eh = (reg(home.pf, home.n) + reg(away.pa, away.n)) / 2 + hca / 2 - missing(match.home.id);
  const ea = (reg(away.pf, away.n) + reg(home.pa, home.n)) / 2 - hca / 2 - missing(match.away.id);
  const margin = eh - ea, total = eh + ea;
  const pHome = normCdf(margin / P.sigma);

  const markets = {
    win: { home: round(pHome, 4), away: round(1 - pHome, 4) },
    projected: { home: round(eh, 1), away: round(ea, 1), total: round(total, 1), margin: round(margin, 1), sigma: P.sigma, sigmaT: P.sigmaT },
  };
  const picks = [];
  const H = match.home, A = match.away;
  const team = (t) => ({ id: t.id, name: t.name, logo: t.logo });
  const push = (o) => { o.fair = fairOdds(o.prob); o.conf = confidenceLabel(o.prob); o.prob = round(o.prob, 4); picks.push(o); };

  const fav = pHome >= 0.5 ? { side: 'home', t: H, p: pHome } : { side: 'away', t: A, p: 1 - pHome };
  if (fav.p >= 0.6) push({ kind: 'team', market: 'Ganador', short: `Gana ${fav.t.short}`, label: `${fav.t.name} gana`, prob: fav.p, team: team(fav.t),
    why: `Proyección ${f1(eh)} – ${f1(ea)}. ${fav.t.short} anota ${f1(fav.side === 'home' ? home.pf : away.pf)} y recibe ${f1(fav.side === 'home' ? home.pa : away.pa)} en sus últimos juegos.`,
    grade: { type: 'moneyline', pick: fav.side } });

  const sp = parseSpread(match.odds?.details, match);
  if (sp) {
    const favMargin = sp.side === 'home' ? margin : -margin; // margen proyectado del favorito
    const need = -sp.line; // debe ganar por más de esto
    const pCover = 1 - normCdf((need - favMargin) / P.sigma);
    const t = sp.side === 'home' ? H : A, o = sp.side === 'home' ? A : H;
    const cover = pCover >= 0.5;
    const p = cover ? pCover : 1 - pCover;
    markets.spread = { line: sp.line, side: sp.side, cover: round(pCover, 4) };
    if (p >= 0.57) push({ kind: 'team', market: 'Hándicap', short: cover ? `${t.short} ${sp.line}` : `${o.short} +${Math.abs(sp.line)}`, label: cover ? `${t.name} cubre ${sp.line}` : `${o.name} +${Math.abs(sp.line)}`,
      prob: p, team: team(cover ? t : o), why: `Margen proyectado de ${f1(Math.abs(favMargin))} pts a favor de ${favMargin >= 0 ? t.short : o.short} frente a la línea de ${f1(Math.abs(sp.line))}.`,
      grade: { type: 'spread', pick: cover ? sp.side : (sp.side === 'home' ? 'away' : 'home'), line: cover ? sp.line : Math.abs(sp.line) } });
  }
  const ou = match.odds?.overUnder;
  if (ou) {
    const pOver = 1 - normCdf((ou - total) / P.sigmaT);
    markets.total = { line: ou, over: round(pOver, 4) };
    const over = pOver >= 0.5, p = over ? pOver : 1 - pOver;
    if (p >= 0.57) push({ kind: 'team', market: 'Total de puntos', short: `${over ? 'Más' : 'Menos'} de ${f1(ou)}`, label: `${over ? 'Más' : 'Menos'} de ${f1(ou)} puntos`, prob: p,
      why: `Total proyectado ${f1(total)} frente a la línea ${f1(ou)}.`, grade: { type: 'totalPoints', side: over ? 'over' : 'under', line: ou } });
  }

  // Puntos por equipo con línea baja (probabilidad cercana al 80%)
  for (const [side, t, mu] of [['home', H, eh], ['away', A, ea]]) {
    const s = P.sigmaT * 0.65;
    const L = Math.floor(mu - 0.84 * s) + 0.5;
    const p = 1 - normCdf((L - mu) / s);
    push({ kind: 'team', safe: true, market: 'Puntos del equipo', short: `${t.short} más de ${f1(L)}`, label: `${t.name}: más de ${f1(L)} puntos`, prob: p, team: team(t),
      why: `Proyección de ${f1(mu)} puntos; la línea queda ${f1(mu - L)} por debajo.`, grade: { type: 'teamPoints', pick: side, line: L } });
  }

  // Props de jugador
  const players = [];
  for (const [t, oppProf] of [[H, away], [A, home]]) {
    const pool = pools[t.id];
    if (!pool || pool.games < 4) continue;
    const av = avail?.[t.id];
    const ranked = Object.values(pool.pool)
      .map((pl) => ({ pl, played: pl.log.filter(Boolean), minAvg: mean(pl.log.filter(Boolean).map((x) => x.min)) }))
      // con el quinteto publicado solo se recomiendan titulares
      .filter((x) => !av?.starters || av.starters.includes(x.pl.id))
      .filter((x) => playerStatus(av, x.pl, !!x.pl.log[0]).eligible && x.played.length >= 4 && (x.minAvg ?? 0) >= P.minMin)
      .sort((a, b) => (b.minAvg ?? 0) - (a.minAvg ?? 0))
      .sort((a, b) => !!av?.starters?.includes(b.pl.id) - !!av?.starters?.includes(a.pl.id))
      .slice(0, 5);
    const defF = clamp(reg(oppProf.pa, oppProf.n) / avg, 0.93, 1.07);
    for (const { pl, played, minAvg } of ranked) {
      const entry = { id: pl.id, name: pl.name, short: pl.short, pos: pl.pos, photo: pl.photo, teamId: t.id, teamName: t.short, teamLogo: t.logo, min: round(minAvg, 1), avg: {}, proj: {}, sd: {}, recent: {} };
      const cands = [];
      for (const [k, meta] of Object.entries(STAT_META)) {
        const vals = pl.log.map((x) => (x ? x[k] : null));
        const pv = vals.filter((v) => v != null);
        let mu = recencyMean(vals);
        if (mu == null) continue;
        if (k === 'pts') mu *= defF; else if (k === 'pra') mu *= 1 + (defF - 1) * 0.6;
        const s = Math.max(sd(pv) ?? 0, meta.floor, 0.22 * mu);
        entry.avg[k] = round(mean(pv), 1); entry.proj[k] = round(mu, 1); entry.sd[k] = round(s, 2); entry.recent[k] = vals;
        for (let L = Math.floor(mu) + 0.5; L >= meta.min; L -= 1) {
          const pm = 1 - normCdf((L - mu) / s);
          if (pm < 0.64) continue;
          const hits = pv.filter((v) => v > L).length;
          const p = 0.6 * pm + 0.4 * ((hits + 2 * pm) / (pv.length + 2));
          if (p >= 0.62 && p <= 0.9) cands.push({ k, L, p, vals, hits, n: pv.length, meta, mu, s });
          break;
        }
      }
      entry.starter = playerStatus(av, pl, true).starter;
      players.push(entry);
      // línea segura de puntos: la más alta con 74% a 85% de probabilidad
      if (entry.proj.pts >= 12) {
        const vals = pl.log.map((x) => (x ? x.pts : null)), pv = vals.filter((v) => v != null);
        const mu = entry.proj.pts, s = entry.sd.pts;
        for (let L = Math.floor(mu) + 0.5; L >= 7.5; L -= 1) {
          const pm = 1 - normCdf((L - mu) / s);
          const hits = pv.filter((v) => v > L).length;
          const p = 0.6 * pm + 0.4 * ((hits + 2 * pm) / (pv.length + 2));
          if (p < 0.74) continue;
          if (p <= 0.85) push({
            kind: 'player', safe: true, market: 'Puntos', short: `Más de ${f1(L)} puntos`, label: `${pl.name}: más de ${f1(L)} puntos`, prob: p,
            player: { id: pl.id, name: pl.name, short: pl.short, photo: pl.photo, pos: pl.pos, teamId: t.id, teamName: t.short, teamLogo: t.logo },
            recent: { values: vals, line: L, hits, games: pv.length },
            model: { dist: 'normal', stat: 'pts', mu: round(mu, 2), sd: round(s, 2), w: 0.6 },
            why: `Proyección ${f1(mu)} puntos; superó ${f1(L)} en ${hits} de ${pv.length}.`,
            grade: { type: 'playerStat', athleteId: pl.id, stat: 'pts', line: L },
          });
          break;
        }
      }
      const W = { pts: 1.06, pra: 1.03, reb: 1, ast: 1, '3pm': 0.97 };
      cands.sort((a, b) => b.p * W[b.k] - a.p * W[a.k]);
      for (const c of cands.slice(0, 1)) {
        push({
          kind: 'player', market: c.meta.market, short: `Más de ${f1(c.L)} ${c.meta.label}`, label: `${pl.name}: más de ${f1(c.L)} ${c.meta.label}`, prob: c.p,
          player: { id: pl.id, name: pl.name, short: pl.short, photo: pl.photo, pos: pl.pos, teamId: t.id, teamName: t.short, teamLogo: t.logo },
          recent: { values: c.vals, line: c.L, hits: c.hits, games: c.n },
          model: { dist: 'normal', stat: c.k, mu: round(c.mu, 2), sd: round(c.s, 2), w: 0.6 },
          why: `Promedia ${f1(entry.avg[c.k])} ${c.meta.label} en ${f1(minAvg)} min; superó ${f1(c.L)} en ${c.hits} de ${c.n}. Proyección ante ${t.id === H.id ? A.short : H.short}: ${f1(c.mu)}.`,
          grade: { type: 'playerStat', athleteId: pl.id, stat: c.k, line: c.L },
        });
      }
    }
  }
  // estado de alineación para mostrar en la app
  const lineup = {};
  for (const [side, t] of [['home', H], ['away', A]]) {
    const av = avail?.[t.id];
    const names = new Map(Object.values(pools?.[t.id]?.pool || {}).map((p) => [p.id, p.name]));
    lineup[side] = {
      confirmed: !!av?.starters,
      starterIds: av?.starters || [],
      starters: (av?.starters || []).map((id) => names.get(id)).filter(Boolean),
      out: (av?.reports || []).filter((r) => r.level === 'out').map((r) => r.name),
      doubt: (av?.reports || []).filter((r) => r.level === 'doubt' && !av.starters?.includes(r.id)).map((r) => r.name),
    };
  }
  picks.sort((a, b) => b.prob - a.prob);
  let nPlayer = 0;
  const seen = new Set();
  const finalPicks = picks.filter((p) => {
    const k = `${p.grade.type}:${p.grade.athleteId || p.grade.pick || p.grade.side}:${p.grade.stat || ''}:${p.grade.line ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    if (p.safe) return true;
    return p.kind === 'player' ? ++nPlayer <= 5 : true;
  });
  finalPicks.forEach((p, i) => { p.id = `${match.id}:${p.grade.type}:${p.grade.athleteId || p.grade.pick || p.grade.side}:${p.grade.line ?? ''}:${i}`; });

  return {
    model: 'normal-v1',
    markets,
    lineup,
    players,
    form: { home: home.form, away: away.form },
    teamStats: { home: { pf: round(home.pf, 1), pa: round(home.pa, 1), n: home.n }, away: { pf: round(away.pf, 1), pa: round(away.pa, 1), n: away.n } },
    picks: finalPicks,
  };
}
