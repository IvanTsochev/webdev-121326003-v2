// SQL for the club_organizers table.
const { isId } = require('./db');

// True when the user organises the club.
async function isOrganizer(db, userId, clubId) {
  if (!isId(userId) || !isId(clubId)) return false;
  return (await db.one('SELECT 1 FROM club_organizers WHERE user_id = $1 AND club_id = $2', [userId, clubId])) !== undefined;
}

// The clubs a user organises, by name.
function clubsOf(db, userId) {
  return db.query(
    `SELECT c.id, c.name
       FROM club_organizers o JOIN clubs c ON c.id = o.club_id
      WHERE o.user_id = $1
      ORDER BY c.name`,
    [userId],
  );
}

module.exports = { isOrganizer, clubsOf };
