# syntax=docker/dockerfile:1
#
# Single parameterised Dockerfile shared by all three services.
# Pick the service to build with `--build-arg APP=producer|consumer|notification`.

# ───────────────────────── deps (cached) ─────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# ───────────────────────── builder ───────────────────────────────
FROM node:20-alpine AS builder
ARG APP
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build:${APP}

# ─────────────────── production dependencies ─────────────────────
FROM node:20-alpine AS prod-deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ───────────────────────── runner ────────────────────────────────
FROM node:20-alpine AS runner
ARG APP
ENV NODE_ENV=production
ENV APP=${APP}
WORKDIR /app

# Run as a non-root user.
RUN addgroup -S nodejs && adduser -S nodejs -G nodejs

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist/apps/${APP} ./dist/apps/${APP}
COPY package.json ./

USER nodejs

# `APP` is baked into the image; the bundled entrypoint is a single file.
CMD ["sh", "-c", "node dist/apps/${APP}/main.js"]
