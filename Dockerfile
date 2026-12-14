# Wolke – eigene Oberfläche für Nextcloud
FROM node:22-bookworm-slim

# ffmpeg erzeugt Vorschaubilder im Server-Reiter (optional: --build-arg MIT_FFMPEG=0 spart ~250 MB)
ARG MIT_FFMPEG=1
RUN if [ "$MIT_FFMPEG" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*; \
    fi

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .

# Sitzungen, Caches und optional config.json liegen im Volume /daten
ENV NODE_ENV=production \
    WOLKE_DATEN=/daten \
    WOLKE_HOST=0.0.0.0 \
    PORT=8777
RUN mkdir -p /daten && chown node:node /daten
USER node
VOLUME ["/daten"]
EXPOSE 8777

HEALTHCHECK --interval=60s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8777)+'/api/gesund').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
