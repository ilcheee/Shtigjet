// Llogaritjet për një shteg: pikat e lartësisë, ngjitja, koha dhe profili.
import { samplePoints, simplify, totalAscent } from './geo.js';

// Sa pika lartësie marrim: më shumë për itineraret e gjata, më pak për rrugicat e shkurtra.
const pointCount = (trail) => (trail.osmId.startsWith('relation') ? 30 : 8);

export function samplesOf(trail) {
  return trail.lines.map((line) => {
    const share = line.length > 1 ? samplePoints(line, 2)[1][0] / trail.km : 0;
    return samplePoints(line, Math.max(6, Math.round(pointCount(trail) * share)));
  });
}

// Llogarit profilin, ngjitjen dhe kohën nga lartësitë.
export function measure(trail, samples, elevations) {
  let index = 0;
  let offset = 0;
  let up = 0;
  let down = 0;
  let profile = [];
  for (const line of samples) {
    const heights = line.map(() => elevations[index++]);
    up += totalAscent(heights);
    down += totalAscent([...heights].reverse());
    line.forEach(([km], i) => profile.push([offset + km, heights[i]]));
    offset += line[line.length - 1][0];
  }
  let lines = trail.lines;
  // Shtegun e fillojmë nga pika më e ulët, por vetëm kur edhe fundi është në të njëjtin shtet.
  if (trail.canReverse && lines.length === 1 && profile[0][1] > profile[profile.length - 1][1]) {
    lines = [[...lines[0]].reverse()];
    profile = profile.map(([km, h]) => [offset - km, h]).reverse();
    [up, down] = [down, up];
  }
  return {
    ...trail,
    ascent: Math.round(up / 10) * 10,
    maxElevation: Math.round(Math.max(...profile.map((p) => p[1]))),
    // Rregulli i Naismith-it: 1 orë për 5 km, plus 1 orë për 600 m ngjitje.
    duration: Math.max(5, Math.round((trail.km / 5 + up / 600) * 12) * 5),
    geometry: lines.map((l) => simplify(l)),
    profile: profile.map(([km, h]) => [Math.round(km * 100) / 100, Math.round(h)]),
  };
}
