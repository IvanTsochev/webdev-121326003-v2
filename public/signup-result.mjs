// What the screen says after pressing "Sign up". No DOM and no rules of its own: it calls the
// endpoint and turns the server's answer into one of four outcomes the page can show.
//
//   { kind: 'signed-up', text, freePlaces, registrationId }   201
//   { kind: 'refused', text }                                 our server said no (409, 404, 500…)
//   { kind: 'signed-out' }                                    401 from our server: the page goes to /login
//   { kind: 'unreachable', text }                             no answer from our server at all

export const UNREACHABLE = 'Could not reach the server, try again';
export const UNREADABLE = 'Something went wrong on our side. Try again in a moment.';

// A proxy in front of the app (the Codespaces port forwarder, Render) answers for it when it is
// down: with 502/503/504, or with its own HTML page and a 401. Every answer of our API is JSON.
//   502, 503, 504                 → our server was not reached
//   401 that is not JSON          → our server was not reached (the proxy's sign-in page)
//   401 that is JSON              → our server says: sign in again
//   anything else that is not JSON → something went wrong on our side (an error with no body)
const GATEWAY = new Set([502, 503, 504]);

// Reads one API answer: { kind: 'unreachable' | 'signed-out' | 'ok' | 'error', body }.
export async function readAnswer(res) {
  const isJson = /^application\/json\b/i.test(res.headers?.get?.('content-type') ?? '');
  if (GATEWAY.has(res.status)) return { kind: 'unreachable' };
  if (res.status === 401) return { kind: isJson ? 'signed-out' : 'unreachable' };
  if (res.status === 204) return { kind: 'ok', body: {} }; // done, and nothing to say: no body, no type
  if (!isJson) return { kind: 'error', body: {} };
  const body = await res.json().catch(() => ({}));
  return { kind: res.ok ? 'ok' : 'error', body };
}

export async function signUp(eventId, fetchFn = globalThis.fetch) {
  let res;
  try {
    res = await fetchFn(`/api/events/${encodeURIComponent(eventId)}/registrations`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // fetch rejects (TypeError) when there was no answer at all: server down, network gone.
    return { kind: 'unreachable', text: UNREACHABLE };
  }

  const answer = await readAnswer(res);
  if (answer.kind === 'unreachable') return { kind: 'unreachable', text: UNREACHABLE };
  if (answer.kind === 'signed-out') return { kind: 'signed-out' };
  if (answer.kind === 'ok') {
    return {
      kind: 'signed-up',
      text: answer.body.message,
      freePlaces: answer.body.freePlaces,
      registrationId: answer.body.registration?.id,
    };
  }
  return { kind: 'refused', text: answer.body.error || UNREADABLE };
}

// What the screen says after pressing "Cancel" on /my-events:
//   { kind: 'cancelled', text }   204
//   { kind: 'refused', text }     our server said no (403, 404, 500…)
//   { kind: 'signed-out' }        401 from our server: the page goes to /login
//   { kind: 'unreachable', text } no answer from our server at all
export const CANCELLED = 'Sign-up cancelled';

export async function cancelSignUp(registrationId, fetchFn = globalThis.fetch) {
  let res;
  try {
    res = await fetchFn(`/api/registrations/${encodeURIComponent(registrationId)}`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return { kind: 'unreachable', text: UNREACHABLE };
  }

  const answer = await readAnswer(res);
  if (answer.kind === 'unreachable') return { kind: 'unreachable', text: UNREACHABLE };
  if (answer.kind === 'signed-out') return { kind: 'signed-out' };
  if (answer.kind === 'ok') return { kind: 'cancelled', text: CANCELLED };
  return { kind: 'refused', text: answer.body.error || UNREADABLE };
}
