# Dockerfile de production pour RAEL (Desktop / Serveur Node) — (non exécuté localement)
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
WORKDIR /app/apps/desktop
RUN npm install && npm run build

FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache git bash curl python3 py3-pip zip unzip
COPY --from=builder /app/apps/server /app/apps/server
COPY --from=builder /app/apps/desktop/dist /app/apps/desktop/dist
COPY --from=builder /app/package*.json ./
RUN npm install --omit=dev

ENV PORT=3001
ENV RAEL_ROOT=/data/rael
EXPOSE 3001

CMD ["node", "apps/server/src/server.ts"]
