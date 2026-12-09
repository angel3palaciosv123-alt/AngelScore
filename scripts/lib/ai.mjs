// "Angel IA": análisis en lenguaje natural de cada partido.
// Siempre genera un análisis propio a partir de los números del modelo (sin costo).
// Si existe el secreto GEMINI_API_KEY (Google AI Studio, plan gratuito), lo redacta con Gemini.
import crypto from 'node:crypto';

const pct = (p) => Math.round((p ?? 0) * 100) + '%';
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toString().replace('.', ','));

function formText(form) {
  if (!form?.length) return null;
  const w = form.filter((f) => f.result === 'W').length, d = form.filter((f) => f.result === 'D').length, l = form.filter((f) => f.result === 'L').length;
  return `${w}G ${d ? d + 'E ' : ''}${l}P`;
}

/** Análisis local basado en reglas (respaldo y modo gratuito). */
export function localPreview(match, pred) {
  const H = match.home.short, A = match.away.short;
  const bullets = [];
  let text;
  if (match.sport === 'soccer') {
    const r = pred.markets.result;
    const fav = r.home >= r.away ? H : A;
    const pf = Math.max(r.home, r.away);
    const top = pred.markets.topScores?.[0];
    text = pf >= 0.5
      ? `${fav} llega como favorito (${pct(pf)}). El modelo proyecta ${f1(pred.markets.xg.home)} – ${f1(pred.markets.xg.away)} en goles esperados y el marcador más probable es ${top?.score}.`
      : `Partido parejo: ${pct(r.home)} ${H}, ${pct(r.draw)} empate y ${pct(r.away)} ${A}. Marcador más probable: ${top?.score}.`;
    const fh = formText(pred.form?.home), fa = formText(pred.form?.away);
    if (fh && fa) bullets.push(`Forma reciente: ${H} ${fh} · ${A} ${fa}.`);
    if (pred.markets.corners) bullets.push(`Córners esperados: ${f1(pred.markets.corners.mu)}.`);
    const shooter = pred.players?.[0];
    if (shooter) bullets.push(`Jugador a seguir: ${shooter.name} (${f1(shooter.proj.sot)} remates a puerta proyectados).`);
  } else {
    const w = pred.markets.win, pj = pred.markets.projected;
    const fav = w.home >= w.away ? H : A;
    text = `${fav} gana en el ${pct(Math.max(w.home, w.away))} de los escenarios. Proyección: ${H} ${f1(pj.home)} – ${f1(pj.away)} ${A} (total ${f1(pj.total)}).`;
    const fh = formText(pred.form?.home), fa = formText(pred.form?.away);
    if (fh && fa) bullets.push(`Últimos juegos: ${H} ${fh} · ${A} ${fa}.`);
    const star = [...(pred.players || [])].sort((a, b) => (b.proj.pts ?? 0) - (a.proj.pts ?? 0))[0];
    if (star) bullets.push(`Anotador principal: ${star.name} (${f1(star.proj.pts)} pts proyectados).`);
  }
  const best = pred.picks?.[0];
  if (best) bullets.push(`Recomendación principal: ${best.label} (${pct(best.prob)}).`);
  return { source: 'angel', text, bullets, risk: riskNote(pred) };
}

function riskNote(pred) {
  if (match_lineupsUnknown(pred)) return 'Alineaciones sin confirmar: los props de jugador asumen que es titular.';
  return 'Probabilidades estimadas con datos recientes; no son una garantía.';
}
const match_lineupsUnknown = (pred) => pred.model === 'poisson-v1' && !pred.lineupsConfirmed && pred.picks?.some((p) => p.kind === 'player');

/** Resumen post-partido de cómo le fue a cada recomendación. */
export function localReview(entry, graded) {
  const ok = graded.filter((g) => g.result === 'hit').length;
  const valid = graded.filter((g) => g.result !== 'void').length;
  const lines = graded.map((g) => `${g.result === 'hit' ? '✔' : g.result === 'miss' ? '✘' : '—'} ${g.label}: ${g.text}`);
  return { source: 'angel', text: valid ? `Angel Score acertó ${ok} de ${valid} recomendaciones en ${entry.home.short} vs ${entry.away.short}.` : 'Sin recomendaciones calificables.', bullets: lines };
}

export const hashPred = (pred) => crypto.createHash('sha1').update(JSON.stringify(pred.picks.map((p) => [p.label, Math.round(p.prob * 100)]))).digest('hex').slice(0, 12);

/** Redacción con Gemini (opcional). Devuelve null si no hay clave o falla. */
export async function geminiPreview(match, pred, { model, apiKey }) {
  if (!apiKey) return null;
  const compact = {
    deporte: match.sport === 'soccer' ? 'fútbol' : 'baloncesto',
    liga: match.leagueName, local: match.home.name, visitante: match.away.name, fecha: match.date,
    mercados: pred.markets, forma: pred.form, estadisticas: pred.teamStats,
    jugadores: (pred.players || []).slice(0, 6).map((p) => ({ nombre: p.name, equipo: p.teamName, promedio: p.avg, proyeccion: p.proj })),
    recomendaciones: pred.picks.map((p) => ({ texto: p.label, prob: p.prob, razon: p.why })),
  };
  const prompt = `Eres "Angel IA", analista de Angel Score. Escribe en español neutro, tono profesional y directo.
Usa SOLO los datos del JSON (no inventes lesiones, noticias ni cifras). No prometas ganancias.
Devuelve JSON con este formato exacto: {"text": "2 o 3 frases de análisis", "bullets": ["3 a 4 claves cortas"], "risk": "1 frase con el principal riesgo"}.
DATOS: ${JSON.stringify(compact)}`;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, responseMimeType: 'application/json', maxOutputTokens: 600 } }),
    });
    if (!res.ok) { console.warn('  ! Gemini respondió', res.status, (await res.text()).slice(0, 200)); return null; }
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    const parsed = JSON.parse(raw.replace(/^```json|```$/g, '').trim());
    if (!parsed.text) return null;
    return { source: 'gemini', text: String(parsed.text), bullets: (parsed.bullets || []).map(String).slice(0, 5), risk: parsed.risk ? String(parsed.risk) : null };
  } catch (err) {
    console.warn('  ! Gemini error:', err.message);
    return null;
  }
}
