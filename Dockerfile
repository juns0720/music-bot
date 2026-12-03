# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim

ENV NODE_ENV=production \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHON_PATH=/opt/venv/bin/python \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    FFMPEG_BIN=/usr/bin/ffmpeg \
    XDG_CACHE_HOME=/tmp/cache \
    HEALTH_PORT=8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg python3 python3-venv ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json requirements.txt ./
# FFMPEG_BIN makes ffmpeg-static reuse the installed system binary, including ARM.
# Keep optional packages: the platform's native DAVE implementation uses one.
RUN npm ci --omit=dev --no-audit --no-fund \
    && python3 -m venv /opt/venv \
    && /opt/venv/bin/python -m pip install --no-cache-dir -r requirements.txt

COPY src ./src
COPY scripts ./scripts
COPY test ./test
USER node
# Every image must pass offline tests; no Discord token is available during build.
RUN npm test && npm run check && npm run doctor

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "scripts/healthcheck.js"]
ENTRYPOINT ["/usr/bin/tini", "-g", "--"]
CMD ["node", "src/start.js"]
