// What an organizer may do with the events of their own club. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const organizers = require('../data/organizers');
const registrations = require('../data/registrations');
const { ServiceError } = require('./errors');
const { toEvent } = require('./events');

const MAX_TEXT = 120;
const MAX_CAPACITY = 1000;
// A date, a time and a time zone (Z or ±hh:mm), e.g. 2027-01-20T17:00:00Z or 2027-01-20T19:00+02:00.
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

const invalid = (message) => new ServiceError('invalid_event', message);

// Trimmed text of 1 to MAX_TEXT characters, or throws invalid_event.
function requiredText(value, what) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw invalid(`Enter the ${what}.`);
  if (text.length > MAX_TEXT) throw invalid(`The ${what} can be at most ${MAX_TEXT} characters.`);
  return text;
}

// The start as an ISO string in UTC, not before now, or throws invalid_event.
function startInstant(value, now) {
  const date = typeof value === 'string' && ISO_INSTANT.test(value) ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw invalid('Enter the date and time the event starts.');
  if (date < now) throw invalid('The event cannot start in the past.');
  return date.toISOString();
}

// A whole number of places from 1 to MAX_CAPACITY, or throws invalid_event.
function capacityValue(value) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_CAPACITY) {
    throw invalid(`The limit of places must be a whole number from 1 to ${MAX_CAPACITY}.`);
  }
  return value;
}

// The fields of a new event, cleaned up, or throws invalid_event for the first one that is wrong.
function validateEvent(input, now) {
  const title = requiredText(input.title, 'title');
  const startsAt = startInstant(input.startsAt, now);
  const place = requiredText(input.place, 'place');
  const capacity = capacityValue(input.capacity);
  return { title, startsAt, place, capacity };
}

// Only the fields an edit sends, cleaned up. The limit may not go below the members already signed up.
function validatePatch(patch, now, taken) {
  if ('clubId' in patch) throw invalid('The club of an event cannot be changed.');
  const clean = {};
  if ('title' in patch) clean.title = requiredText(patch.title, 'title');
  if ('startsAt' in patch) clean.startsAt = startInstant(patch.startsAt, now);
  if ('place' in patch) clean.place = requiredText(patch.place, 'place');
  if ('capacity' in patch) {
    clean.capacity = capacityValue(patch.capacity);
    if (clean.capacity < taken) {
      throw invalid(`The limit cannot be lower than the ${taken} members already signed up.`);
    }
  }
  if (Object.keys(clean).length === 0) throw invalid('Change at least one of the title, the start, the place or the limit.');
  return clean;
}

function createOrganizerService(db, { now = () => new Date() } = {}) {
  // Throws forbidden unless the user organises the club. An unknown club is nobody's club.
  // `handle` is the database or the transaction the caller is in.
  async function assertOrganizer(userId, clubId, message, handle = db) {
    if (!Number.isInteger(clubId) || !(await organizers.isOrganizer(handle, userId, clubId))) {
      throw new ServiceError('forbidden', message);
    }
  }

  // Adds an event to a club the user organises. Who may do it is checked before the data.
  async function createEvent(userId, input) {
    const fields = input ?? {};
    await assertOrganizer(userId, fields.clubId, 'You can only add events to a club you organise.');
    const clean = validateEvent(fields, now());
    const id = await events.insert(db, { clubId: fields.clubId, ...clean });
    return toEvent(await events.findById(db, id));
  }

  // The event, or throws not_found. Who may touch it is decided from this row, never from the request.
  async function existingEvent(eventId, handle = db, options = {}) {
    const row = await events.findById(handle, eventId, options);
    if (!row) throw new ServiceError('not_found', 'There is no such event.');
    return row;
  }

  // Changes an event of a club the user organises. Order: not_found, then forbidden, then
  // event_started, then invalid_event, so somebody else learns nothing. The event row stays locked
  // until the transaction ends, the same lock a sign-up takes, so a new limit is compared with the
  // members signed up at that moment and not a moment before (review R6).
  function updateEvent(userId, eventId, patch) {
    return db.transaction(async (tx) => {
      const row = await existingEvent(eventId, tx, { forUpdate: true });
      await assertOrganizer(userId, row.club_id, 'You can only edit events of a club you organise.', tx);
      // After the organizer check, so somebody else learns nothing from it (review R3).
      if (new Date(row.starts_at) <= now()) {
        throw new ServiceError('event_started', 'This event has already started, so it can no longer be changed.');
      }
      const clean = validatePatch(patch ?? {}, now(), row.taken);
      await events.update(tx, eventId, clean);
      return toEvent(await events.findById(tx, eventId));
    });
  }

  // Who signed up for an event of a club the user organises: id and name only.
  async function listRegistrations(userId, eventId) {
    const row = await existingEvent(eventId);
    await assertOrganizer(userId, row.club_id, 'You can only see sign-ups of a club you organise.');
    return registrations.listByEvent(db, eventId);
  }

  // The clubs the user organises; empty for a member.
  function clubsOf(userId) {
    return organizers.clubsOf(db, userId);
  }

  return { createEvent, updateEvent, listRegistrations, clubsOf };
}

// The same checks are used for a suggestion from the model, before anybody sees it.
module.exports = { createOrganizerService, fields: { requiredText, startInstant, capacityValue } };
