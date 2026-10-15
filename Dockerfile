FROM node:24.21.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:24.21.0-bookworm-slim
ENV NODE_ENV=production PORT=3100 HOSTNAME=0.0.0.0
WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --chmod=755 --from=build /app/src ./src
COPY --chmod=755 --from=build /app/drizzle ./drizzle
COPY --chmod=755 --from=build /app/scripts ./scripts
COPY --chmod=755 --from=build /app/.next ./.next
COPY --chmod=755 --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --chmod=755 scripts/validate-runtime.mjs ./scripts/validate-runtime.mjs
RUN mkdir -p /app/storage/media /app/storage/staging && chown -R node:node /app/storage
USER node
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3100/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh","-c","node scripts/validate-runtime.mjs && node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port 3100"]
