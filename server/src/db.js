// Lidhja me PostgreSQL. Adresa vjen nga .env, jo nga kodi.
import pg from 'pg';

// Datat (DATE) i kthejmë si tekst "2027-05-08", që të mos ndryshojnë sipas zonës kohore.
pg.types.setTypeParser(1082, (value) => value);
// Numrat NUMERIC dhe BIGINT i kthejmë si numra, jo si tekst.
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(20, Number);

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Ekzekuton një pyetje SQL. Vlerat kalojnë veç si $1, $2, që të mos ketë SQL injection.
export async function query(sql, values = []) {
  const result = await pool.query(sql, values);
  return result.rows;
}

// Nëse baza rindizet, lidhjet e lira prishen. Pa këtë rresht do të ndalej gjithë serveri.
pool.on('error', (error) => console.error('Lidhja me bazën u ndërpre:', error.message));

// Disa komanda SQL si një e tërë: ose ruhen të gjitha, ose asnjë.
// Funksioni work merr një query() që punon brenda transaksionit.
export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(async (sql, values = []) => (await client.query(sql, values)).rows);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
