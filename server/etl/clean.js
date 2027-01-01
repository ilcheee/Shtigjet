// Hapi 2 i ETL-së: validimi, pastrimi dhe transformimi. Këtu nuk ka internet as bazë,
// prandaj testohet lehtë (tests/clean.test.js).
import { distance, isInside, joinSegments, lineLength } from './geo.js';
import { albanianName } from './names.js';

const MIN_KM = 0.5;
const MAX_KM = 25; // më gjatë se kaq nuk është ecje njëditore

// Shkalla sac_scale e OpenStreetMap në katër nivelet tona, nga më e lehta te më e vështira.
const LEVELS = ['easy', 'medium', 'hard', 'alpine'];
const SAC_TO_LEVEL = {
  strolling: 'easy',
  hiking: 'easy',
  mountain_hiking: 'medium',
  demanding_mountain_hiking: 'hard',
  alpine_hiking: 'alpine',
  demanding_alpine_hiking: 'alpine',
  difficult_alpine_hiking: 'alpine',
};

// 5 shifra pas pikës janë rreth 1 metër. Kështu të dhënat live dhe kopja e ruajtur japin të njëjtin rezultat.
const round5 = (n) => Math.round(n * 1e5) / 1e5;
const toLine = (geometry) => (geometry ?? []).filter(Boolean).map((p) => [round5(p.lat), round5(p.lon)]);

// Vështirësia e një itinerari nga copat e tij: [{ level, km }].
// Merret niveli më i vështirë. Nivelet e ulëta pranohen vetëm kur mbulojnë 40% të gjatësisë,
// që një shteg i rrezikshëm të mos dalë "i lehtë" nga një copë e vetme.
export function routeDifficulty(rated, totalKm) {
  if (!rated.length) return null;
  const hardest = LEVELS[Math.max(...rated.map((r) => LEVELS.indexOf(r.level)))];
  const share = rated.reduce((sum, r) => sum + r.km, 0) / totalKm;
  return share >= 0.4 || hardest === 'hard' || hardest === 'alpine' ? hardest : null;
}

// I kthen elementet e OpenStreetMap në kandidatë me formë të njëjtë.
function toCandidates(elements) {
  const ways = elements.filter((e) => e.type === 'way');
  const levelOf = new Map(ways.map((w) => [w.id, SAC_TO_LEVEL[w.tags?.sac_scale]]));
  const candidates = [];

  for (const route of elements.filter((e) => e.type === 'relation')) {
    const members = (route.members ?? [])
      .filter((m) => m.type === 'way')
      .map((m) => ({ level: levelOf.get(m.ref), line: toLine(m.geometry) }))
      .filter((m) => m.line.length > 1);
    const rated = members.filter((m) => m.level).map((m) => ({ level: m.level, km: lineLength(m.line) }));
    const totalKm = members.reduce((sum, m) => sum + lineLength(m.line), 0);
    candidates.push({
      osmId: `relation/${route.id}`,
      tags: route.tags,
      difficulty: SAC_TO_LEVEL[route.tags?.sac_scale] ?? routeDifficulty(rated, totalKm),
      segments: members.map((m) => m.line),
    });
  }

  // Rrugicat me emër të njëjtë janë copa të një shtegu, prandaj i bashkojmë.
  const byName = Map.groupBy(ways, (w) => w.tags?.name?.trim() || `way/${w.id}`);
  for (const group of byName.values()) {
    candidates.push({
      osmId: `way/${group[0].id}`,
      tags: group.find((w) => w.tags?.['name:sq'])?.tags ?? group[0].tags,
      difficulty: LEVELS[Math.max(...group.map((w) => LEVELS.indexOf(levelOf.get(w.id))))] ?? null,
      segments: group.map((w) => toLine(w.geometry)).filter((l) => l.length > 1),
    });
  }
  return candidates;
}

const countryOf = (point, countries) => countries.find((c) => isInside(point, c.border));

// E kthen shtegun mbrapsht: edhe radhën e copave, edhe pikat brenda tyre.
const reverseLines = (lines) => lines.map((line) => [...line].reverse()).reverse();

// Emri pa theksa dhe pa shkronja të mëdha: "Qereç - Dragobi" dhe "Qerec - Dragobi" janë i njëjti shteg.
const plain = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Dublikat: i njëjti emër me gjatësi pothuajse të njëjtë (deri 10%), ose e njëjta gjatësi dhe i njëjti mes.
function isDuplicate(a, b) {
  const sameName = a.original && b.original && plain(a.original) === plain(b.original);
  if (sameName && Math.abs(a.km - b.km) <= 0.1 * a.km) return true;
  return a.km.toFixed(1) === b.km.toFixed(1) && a.middle.every((x, i) => x.toFixed(2) === b.middle[i].toFixed(2));
}

// Kontrollon çdo kandidat dhe kthen shtigjet e mira bashkë me numrin e të refuzuarave.
// Radha: së pari vija dhe vendi, pastaj emri, në fund dublikatët.
export function cleanTrails(elements, { regions, countries, names }) {
  const rejected = {
    pa_vije: 0, gjatesi_e_pavlefshme: 0, pikenisja_jashte: 0, jashte_shteteve: 0, jashte_zonave: 0,
    emer_sllav: 0, emer_pa_perkthim: 0, pa_emer_ne_alpe: 0, dyfishim: 0,
  };
  const unnamed = {};
  const trails = [];

  for (const candidate of toCandidates(elements)) {
    if (!candidate.segments.length) { rejected.pa_vije++; continue; }

    let lines = joinSegments(candidate.segments);
    const km = lines.reduce((sum, l) => sum + lineLength(l), 0);
    if (km < MIN_KM || km > MAX_KM) { rejected.gjatesi_e_pavlefshme++; continue; }

    // Pikënisja duhet të jetë në Kosovë ose Shqipëri. Kur vetëm fundi është brenda, shtegu kthehet.
    const points = lines.flat();
    let start = countryOf(points[0], countries);
    let end = countryOf(points[points.length - 1], countries);
    if (!start && !end) { rejected.pikenisja_jashte++; continue; }
    if (!start) {
      lines = reverseLines(lines);
      [start, end] = [end, start];
    }

    const insideShare = points.filter((p) => countryOf(p, countries)).length / points.length;
    if (insideShare < 0.8) { rejected.jashte_shteteve++; continue; }

    // Zona caktohet nga mesi i shtegut, por shteti i zonës duhet të jetë shteti i pikënisjes.
    const middle = points[Math.floor(points.length / 2)];
    const region = regions.find((r) => r.country === start.code &&
      middle[0] >= r.min_lat && middle[0] < r.max_lat && middle[1] >= r.min_lon && middle[1] < r.max_lon);
    if (!region) { rejected.jashte_zonave++; continue; }

    const { name: original, reason } = albanianName(candidate.tags, names);
    if (reason) { rejected[reason]++; continue; }
    if (!original && region.country === 'AL') { rejected.pa_emer_ne_alpe++; continue; }

    const trail = {
      osmId: candidate.osmId, name: original, original, regionId: region.id,
      difficulty: candidate.difficulty, km, middle, lines,
      canReverse: start === end, // a guxon measure.js ta fillojë nga ana tjetër
    };
    if (trails.some((t) => isDuplicate(t, trail))) { rejected.dyfishim++; continue; }

    if (!original) {
      // Emri mungon te shumë rrugica në Kosovë: e plotësojmë me qytetin më të afërt.
      const near = start.cities.reduce((a, b) =>
        distance(middle, [a.lat, a.lon]) <= distance(middle, [b.lat, b.lon]) ? a : b);
      unnamed[near.name] = (unnamed[near.name] ?? 0) + 1;
      trail.name = `Shteg pa emër, ${near.name} ${unnamed[near.name]}`;
    }
    trails.push(trail);
  }
  return { trails, rejected };
}
