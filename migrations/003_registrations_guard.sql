-- Slice 2: a member's sign-ups are looked up by user, and the database itself refuses
-- a sign-up once an event is full, even if the code above it has a bug.

CREATE INDEX registrations_user_id ON registrations(user_id);

-- For an event id that does not exist the capacity is NULL, the comparison is NULL and the
-- trigger does nothing: the foreign key refuses that row instead.
CREATE TRIGGER registrations_capacity
BEFORE INSERT ON registrations
WHEN (SELECT COUNT(*) FROM registrations WHERE event_id = NEW.event_id)
  >= (SELECT capacity FROM events WHERE id = NEW.event_id)
BEGIN
  SELECT RAISE(ABORT, 'event full');
END;
