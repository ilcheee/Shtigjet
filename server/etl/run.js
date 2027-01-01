// ETL-ja e plotë: merr (Extract), pastron dhe llogarit (Transform), ruan (Load).
import { pool, query } from '../src/db.js';
import { cleanTrails } from './clean.js';
import { fetchElevations, fetchTrails, readCountries, readJson } from './fetch.js';
import { measure, samplesOf } from './measure.js';
import { save } from './save.js';

const { source, elements } = await fetchTrails();
console.log(`1. U morën ${elements.length} elemente nga ${source}.`);

const regions = await query('SELECT * FROM regions');
const { trails, rejected } = cleanTrails(elements, {
  regions, countries: await readCountries(), names: await readJson('names.json'),
});
console.log(`2. Pas pastrimit mbetën ${trails.length} shtigje. Të refuzuara:`, rejected);

// Pa asnjë shteg të pranuar diçka është gabim te të dhënat. Ndalemi, që të mos i heqim të gjitha nga baza.
if (!trails.length) throw new Error('Nuk u pranua asnjë shteg. Baza mbetet si ishte.');

const samples = trails.map(samplesOf);
const elevations = await fetchElevations(samples.flat(2).map((s) => s[1]));
let start = 0;
const measured = trails.map((trail, i) => {
  const count = samples[i].flat().length;
  const result = measure(trail, samples[i], elevations.slice(start, start + count));
  start += count;
  return result;
});
console.log(`3. U llogaritën lartësitë për ${elevations.length} pika.`);

const { deleted, hidden } = await save(measured, { source, fetched: elements.length, rejected });
console.log(`4. U ruajtën ${measured.length} shtigje. Të vjetra: ${deleted} u fshinë, ${hidden} u fshehën.`);
await pool.end();
