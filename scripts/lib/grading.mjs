// Califica cada pronóstico con el resultado real del partido.

function sides(game) {
  const ts = Object.values(game.teams || {});
  const home = ts.find((t) => t.home) || ts[0];
  const away = ts.find((t) => t !== home) || ts[1];
  return { home, away };
}

const ou = (value, side, line) => (side === 'over' ? value > line : value < line);

/** Devuelve { result: 'hit' | 'miss' | 'void', actual, text } */
export function gradePick(pick, game) {
  const g = pick.grade || {};
  const { home, away } = sides(game);
  if (!home || !away || home.score == null || away.score == null) return { result: 'void', actual: null, text: 'Sin resultado' };
  const hs = home.score, as = away.score;
  const score = `${hs}-${as}`;
  const sum = (k) => {
    const a = home.stats?.[k], b = away.stats?.[k];
    return a == null || b == null ? null : a + b;
  };

  switch (g.type) {
    case 'result': {
      const r = hs > as ? 'home' : hs < as ? 'away' : 'draw';
      return { result: r === g.pick ? 'hit' : 'miss', actual: score, text: `Final ${score}` };
    }
    case 'doubleChance': {
      const r = hs > as ? '1' : hs < as ? '2' : 'X';
      return { result: g.pick.includes(r) ? 'hit' : 'miss', actual: score, text: `Final ${score}` };
    }
    case 'moneyline': {
      const r = hs > as ? 'home' : 'away';
      return { result: r === g.pick ? 'hit' : 'miss', actual: score, text: `Final ${score}` };
    }
    case 'spread': {
      const m = g.pick === 'home' ? hs - as : as - hs;
      const v = m + g.line;
      return { result: v === 0 ? 'void' : v > 0 ? 'hit' : 'miss', actual: score, text: `Final ${score}` };
    }
    case 'totalGoals':
    case 'totalPoints': {
      const t = hs + as;
      return { result: t === g.line ? 'void' : ou(t, g.side, g.line) ? 'hit' : 'miss', actual: t, text: `${t} ${g.type === 'totalGoals' ? 'goles' : 'puntos'} (${score})` };
    }
    case 'btts': {
      const yes = hs > 0 && as > 0;
      return { result: (g.pick === 'yes') === yes ? 'hit' : 'miss', actual: score, text: `Final ${score}` };
    }
    case 'totalCorners': {
      const t = sum('wonCorners');
      if (t == null) return { result: 'void', actual: null, text: 'ESPN no publicó córners' };
      return { result: ou(t, g.side, g.line) ? 'hit' : 'miss', actual: t, text: `${t} córners` };
    }
    case 'totalCards': {
      const y = sum('yellowCards');
      if (y == null) return { result: 'void', actual: null, text: 'ESPN no publicó tarjetas' };
      const t = y + (sum('redCards') || 0);
      return { result: ou(t, g.side, g.line) ? 'hit' : 'miss', actual: t, text: `${t} tarjetas` };
    }
    case 'playerStat': {
      const p = game.players?.[g.athleteId];
      if (!p || !p.played) return { result: 'void', actual: null, text: 'No jugó' };
      const v = p.stats?.[g.stat];
      if (v == null) return { result: 'void', actual: null, text: 'Sin estadística' };
      const names = { shots: 'remates', sot: 'remates a puerta', goals: 'goles', pts: 'puntos', reb: 'rebotes', ast: 'asistencias', '3pm': 'triples', pra: 'PRA' };
      return { result: v > g.line ? 'hit' : 'miss', actual: v, text: `${v} ${names[g.stat] || g.stat}` };
    }
    default:
      return { result: 'void', actual: null, text: 'Mercado desconocido' };
  }
}

export function summarizeHistory(history) {
  const done = history.filter((h) => h.result === 'hit' || h.result === 'miss');
  const rate = (arr) => (arr.length ? arr.filter((h) => h.result === 'hit').length / arr.length : null);
  const now = Date.now();
  const within = (d) => done.filter((h) => now - new Date(h.date).getTime() <= d * 864e5);
  const by = (key) => {
    const m = {};
    for (const h of done) (m[h[key]] ||= []).push(h);
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { n: v.length, hits: v.filter((x) => x.result === 'hit').length, rate: rate(v) }]));
  };
  const buckets = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 1.01]].map(([a, b]) => {
    const v = done.filter((h) => h.prob >= a && h.prob < b);
    return { range: `${Math.round(a * 100)}–${Math.min(100, Math.round(b * 100))}%`, n: v.length, expected: v.length ? v.reduce((s, h) => s + h.prob, 0) / v.length : null, actual: rate(v) };
  });
  return {
    total: done.length,
    hits: done.filter((h) => h.result === 'hit').length,
    rate: rate(done),
    last7: { n: within(7).length, rate: rate(within(7)) },
    last30: { n: within(30).length, rate: rate(within(30)) },
    bySport: by('sport'),
    byMarket: by('market'),
    calibration: buckets,
  };
}
