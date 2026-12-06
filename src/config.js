// Every environment variable the app reads, in one place. .env.example lists the same ones.
//
// Required: DATABASE_URL. Without it the app cannot do anything, so it refuses to start.
// Optional: the Google sign-in (all three of GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and
// PUBLIC_BASE_URL, or none: without them the Google button says it is not set up), and the
// model key (without GEMINI_API_KEY the form says "Fill in the event yourself"), and DEMO_PASSWORD
// (without it the demo accounts cannot sign in with a password, review R1).

const DEMO_PASSWORD_MIN = 12;
// The demo password the seed had. It is in git history, so it is refused as DEMO_PASSWORD.
const PUBLISHED_DEMO_PASSWORD = 'club-demo-2026';

class ConfigError extends Error {
  constructor(missing, message = `missing ${missing.join(', ')}: see .env.example`) {
    super(message);
    this.name = 'ConfigError';
    this.missing = missing;
  }
}

const value = (env, name) => (typeof env[name] === 'string' ? env[name].trim() : '');

// Returns the settings, or throws a ConfigError that names every missing variable.
function loadConfig(env) {
  const missing = [];
  const need = (name) => {
    if (!value(env, name)) missing.push(name);
    return value(env, name);
  };

  const databaseUrl = need('DATABASE_URL');

  // Half a Google setup is a mistake worth stopping for: one variable alone does nothing.
  let google = null;
  if (value(env, 'GOOGLE_CLIENT_ID') || value(env, 'GOOGLE_CLIENT_SECRET')) {
    google = {
      clientId: need('GOOGLE_CLIENT_ID'),
      clientSecret: need('GOOGLE_CLIENT_SECRET'),
      // Where Google sends the user back, with no trailing slash, e.g. https://webdev-121326003.onrender.com
      publicBaseUrl: need('PUBLIC_BASE_URL').replace(/\/+$/, ''),
    };
  }

  if (missing.length > 0) throw new ConfigError(missing);

  // The demo accounts organise clubs, so their password must be one nobody can guess (review R1).
  const demoPassword = value(env, 'DEMO_PASSWORD');
  if (demoPassword && demoPassword.length < DEMO_PASSWORD_MIN) {
    throw new ConfigError([], `DEMO_PASSWORD is shorter than ${DEMO_PASSWORD_MIN} characters: see .env.example`);
  }
  if (demoPassword === PUBLISHED_DEMO_PASSWORD) {
    throw new ConfigError([], 'DEMO_PASSWORD is the password published in git: choose your own, see .env.example');
  }
  return {
    port: Number(value(env, 'PORT')) || 3000,
    databaseUrl,
    google,
    // Only present when set, so a config without it reads exactly as before.
    ...(demoPassword ? { demoPassword } : {}),
  };
}

module.exports = { loadConfig, ConfigError };
