-- Slottens egna bilder (worker/konto.js). Filerna ligger i R2-hinken slottsregistret-bilder (bindningen IMAGES) som
-- <id>-l.jpg (högst 2000 px) och <id>-s.jpg (högst 800 px). Raden här visar vem som laddade upp bilden och vem som
-- intygade att slottet har rätt att använda den, och när.
-- status: ny (uppladdad, inte granskad), godkand (syns på sajten), gammal (togs bort från sidan, filen raderas efter några dagar)
CREATE TABLE IF NOT EXISTS images (
  id          TEXT PRIMARY KEY,
  castle      TEXT NOT NULL,
  user_id     TEXT NOT NULL REFERENCES users(id),
  w           INTEGER NOT NULL,
  h           INTEGER NOT NULL,
  bytes       INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'ny',
  rights_at   TEXT,
  rights_by   TEXT,
  created_at  TEXT NOT NULL,
  decided_at  TEXT
);
CREATE INDEX IF NOT EXISTS images_castle ON images(castle, status);
