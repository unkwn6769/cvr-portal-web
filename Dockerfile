# Stage 1: Build client SPA and server TypeScript
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY tsconfig.json tsconfig.client.json tsconfig.server.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src

ARG VITE_APP_NAME="CVR Portal"
ARG VITE_REPO_URL=""
ARG VITE_ENABLE_DEMO_ACCOUNT="false"
ENV VITE_APP_NAME=$VITE_APP_NAME
ENV VITE_REPO_URL=$VITE_REPO_URL
ENV VITE_ENABLE_DEMO_ACCOUNT=$VITE_ENABLE_DEMO_ACCOUNT

RUN npm run build

# Stage 2: Minimal production runtime
FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/public ./public
COPY landing ./landing

RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 3000) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/server/index.js"]
