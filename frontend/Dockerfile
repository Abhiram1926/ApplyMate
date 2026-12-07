# ApplyMate web app: build the React app with Node, then serve the static files with nginx.
#
#   docker build -t applymate-web --build-arg VITE_API_BASE_URL=http://localhost:8000/api/v1 ./frontend
#
# VITE_API_BASE_URL is baked into the JavaScript at build time (Vite replaces it), so it must be
# the API address as seen from the user's BROWSER, not from inside Docker.

# ---------- stage 1: build ----------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_BASE_URL=http://localhost:8000/api/v1
ARG VITE_MAX_RESUME_MB=5
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_MAX_RESUME_MB=$VITE_MAX_RESUME_MB
RUN npm run build

# ---------- stage 2: serve ----------
# Only the built files end up in the final image: no Node, no source code, no node_modules.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://localhost/ || exit 1
