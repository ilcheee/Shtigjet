// Emrat e shtigjeve. Faqja është shqip, prandaj çdo emër del shqip ose shtegu nuk pranohet.

const SLAVIC = /[\p{Script=Cyrillic}čćžšđ]/iu;
const ENGLISH = /\b(trail|route|path|peak|stage|bridge|waterfall|spring|camping|pass|mt|to|the|north|south|west|east|red|blue)\b/i;

// table vjen nga data/names.json: { "emri në OpenStreetMap": "emri shqip" }, ose null për emrat sllavë
// që nuk dallohen nga shkronjat. Kthen { name } ose { reason } kur shtegu refuzohet.
export function albanianName(tags = {}, table = {}) {
  if (tags['name:sq']?.trim()) return { name: tags['name:sq'].trim() };
  const original = tags.name?.trim();
  if (!original) return { name: null }; // pa emër: vendos clean.js
  if (table[original]) return { name: table[original] };
  if (table[original] === null || SLAVIC.test(original)) return { reason: 'emer_sllav' };
  // Emër i ri anglisht: nuk e përkthejmë vetë, pret derisa të shtohet në tabelë.
  if (ENGLISH.test(original)) return { reason: 'emer_pa_perkthim' };
  return { name: original };
}
