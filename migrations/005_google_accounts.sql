-- Sign in with Google (AC-8). The Google account id ("sub" in the id_token) a user is linked to,
-- NULL until that user's first Google sign-in. One Google account belongs to at most one user.
ALTER TABLE users ADD COLUMN google_id TEXT;

CREATE UNIQUE INDEX users_google_id ON users(google_id) WHERE google_id IS NOT NULL;
