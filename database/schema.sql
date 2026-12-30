-- Skema e bazës së të dhënave (PostgreSQL).
-- PK = çelësi primar, FK = çelësi i jashtëm (REFERENCES).

-- Katër zonat malore. Koordinatat tregojnë kufijtë e zonës, që ETL-ja të dijë cilës zonë i takon
-- një shteg. Dy zona mund të mbulohen në hartë, prandaj duhet të përputhet edhe shteti.
CREATE TABLE regions (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  country     TEXT NOT NULL CHECK (country IN ('XK', 'AL')),
  min_lat     NUMERIC(6,3) NOT NULL,
  max_lat     NUMERIC(6,3) NOT NULL,
  min_lon     NUMERIC(6,3) NOT NULL,
  max_lon     NUMERIC(6,3) NOT NULL,
  CHECK (min_lat < max_lat AND min_lon < max_lon)
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'guide', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trails (
  id                   SERIAL PRIMARY KEY,
  osm_id               TEXT NOT NULL UNIQUE,
  region_id            INTEGER NOT NULL REFERENCES regions(id),
  name                 TEXT NOT NULL,
  length_km            NUMERIC(5,1) NOT NULL CHECK (length_km > 0),
  ascent_m             INTEGER NOT NULL CHECK (ascent_m >= 0),
  max_elevation_m      INTEGER NOT NULL,
  duration_min         INTEGER NOT NULL CHECK (duration_min > 0),
  -- difficulty vjen nga OpenStreetMap; NULL do të thotë "pa vlerësim"
  difficulty           TEXT CHECK (difficulty IN ('easy', 'medium', 'hard', 'alpine')),
  -- predicted_difficulty vjen nga modeli ML, vetëm për shtigjet pa vlerësim
  predicted_difficulty TEXT CHECK (predicted_difficulty IN ('easy', 'medium', 'hard', 'alpine')),
  geometry             JSONB NOT NULL,   -- vijat për hartën: [[[lat, lon], ...], ...]
  profile              JSONB NOT NULL,   -- profili: [[km, lartësia], ...]
  -- FALSE: ETL-ja nuk e pranon më, por ka ecje ose e ka ruajtur dikush, prandaj nuk fshihet
  active               BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Shtigjet e ruajtura: lidhje shumë-me-shumë mes users dhe trails.
CREATE TABLE saved_trails (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trail_id   INTEGER NOT NULL REFERENCES trails(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, trail_id)
);

CREATE TABLE hikes (
  id         SERIAL PRIMARY KEY,
  trail_id   INTEGER NOT NULL REFERENCES trails(id),
  guide_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hike_date  DATE NOT NULL,
  capacity   INTEGER NOT NULL CHECK (capacity BETWEEN 2 AND 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Regjistrimet në ecje. PK e dyfishtë ndalon regjistrimin dy herë.
CREATE TABLE registrations (
  hike_id    INTEGER NOT NULL REFERENCES hikes(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (hike_id, user_id)
);

-- Njoftimet i shkruan consumer-i i Kafka-s.
CREATE TABLE notifications (
  id         SERIAL PRIMARY KEY,
  event_id   UUID NOT NULL,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)             -- i njëjti event nuk ruhet dy herë
);

-- Statistikat i llogarit Spark (spark/stats.sql).
CREATE TABLE trail_stats (
  region       TEXT NOT NULL,
  difficulty   TEXT NOT NULL,
  trail_count  BIGINT NOT NULL,
  total_km     DOUBLE PRECISION NOT NULL,
  avg_ascent_m DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (region, difficulty)
);

-- Raporti i çdo ekzekutimi të ETL-së.
CREATE TABLE etl_runs (
  id         SERIAL PRIMARY KEY,
  source     TEXT NOT NULL,
  fetched    INTEGER NOT NULL,
  rejected   JSONB NOT NULL,             -- sa u refuzuan, sipas arsyes
  saved      INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rezultati i çdo trajnimi të modelit.
CREATE TABLE ml_runs (
  id            SERIAL PRIMARY KEY,
  k             INTEGER NOT NULL,
  trained_on    INTEGER NOT NULL,
  accuracy      NUMERIC(4,3) NOT NULL,
  baseline      NUMERIC(4,3) NOT NULL,   -- saktësia nëse gjithmonë themi klasën më të shpeshtë
  predicted     INTEGER NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indekset: për kolonat që përdoren te filtrat dhe te lidhjet.
CREATE INDEX idx_trails_region_difficulty ON trails (region_id, difficulty);
CREATE INDEX idx_trails_length ON trails (length_km);
CREATE INDEX idx_hikes_date ON hikes (hike_date);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
