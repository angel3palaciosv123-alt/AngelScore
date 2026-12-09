# Angel Score

Pronósticos estadísticos de **fútbol y baloncesto** con fotos de jugadores, logos, análisis de **Angel IA** e **historial de aciertos** que se califica solo después de cada partido.

Todo es gratis:

| Pieza | Qué usa | Costo |
|---|---|---|
| Datos (partidos, resultados, box scores, jugadores, logos y fotos) | API pública de ESPN, sin clave | $0 |
| Cálculo de pronósticos y calificación | GitHub Actions, cada 2 horas | $0 (repositorio público) |
| Página web | GitHub Pages (o Netlify) | $0 |
| Redacción con IA (opcional) | Gemini, con la clave gratuita de Google AI Studio | $0 |

---

## Cómo funciona

```
cada 2 h ──► GitHub Actions ──► scripts/update.mjs
                                  ├─ descarga partidos de ESPN (ayer → +3 días)
                                  ├─ calcula probabilidades y recomendaciones
                                  ├─ Angel IA escribe el análisis
                                  ├─ califica los partidos terminados (acertó / falló / anulado)
                                  └─ guarda data/*.json  ──► la página los muestra
```

- **Fútbol:** Poisson para goles, 1X2, marcador exacto y ambos marcan. Binomial negativa para córners y tarjetas. Props de jugador: remates, remates a puerta y goleador, ajustados por el rival.
- **Baloncesto:** proyección de puntos por rendimiento reciente con ventaja de local. Ganador, hándicap y total contra la línea de ESPN cuando existe. Props: puntos, rebotes, asistencias, triples y PRA. Se excluyen los jugadores reportados como baja.
- **Calificación:** cuando termina el partido se compara cada recomendación con la estadística real. Si el jugador no jugó, la recomendación queda anulada. Todo va al historial con la tabla de calibración.
- **Marcador en vivo:** mientras tienes la página abierta, intenta actualizar los marcadores directamente desde ESPN cada minuto.

---

## Montarlo en GitHub (una sola vez)

1. **Crea un repositorio** en GitHub, por ejemplo `angel-score`, en modo **Public**. Así Actions es ilimitado y Pages es gratis.
2. **Sube todos los archivos** de esta carpeta, incluida la carpeta oculta `.github`:
   - Desde el navegador: *Add file → Upload files* y arrastra **el contenido** de la carpeta. Si tu sistema oculta `.github`, actívalo para ver archivos ocultos o usa la opción de Git de abajo.
   - Con Git:
     ```bash
     git init
     git add .
     git commit -m "Angel Score v2"
     git branch -M main
     git remote add origin https://github.com/TU_USUARIO/angel-score.git
     git push -u origin main
     ```
3. **Permisos de Actions:** *Settings → Actions → General → Workflow permissions →* **Read and write permissions** → *Save*.
4. **Activa Pages:** *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
5. **Primera ejecución:** *Actions → Actualizar datos de Angel Score → Run workflow*. En 3 a 6 minutos queda publicada en `https://TU_USUARIO.github.io/angel-score/`.

Desde ahí se actualiza sola cada 2 horas.

### Activar la IA con Gemini (opcional, gratis)

Sin clave, Angel IA escribe el análisis con sus propias reglas a partir de los números del modelo. Para que lo redacte Gemini:

1. Entra a <https://aistudio.google.com/apikey> y crea una clave gratuita.
2. En GitHub: *Settings → Secrets and variables → Actions → New repository secret*.
   - Nombre: `GEMINI_API_KEY`
   - Valor: tu clave
3. Si Google cambia el nombre del modelo, crea una **variable** (no secreto) llamada `GEMINI_MODEL` con el nombre nuevo, por ejemplo `gemini-2.5-flash`.

La clave nunca llega a la página: solo la usa GitHub Actions. Por defecto se generan como máximo 30 análisis por ejecución (`config.json → ai.maxPerRun`) para no salirse del límite gratuito.

### ¿Prefieres Netlify?

Conecta el repositorio en Netlify con *Add new site → Import from Git*. No necesita build, porque ya viene `netlify.toml`. Cada vez que el bot guarda datos nuevos, Netlify publica solo. Puedes dejar Pages activo también o ignorarlo.

---

## Personalizar

Todo se ajusta en **`config.json`**:

- `soccer` y `basketball`: ligas por su código de ESPN (`uefa.champions`, `col.1`, `nba`…). `priority` 1 se calcula primero y sale primero en la página.
  - Ejemplos de códigos: `uefa.champions`, `uefa.europa`, `uefa.wchampions` (Champions femenina), `eng.1`, `esp.1`, `ita.1`, `ger.1`, `fra.1`, `col.1`, `arg.1`, `bra.1`, `mex.1`, `conmebol.libertadores`, `nba`, `wnba`, `mens-college-basketball`.
  - Para encontrar el código de otra liga, ábrela en espn.com y mira la URL (`.../league/_/name/por.1`).
- `daysBack` / `daysAhead`: ventana de partidos.
- `maxPredictionsPerRun`: tope de partidos analizados por ejecución.
- `lookback`: cuántos partidos recientes usa el modelo.

El horario está en `.github/workflows/update.yml` (`cron`).

## Probar en tu PC

Necesitas Node.js 20 o superior.

```bash
node scripts/update.mjs    # descarga datos reales de ESPN y genera data/*.json
node scripts/serve.mjs     # abre http://localhost:8080
node scripts/selftest.mjs  # prueba completa sin internet, con ESPN simulado
```

## Estructura

```
index.html, assets/          página (HTML + CSS + JS, sin dependencias)
data/                        JSON generados por el bot; no editar a mano
scripts/update.mjs           proceso principal
scripts/lib/espn.mjs         lectura de la API de ESPN
scripts/lib/soccer.mjs       modelo de fútbol
scripts/lib/basketball.mjs   modelo de baloncesto
scripts/lib/grading.mjs      calificación y estadísticas del historial
scripts/lib/ai.mjs           Angel IA (reglas propias + Gemini opcional)
scripts/lib/http.mjs         descargas con caché y reintentos
.github/workflows/update.yml automatización cada 2 horas
config.json                  ligas y parámetros
```

## Notas

- La API de ESPN no es oficial ni tiene contrato. Lleva años estable, pero puede cambiar. Si algún día un campo cambia, el actualizador sigue funcionando y solo se pierde ese dato.
- Las fotos y logos pertenecen a sus dueños. Para uso personal no hay problema; si algún día cobras por la página, conviene cambiarlos.
- Si un repositorio público pasa 60 días sin actividad, GitHub pausa los workflows programados. Los commits del bot cuentan como actividad, pero si lo ves pausado, entra a Actions y actívalo de nuevo.
- Son probabilidades, no certezas. +18, juega con responsabilidad.
