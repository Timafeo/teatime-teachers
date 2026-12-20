FROM node:22-bookworm-slim
WORKDIR /opt/updater
COPY deploy/updater/index.ts /opt/updater/index.ts
ENV NODE_ENV=production
CMD ["node", "--experimental-strip-types", "/opt/updater/index.ts"]
