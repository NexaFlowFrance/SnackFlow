# SnackFlow : image de production
# Étape 1 : compilation du frontend (Vite) et du serveur (esbuild)
# Étape 2 : image d'exécution avec les seules dépendances de production

# --- Build --------------------------------------------------------------------
# Le résultat (JavaScript) est identique pour toutes les architectures : on compile
# nativement, sans émulation, même quand l'image finale vise arm64.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# --- Runtime ------------------------------------------------------------------
FROM node:22-bookworm-slim

# ImageMagick convertit les images uploadées (menus, logos) en WebP.
RUN apt-get update \
 && apt-get install -y --no-install-recommends imagemagick \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile && pnpm store prune

COPY --from=build /app/dist ./dist
COPY database ./database

RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

CMD ["node", "dist/index.js"]
