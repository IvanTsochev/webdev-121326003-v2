// SQL for the club_organizers table.

// True when the user organises the club.
function isOrganizer(db, userId, clubId) {
  return db.prepare('SELECT 1 FROM club_organizers WHERE user_id = ? AND club_id = ?').get(userId, clubId) !== undefined;
}

// The clubs a user organises, by name.
function clubsOf(db, userId) {
  return db.prepare(
    `SELECT c.id, c.name
       FROM club_organizers o JOIN clubs c ON c.id = o.club_id
      WHERE o.user_id = ?
      ORDER BY c.name`,
  ).all(userId).map((r) => ({ id: r.id, name: r.name }));
}

module.exports = { isOrganizer, clubsOf };
