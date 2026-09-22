# Runflare (Docker service): one container serving both the API and the built client, same origin,
# which the SameSite=strict refresh cookie requires. Runtime secrets come from the Runflare panel.
FROM node:22-slim

WORKDIR /app

# Manifests first so the dependency layer is cached across code-only deploys.
# --include=dev: the client build (vite, tsc) and the server runtime (tsx) are devDependencies.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --include=dev

COPY shared shared
COPY server server
COPY client client

# Baked into the client at build time. An empty VITE_APP_URL makes the client call the relative
# /api, which is correct because the same container serves the SPA and the API.
ARG VITE_APP_URL=""
ARG VITE_API_MODE=live
RUN VITE_APP_URL=$VITE_APP_URL VITE_API_MODE=$VITE_API_MODE npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
