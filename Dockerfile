# Build the static app, then serve it with nginx (same pattern as the other
# services on the VPS: one folder, one docker compose, one port).
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# nginx renders templates/*.template with env vars at container start.
ENV OLLAMA_HOST=http://host.docker.internal:11434
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost/healthz || exit 1
