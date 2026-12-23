FROM node:24-alpine3.24 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM alpine:3.24
RUN apk upgrade --no-cache \
    && apk add --no-cache libstdc++ libatomic ca-certificates \
    && addgroup -g 1000 node \
    && adduser -D -u 1000 -G node node
COPY --from=dependencies /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY server.js ./
COPY config/rds-ca.crt ./config/
COPY config/runtime.js config/db.js config/redis.js config/walletCache.js ./config/
COPY routes/authRoutes.js ./routes/
COPY scripts/testAuth.js ./scripts/
ENV NODE_ENV=production
USER node
RUN node -e "for (const name of ['express','pg','redis','rate-limit-redis','jsonwebtoken']) require(name)"
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
