-- Demo rows. Both accounts use the demo password from README.md; only its bcrypt hash is stored here.
-- Event dates are relative to the moment the migration runs, so the seed never goes stale.

INSERT INTO clubs (id, name) VALUES
  (1, 'Chess Club'),
  (2, 'Robotics Club'),
  (3, 'Hiking Club');

INSERT INTO users (id, email, password_hash, name) VALUES
  (1, 'maria@example.com', '$2b$10$fu51Fpv8RLMefronukkLnuc7JgZO.iZIuqnkQePzlj0iEUDO1WenK', 'Maria Petrova'),
  (2, 'georgi@example.com', '$2b$10$fu51Fpv8RLMefronukkLnuc7JgZO.iZIuqnkQePzlj0iEUDO1WenK', 'Georgi Ivanov');

INSERT INTO events (id, club_id, title, starts_at, place, capacity) VALUES
  (1, 1, 'Blitz tournament',          strftime('%Y-%m-%dT18:00:00Z', 'now', '+3 days'),  'Room 1234',     16),
  (2, 2, 'Line-follower workshop',    strftime('%Y-%m-%dT16:30:00Z', 'now', '+5 days'),  'Lab 2',          8),
  (3, 3, 'Vitosha day hike',          strftime('%Y-%m-%dT08:00:00Z', 'now', '+9 days'),  'Main entrance', 20),
  (4, 1, 'Endgame study evening',     strftime('%Y-%m-%dT18:00:00Z', 'now', '+14 days'), 'Room 1234',      2),
  (5, 2, 'Last month''s robot demo',  strftime('%Y-%m-%dT16:00:00Z', 'now', '-10 days'), 'Lab 2',         30);

INSERT INTO registrations (event_id, user_id) VALUES
  (1, 1),
  (1, 2),
  (2, 1),
  (4, 2);
