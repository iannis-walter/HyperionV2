# Dockerfile du backend Hyperion (à la racine pour que Fly.io le détecte).
# Single-stage : on conserve l'intégralité du node_modules (racine + workspace)
# pour que la résolution des deps externes du bundle fonctionne au runtime.
FROM node:20-alpine
WORKDIR /app
ENV PORT=3001

# Outils de compilation pour les modules natifs (better-sqlite3) sur Alpine/musl.
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm install

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server

# esbuild bundle : @hyperion/shared est inliné ; les deps natives restent externes.
RUN npm run build --workspace apps/server

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
