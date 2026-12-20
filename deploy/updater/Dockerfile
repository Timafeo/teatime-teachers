FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/updater
COPY deploy/updater/index.ts /opt/updater/index.ts
ENV NODE_ENV=production
CMD ["node", "--experimental-strip-types", "/opt/updater/index.ts"]
