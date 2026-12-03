// Every environment variable the app reads, in one place. .env.example lists the same ones.
//
// Required: DATABASE_URL. Without it the app cannot do anything, so it refuses to start.
// Optional: the Google sign-in (all three of GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and
// PUBLIC_BASE_URL, or none: without them the Google button says it is not set up), and the
// model key (without GEMINI_API_KEY the form says "Fill in the event yourself").

class ConfigError extends Error {
  constructor(missing) {
    super(`missing ${missing.join(', ')}: see .env.example`);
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
  return {
    port: Number(value(env, 'PORT')) || 3000,
    databaseUrl,
    google,
  };
}

module.exports = { loadConfig, ConfigError };
