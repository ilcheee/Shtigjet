-- Të dhënat fillestare: zonat dhe tre përdorues testues.
-- Shtigjet nuk janë këtu, sepse i sjell ETL-ja nga OpenStreetMap.

INSERT INTO regions (name, description, country, min_lat, max_lat, min_lon, max_lon) VALUES
  ('Rugova',         'Kanione, bjeshkë dhe Hajla, mbi qytetin e Pejës.', 'XK', 42.600, 42.850, 19.950, 20.320),
  ('Gjeravica',      'Maja e Gjeravicës, 2656 m, dhe liqenet rreth saj.', 'XK', 42.400, 42.600, 19.950, 20.320),
  ('Sharri',         'Kreshta të hapura mbi Prizren dhe Brezovicë.',     'XK', 41.850, 42.300, 20.550, 21.300),
  ('Alpet Shqiptare', 'Thethi, Valbona dhe malet rreth tyre.',           'AL', 42.250, 42.670, 19.550, 20.350);

-- Fjalëkalimi i të treve është Test1234! dhe ruhet i koduar me bcrypt.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO users (name, email, password_hash, role) VALUES
  ('Admin Testues',    'admin@example.com',    crypt('Test1234!', gen_salt('bf', 10)), 'admin'),
  ('Drejtues Testues', 'drejtues@example.com', crypt('Test1234!', gen_salt('bf', 10)), 'guide'),
  ('Vizitor Testues',  'vizitor@example.com',  crypt('Test1234!', gen_salt('bf', 10)), 'user');
