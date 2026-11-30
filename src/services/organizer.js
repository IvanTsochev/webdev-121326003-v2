// What an organizer may do with the events of their own club. Knows nothing about HTTP or MCP.
const events = require('../data/events');
const organizers = require('../data/organizers');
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

// The fields of a new event, cleaned up, or throws invalid_event for the first one that is wrong.
function validateEvent(input, now) {
  const title = requiredText(input.title, 'title');
  const startsAt = startInstant(input.startsAt, now);
  const place = requiredText(input.place, 'place');
  const { capacity } = input;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
    throw invalid(`The limit of places must be a whole number from 1 to ${MAX_CAPACITY}.`);
  }
  return { title, startsAt, place, capacity };
}

function createOrganizerService(db, { now = () => new Date() } = {}) {
  // Throws forbidden unless the user organises the club. An unknown club is nobody's club.
  function assertOrganizer(userId, clubId, message) {
    if (!Number.isInteger(clubId) || !organizers.isOrganizer(db, userId, clubId)) {
      throw new ServiceError('forbidden', message);
    }
  }

  // Adds an event to a club the user organises. Who may do it is checked before the data.
  function createEvent(userId, input) {
    const fields = input ?? {};
    assertOrganizer(userId, fields.clubId, 'You can only add events to a club you organise.');
    const clean = validateEvent(fields, now());
    const id = events.insert(db, { clubId: fields.clubId, ...clean });
    return toEvent(events.findById(db, id));
  }

  return { createEvent };
}

module.exports = { createOrganizerService };
