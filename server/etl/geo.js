// Funksione të vogla për hartën. Një pikë është [lat, lon].

// Largësia mes dy pikave në km (formula Haversine).
export function distance(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const x =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

// Gjatësia e një vije në km.
export function lineLength(line) {
  let km = 0;
  for (let i = 1; i < line.length; i++) km += distance(line[i - 1], line[i]);
  return km;
}

// A është pika brenda kufirit? Numërojmë sa herë e pret kufirin një vijë nga pika.
export function isInside(point, border) {
  let inside = false;
  for (let i = 0, j = border.length - 1; i < border.length; j = i++) {
    const [latA, lonA] = border[i];
    const [latB, lonB] = border[j];
    const crosses =
      latA > point[0] !== latB > point[0] &&
      point[1] < ((lonB - lonA) * (point[0] - latA)) / (latB - latA) + lonA;
    if (crosses) inside = !inside;
  }
  return inside;
}

// OpenStreetMap e jep një shteg në copa. Këtu i lidhim copat që preken (deri 60 m larg).
export function joinSegments(segments) {
  const rest = segments.map((s) => [...s]);
  const lines = [rest.shift()];
  while (rest.length) {
    const line = lines[lines.length - 1];
    const first = line[0];
    const last = line[line.length - 1];
    let best = { d: Infinity };
    rest.forEach((s, i) => {
      const start = s[0];
      const end = s[s.length - 1];
      [distance(last, start), distance(last, end), distance(first, end), distance(first, start)]
        .forEach((d, way) => { if (d < best.d) best = { d, i, way }; });
    });
    const next = rest.splice(best.i, 1)[0];
    if (best.d > 0.06) lines.push(next);
    else if (best.way === 0) line.push(...next.slice(1));
    else if (best.way === 1) line.push(...next.reverse().slice(1));
    else if (best.way === 2) lines[lines.length - 1] = [...next, ...line.slice(1)];
    else lines[lines.length - 1] = [...next.reverse(), ...line.slice(1)];
  }
  return lines;
}

// Merr n pika me largësi të barabartë përgjatë vijës: [[km, pika], ...].
export function samplePoints(line, n) {
  const km = [0];
  for (let i = 1; i < line.length; i++) km.push(km[i - 1] + distance(line[i - 1], line[i]));
  const total = km[km.length - 1];
  const samples = [];
  let i = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (i < line.length - 1 && Math.abs(km[i + 1] - target) <= Math.abs(km[i] - target)) i++;
    samples.push([km[i], line[i]]);
  }
  return samples;
}

// Heq pikat që nuk e ndryshojnë formën e vijës, që harta të ngarkohet më shpejt.
export function simplify(line, tolerance = 0.00005) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]];
  const dx = b[1] - a[1];
  const dy = b[0] - a[0];
  const size = Math.hypot(dx, dy);
  let max = 0;
  let index = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const x = line[i][1] - a[1];
    const y = line[i][0] - a[0];
    const d = size ? Math.abs(x * dy - y * dx) / size : Math.hypot(x, y);
    if (d > max) { max = d; index = i; }
  }
  if (max <= tolerance) return [a, b];
  return [...simplify(line.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(line.slice(index), tolerance)];
}

// Ngjitja totale në metra. Ndryshimet nën 10 m nuk i numërojmë, sepse janë gabime matjeje.
export function totalAscent(elevations) {
  let sum = 0;
  let base = elevations[0];
  for (const e of elevations) {
    if (e > base + 10) { sum += e - base; base = e; }
    else if (e < base) base = e;
  }
  return sum;
}
