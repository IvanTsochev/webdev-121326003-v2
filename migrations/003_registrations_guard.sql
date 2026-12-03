-- Slice 2: a member's sign-ups are looked up by user, and the database itself refuses
-- a sign-up once an event is full, even if the code above it has a bug.

CREATE INDEX registrations_user_id ON registrations(user_id);

-- Locks the event row first, so two sign-ups for the same event take turns here and cannot
-- both see the last free place. For an event id that does not exist the limit is NULL and the
-- trigger lets the row through: the foreign key refuses it instead.
CREATE FUNCTION registrations_capacity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  places INTEGER;
BEGIN
  SELECT capacity INTO places FROM events WHERE id = NEW.event_id FOR UPDATE;
  IF places IS NOT NULL
     AND (SELECT COUNT(*) FROM registrations WHERE event_id = NEW.event_id) >= places THEN
    RAISE EXCEPTION 'event full';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registrations_capacity
BEFORE INSERT ON registrations
FOR EACH ROW EXECUTE FUNCTION registrations_capacity();
