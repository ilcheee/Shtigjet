// Hapi 3 i ETL-së: ruajtja në bazë. Gjithçka në një transaksion: ose ruhen të gjitha, ose asnjë.
import { transaction } from '../src/db.js';

export async function save(trails, { source, fetched, rejected }) {
  return transaction(async (q) => {
    for (const t of trails) {
      await q(
        `INSERT INTO trails (osm_id, region_id, name, length_km, ascent_m, max_elevation_m,
                             duration_min, difficulty, geometry, profile)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (osm_id) DO UPDATE SET
           region_id = EXCLUDED.region_id, name = EXCLUDED.name, length_km = EXCLUDED.length_km,
           ascent_m = EXCLUDED.ascent_m, max_elevation_m = EXCLUDED.max_elevation_m,
           duration_min = EXCLUDED.duration_min, difficulty = EXCLUDED.difficulty,
           geometry = EXCLUDED.geometry, profile = EXCLUDED.profile, active = TRUE, updated_at = now()`,
        [t.osmId, t.regionId, t.name, t.km.toFixed(1), t.ascent, t.maxElevation,
          t.duration, t.difficulty, JSON.stringify(t.geometry), JSON.stringify(t.profile)],
      );
    }

    // Shtigjet që nuk pranohen më: fshihen, përveç kur dikush i ka ruajtur ose kanë ecje.
    // Ato mbeten me active = FALSE: nuk dalin në listë, por ecjet dhe shtigjet e ruajtura punojnë.
    const accepted = trails.map((t) => t.osmId);
    const deleted = await q(
      `DELETE FROM trails t WHERE t.osm_id <> ALL($1)
         AND NOT EXISTS (SELECT 1 FROM hikes h WHERE h.trail_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM saved_trails s WHERE s.trail_id = t.id)
       RETURNING t.id`,
      [accepted],
    );
    const hidden = await q('UPDATE trails SET active = FALSE WHERE osm_id <> ALL($1) RETURNING id', [accepted]);

    await q('INSERT INTO etl_runs (source, fetched, rejected, saved) VALUES ($1, $2, $3, $4)',
      [source, fetched, rejected, trails.length]);
    return { deleted: deleted.length, hidden: hidden.length };
  });
}
