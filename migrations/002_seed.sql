-- Demo rows. Both accounts use the demo password from README.md; only its bcrypt hash is stored here.
-- Event dates are relative to the moment the migration runs, so the seed never goes stale:
-- midnight UTC today, plus the days and the hour, e.g. 18:00 UTC three days from now.

INSERT INTO clubs (id, name) VALUES
  (1, 'Chess Club'),
  (2, 'Robotics Club'),
  (3, 'Hiking Club');

INSERT INTO users (id, email, password_hash, name) VALUES
  (1, 'maria@example.com', '$2b$10$fu51Fpv8RLMefronukkLnuc7JgZO.iZIuqnkQePzlj0iEUDO1WenK', 'Maria Petrova'),
  (2, 'georgi@example.com', '$2b$10$fu51Fpv8RLMefronukkLnuc7JgZO.iZIuqnkQePzlj0iEUDO1WenK', 'Georgi Ivanov');

INSERT INTO events (id, club_id, title, starts_at, place, capacity) VALUES
  (1, 1, 'Blitz tournament',          (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '3 days 18 hours') AT TIME ZONE 'UTC',            'Room 1234',     16),
  (2, 2, 'Line-follower workshop',    (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '5 days 16 hours 30 minutes') AT TIME ZONE 'UTC', 'Lab 2',          8),
  (3, 3, 'Vitosha day hike',          (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '9 days 8 hours') AT TIME ZONE 'UTC',             'Main entrance', 20),
  (4, 1, 'Endgame study evening',     (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '14 days 18 hours') AT TIME ZONE 'UTC',           'Room 1234',      2),
  (5, 2, 'Last month''s robot demo',  (date_trunc('day', now() AT TIME ZONE 'UTC') - interval '10 days' + interval '16 hours') AT TIME ZONE 'UTC', 'Lab 2',     30);

INSERT INTO registrations (event_id, user_id) VALUES
  (1, 1),
  (1, 2),
  (2, 1),
  (4, 2);

-- The rows above were given their ids by hand, so each id counter starts after the largest one.
SELECT setval(pg_get_serial_sequence('clubs', 'id'), (SELECT MAX(id) FROM clubs));
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users));
SELECT setval(pg_get_serial_sequence('events', 'id'), (SELECT MAX(id) FROM events));
