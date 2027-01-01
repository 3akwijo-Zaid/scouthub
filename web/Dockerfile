# ── Dev stage (used by docker compose) ───────────────────────────────
FROM node:20-alpine AS dev
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev"]

# ── Build stage ──────────────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY . .
RUN npm run build

# ── Production stage: static files served by Nginx ───────────────────
FROM nginx:alpine AS prod
# Security updates published after the base image was built
RUN apk upgrade --no-cache
COPY --from=build /app/dist /usr/share/nginx/html
# BACKEND_URL and the DNS resolver are filled in when the container starts
ENV BACKEND_URL=http://backend:8080 NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
