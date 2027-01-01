// Hapi 1 i ETL-së: marrja e të dhënave nga API-të e jashtme.
import { readFile } from 'node:fs/promises';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
const dataFile = (name) => new URL(`../data/${name}`, import.meta.url);

// Itineraret e ecjes dhe rrugicat me vështirësi të shënuar (sac_scale): në gjithë Kosovën,
// kurse në Shqipëri vetëm brenda katrorit të Alpeve (jug, perëndim, veri, lindje).
const ALPS = '42.25,19.55,42.67,20.35';
const OVERPASS_QUERY = `
[out:json][timeout:120];
area["ISO3166-1"="XK"][admin_level=2]->.xk;
area["ISO3166-1"="AL"][admin_level=2]->.al;
(
  relation(area.xk)[route=hiking][network!=iwn];
  way(area.xk)[sac_scale];
  relation(area.al)(${ALPS})[route=hiking][network!=iwn];
  way(area.al)(${ALPS})[sac_scale];
);
out geom;`;

export async function readJson(name) {
  return JSON.parse(await readFile(dataFile(name), 'utf8'));
}

// Kufiri dhe qytetet kryesore të dy shteteve. I përdorin ETL-ja dhe harta.
export async function readCountries() {
  return [
    { code: 'XK', ...await readJson('kosovo.json') },
    { code: 'AL', ...await readJson('albania.json') },
  ];
}

// I merr shtigjet nga Overpass. Nëse s'ka internet, përdor kopjen e ruajtur te server/data.
export async function fetchTrails() {
  try {
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'User-Agent': 'shtigjet-e-kosoves (projekt studentor)' },
      body: new URLSearchParams({ data: OVERPASS_QUERY }),
      signal: AbortSignal.timeout(150_000),
    });
    if (!response.ok) throw new Error(`Overpass ktheu statusin ${response.status}`);
    const { elements, remark } = await response.json();
    // remark do të thotë që kërkesa u ndërpre në mes. Me të dhëna të cunguara do të fshinim shtigje të mira.
    if (remark) throw new Error(`Overpass u ndërpre: ${remark}`);
    if (!elements?.length) throw new Error('Overpass nuk ktheu asnjë shteg');
    return { source: 'overpass', elements };
  } catch (error) {
    console.warn(`Overpass nuk u arrit (${error.message}). Po përdor kopjen e ruajtur.`);
    const { elements } = await readJson('osm-raw.json');
    return { source: 'kopja e ruajtur', elements };
  }
}

const key = ([lat, lon]) => `${lat.toFixed(3)},${lon.toFixed(3)}`;

// Kthen lartësinë në metra për çdo pikë. Ato që i dimë i merr nga skedari, të tjerat nga API-ja.
export async function fetchElevations(points) {
  const known = await readJson('elevations.json');
  const missing = [...new Set(points.map(key))].filter((k) => !(k in known));
  for (let i = 0; i < missing.length; i += 100) {
    const part = missing.slice(i, i + 100).map((k) => k.split(','));
    const url = `${ELEVATION_URL}?latitude=${part.map((p) => p[0])}&longitude=${part.map((p) => p[1])}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Open-Meteo ktheu statusin ${response.status}`);
    const { elevation } = await response.json();
    part.forEach((p, j) => { known[p.join(',')] = elevation[j]; });
  }
  return points.map((p) => known[key(p)]);
}
