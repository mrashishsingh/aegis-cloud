FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:stable-alpine
RUN apk upgrade --no-cache
COPY nginx.conf /etc/nginx/nginx.conf
# ECS task command can select this loopback config for co-located containers.
RUN sed -e '/resolver 127[.]0[.]0[.]11/d' -e 's/backend:5000/127.0.0.1:5000/g' /etc/nginx/nginx.conf > /etc/nginx/nginx.ecs.conf
COPY --from=build /app/dist/ /srv/site/
RUN mkdir -p /tmp \
    && chown nginx:nginx /tmp \
    && chmod 700 /tmp

USER nginx

VOLUME ["/tmp"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO- http://127.0.0.1:8080/ > /dev/null || exit 1
ENTRYPOINT ["nginx","-g","daemon off;"]
