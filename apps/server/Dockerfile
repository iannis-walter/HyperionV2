# ---- Build ----
FROM node:20-alpine AS build
WORKDIR /app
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

# ---- Runtime ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server/dist ./apps/server/dist
EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
