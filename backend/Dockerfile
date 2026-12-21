FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js ./
COPY config/db.js config/redis.js config/walletCache.js ./config/
COPY routes/authRoutes.js ./routes/
COPY scripts/testAuth.js ./scripts/
ENV NODE_ENV=production
USER node
EXPOSE 5000
CMD ["node","server.js"]
