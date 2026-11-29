-- Slice 1: clubs, users, sessions, events and registrations.
-- Dates are ISO 8601 text in UTC, e.g. 2026-12-06T18:00:00Z.

CREATE TABLE clubs (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL
);

CREATE TABLE sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE events (
  id        INTEGER PRIMARY KEY,
  club_id   INTEGER NOT NULL REFERENCES clubs(id),
  title     TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  place     TEXT NOT NULL,
  capacity  INTEGER NOT NULL CHECK (capacity > 0)
);

CREATE INDEX events_starts_at ON events(starts_at);

CREATE TABLE registrations (
  id       INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (event_id, user_id)
);
