# ReceiptRush web (Next.js) + Outbox Dispatcher in the same process (B14)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=Asia/Bangkok PORT=3430 \
    UPLOAD_DIR=/app/data/uploads
COPY --from=build /app ./
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data /app/.next
USER node
EXPOSE 3430
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3430"]
