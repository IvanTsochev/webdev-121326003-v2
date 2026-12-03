// The project's MCP server over stdio: one JSON-RPC message per line in, one per line out.
// stdout carries the protocol and nothing else; anything for a person goes to stderr.
//
// The club tools call the same service functions the HTTP routes call, so the same rules apply,
// and they act as the user behind MCP_TOKEN (a session token, the value of the `sid` cookie).
// This file has no SQL and never touches src/data/ except to open the database.
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');
const { ServiceError } = require('../src/services/errors');

// The data the Exercise 1 tools read, once when the server starts.
const lectures = JSON.parse(fs.readFileSync(path.join(__dirname, 'lectures.json'), 'utf8'));
const clubs = JSON.parse(fs.readFileSync(path.join(__dirname, 'clubs.json'), 'utf8'));

const SIGN_IN_FIRST = 'Sign in first: MCP_TOKEN is missing or has expired. Sign in to the app and use the value of its sid cookie.';
const NO_DATABASE = 'The club database could not be opened, so this tool cannot run.';
const WENT_WRONG = 'Something went wrong on the server. Try again in a moment.';
const ID_NEEDED = 'Give the event id as a whole number, for example 3. list_upcoming_events shows the ids.';

const sofiaTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Sofia', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

// A tool result: one text part, and whether the tool failed.
function textResult(id, text, isError) {
  return { jsonrpc: '2.0', id: id, result: { content: [{ type: 'text', text: text }], isError: isError } };
}

// One event as one line a model can read and quote.
function eventLine(e) {
  return `#${e.id} ${e.title} (${e.club.name}): ${sofiaTime.format(new Date(e.startsAt))} Sofia time [${e.startsAt}], `
    + `${e.place}; ${e.freePlaces} of ${e.capacity} places free`;
}

// The tools this server offers. The description is what the model reads to choose.
const tools = [
  {
    name: 'find_lecture',
    description: 'Return the title and topics of one course lecture by its number, 1 to 12. Use it when asked what a lecture covers. Returns one line of text.',
    inputSchema: {
      type: 'object',
      properties: { number: { type: 'integer', description: 'Lecture number, 1 to 12' } },
      required: ['number'],
    },
  },
  {
    name: 'list_clubs',
    description: 'List every university club with its meeting day and place. Use it when asked which clubs exist or when a club meets. Returns one line of text.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_upcoming_events',
    description: 'Lists the upcoming events of all clubs with id, date, place and free places, soonest first. Use it when asked what is on or what one can sign up for. Returns one line per event.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'find_event',
    description: 'Returns one club event by its id: club, title, date, place, limit and free places. Use it before signing up, to check an event. Returns one line of text.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'integer', description: 'Event id, as list_upcoming_events shows it' } },
      required: ['id'],
    },
  },
  {
    name: 'sign_up_for_event',
    description: 'Signs the current user up for a club event by its id. Refuses with "This event is full" when no places are left and with "You are already signed up" for a second sign-up.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'integer', description: 'Event id, as list_upcoming_events shows it' } },
      required: ['id'],
    },
  },
  {
    name: 'list_registrations',
    description: 'Lists the names of the members signed up for one event of a club the current user organises. Use it when an organizer asks who is coming. Refuses for an event of another club. Returns one name per line.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'integer', description: 'Event id, as list_upcoming_events shows it' } },
      required: ['id'],
    },
  },
];

// The club tools: each one is a service call and a sentence. `user` is the signed-in user.
const clubTools = {
  async list_upcoming_events({ events }) {
    const list = await events.listUpcoming();
    return list.length ? list.map(eventLine).join('\n') : 'There are no upcoming events.';
  },
  async find_event({ events }, user, args) {
    return eventLine(await events.getEvent(args.id));
  },
  async sign_up_for_event({ registrations }, user, args) {
    const { freePlaces } = await registrations.signUp(user.id, args.id);
    return `You are signed up for event #${args.id}. ${freePlaces} place(s) left.`;
  },
  async list_registrations({ organizer }, user, args) {
    const names = (await organizer.listRegistrations(user.id, args.id)).map((r) => r.name);
    return names.length ? names.join('\n') : 'Nobody has signed up for this event yet.';
  },
};
const NEEDS_ID = new Set(['find_event', 'sign_up_for_event', 'list_registrations']);

// Builds the message handler.
//   services: { events, registrations, organizer } from src/services/, or null when the database could not be opened
//   currentUser: async () => the user behind MCP_TOKEN, or null; asked on every call, so an expired session stops working
// The handler is async: every reply is a promise.
function createHandler({ services, currentUser, log = (line) => console.error(line) }) {
  async function callClubTool(id, name, args) {
    if (!services) return textResult(id, NO_DATABASE, true);
    try {
      const user = await currentUser();
      if (!user) return textResult(id, SIGN_IN_FIRST, true);
      if (NEEDS_ID.has(name) && !Number.isInteger(args.id)) return textResult(id, ID_NEEDED, true);
      return textResult(id, await clubTools[name](services, user, args), false);
    } catch (err) {
      // A rule said no: the model reads the same sentence the browser shows.
      if (err instanceof ServiceError) return textResult(id, err.message, true);
      log(`tool ${name} failed: ${err.message}`);
      return textResult(id, WENT_WRONG, true);
    }
  }

  // Decide what to answer. Return the reply, or null to answer nothing.
  return async function handle(msg) {
    if (msg.method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: msg.params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'club-organiser', version: '0.2.0' },
        },
      };
    }
    if (msg.method === 'notifications/initialized') {
      return null; // a notification: it has no id and gets no reply
    }
    if (msg.method === 'tools/list') {
      return { jsonrpc: '2.0', id: msg.id, result: { tools: tools } };
    }
    if (msg.method === 'tools/call') {
      const name = msg.params.name;
      const args = msg.params.arguments || {};
      if (name === 'find_lecture') {
        const lecture = lectures.find((l) => l.number === args.number);
        if (!lecture) {
          // The tool ran and failed: a normal result the model can read, marked isError.
          return textResult(msg.id, 'There is no lecture ' + args.number + '. The course has lectures 1 to 12.', true);
        }
        return textResult(msg.id, 'Lecture ' + lecture.number + ': ' + lecture.title + '. Topics: ' + lecture.topics, false);
      }
      if (name === 'list_clubs') {
        return textResult(msg.id, clubs.map((c) => c.name + ' (' + c.day + ', ' + c.place + ')').join('; '), false);
      }
      if (Object.hasOwn(clubTools, name)) return callClubTool(msg.id, name, args);
      // A tool we never offered: the message itself is wrong, so it is a protocol error.
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32602, message: 'Unknown tool: ' + name } };
    }
    if (msg.id !== undefined) {
      // Any other request we do not know.
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Unknown method: ' + msg.method } };
    }
    return null;
  };
}

// Opens the database and the services the HTTP app uses. Prints nothing on stdout.
// The web app applies the migrations; this server only reads and writes through the services.
function openServices() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const { openDatabase } = require('../src/data/db');
  const { createAuthService } = require('../src/services/auth');
  const { createEventsService } = require('../src/services/events');
  const { createRegistrationsService } = require('../src/services/registrations');
  const { createOrganizerService } = require('../src/services/organizer');
  const db = openDatabase();
  const auth = createAuthService(db);
  return {
    services: {
      events: createEventsService(db),
      registrations: createRegistrationsService(db),
      organizer: createOrganizerService(db),
    },
    currentUser: () => auth.userForSession(process.env.MCP_TOKEN),
  };
}

function main() {
  let opened = { services: null, currentUser: () => null };
  try {
    opened = openServices();
  } catch (err) {
    console.error('The database could not be opened: ' + err.message);
  }
  if (!process.env.MCP_TOKEN) console.error('MCP_TOKEN is not set: the club tools will answer "Sign in first".');

  const handle = createHandler(opened);
  const lines = readline.createInterface({ input: process.stdin });
  // One message at a time, in the order they came, even though a tool call waits for the database.
  let queue = Promise.resolve();
  lines.on('line', (line) => {
    console.error('got: ' + line);
    queue = queue.then(async () => {
      const reply = await handle(JSON.parse(line));
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
    }).catch((err) => console.error('could not answer: ' + err.message));
  });
}

if (require.main === module) main();

module.exports = { createHandler, tools };
