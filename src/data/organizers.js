// SQL for the club_organizers table.

// True when the user organises the club.
function isOrganizer(db, userId, clubId) {
  return db.prepare('SELECT 1 FROM club_organizers WHERE user_id = ? AND club_id = ?').get(userId, clubId) !== undefined;
}

module.exports = { isOrganizer };
