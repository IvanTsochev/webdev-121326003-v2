-- Slice 3: who organises which club. A club may have several organizers and a person may
-- organise several clubs. Anyone not listed here for a club is a member of that club.

CREATE TABLE club_organizers (
  club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (club_id, user_id)
);

-- "Which clubs do I organise" looks rows up by user.
CREATE INDEX club_organizers_user_id ON club_organizers(user_id);

-- Demo rows: Maria organises Chess Club, Georgi organises Robotics Club, Hiking Club has none.
INSERT INTO club_organizers (club_id, user_id) VALUES
  (1, 1),
  (2, 2);
