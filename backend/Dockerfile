# Multi-stage production Dockerfile for GatePass NestJS API
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/

RUN npm ci --workspace=@gatepass/shared --workspace=@gatepass/api

COPY packages/shared packages/shared
COPY backend backend

RUN npm run build --workspace=@gatepass/shared \
  && npm run prisma:generate --workspace=@gatepass/api \
  && npm run build --workspace=@gatepass/api

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/packages/shared/package.json packages/shared/
COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/backend/package.json backend/
COPY --from=builder /app/backend/dist backend/dist
COPY --from=builder /app/backend/prisma backend/prisma
COPY --from=builder /app/node_modules node_modules

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD sh -c "wget -qO- http://127.0.0.1:${PORT:-4000}/api/v1/health || exit 1"

CMD ["node", "backend/dist/main.js"]
