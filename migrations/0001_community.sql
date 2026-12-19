-- Café checks: structured answers are public at once; the note waits for approval.
CREATE TABLE checks (
  id TEXT PRIMARY KEY,
  cafe TEXT NOT NULL,
  wifi TEXT,
  outlets TEXT,
  noise TEXT,
  calls TEXT,
  laptops TEXT,
  note TEXT,
  note_status TEXT NOT NULL DEFAULT 'pending',
  visitor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX checks_cafe ON checks (cafe, created_at);
CREATE INDEX checks_visitor ON checks (visitor, created_at);

-- Cafés people add. Public once approved.
CREATE TABLE added_cafes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  hood TEXT NOT NULL,
  lng REAL NOT NULL,
  lat REAL NOT NULL,
  site TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  visitor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX added_cafes_status ON added_cafes (status);
CREATE INDEX added_cafes_visitor ON added_cafes (visitor, created_at);

-- Problems people report. Approving a "closed" report hides the café.
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  cafe TEXT NOT NULL,
  kind TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  visitor TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX reports_status ON reports (status);
CREATE INDEX reports_visitor ON reports (visitor, created_at);
