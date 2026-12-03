# The image Render builds and runs. One stage is enough: there is no build step and nothing to compile.
FROM node:22-alpine

# Production mode, and the dev-only packages (PGlite for the tests) are left out below.
ENV NODE_ENV=production
WORKDIR /app

# The package files first, so this layer stays cached while only the code changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# The code: src/, public/, migrations/ and mcp-server/. .dockerignore keeps the rest out.
COPY . .

# Render passes PORT; the app reads it (src/config.js) and falls back to 3000.
EXPOSE 3000

# Not root: the app needs to write nothing inside the container.
USER node

# The same command as npm start, without npm in between, so SIGTERM reaches node directly.
CMD ["node", "src/server.js"]
