FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps ./apps
COPY packages ./packages
RUN npm ci
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build --workspace @teatime/web
RUN mkdir -p /out/lan && cp -a apps/web/.next /out/lan/.next && cp -a apps/web/public /out/lan/public
RUN rm -rf apps/web/.next
ENV TEATIME_BASE_PATH=/__ttshare__
RUN npm run build --workspace @teatime/web
RUN mkdir -p /out/share && cp -a apps/web/.next /out/share/.next && cp -a apps/web/public /out/share/public

FROM postgres:17-bookworm

COPY --from=build /usr/local/bin/node /usr/local/bin/node
USER root

COPY --from=build /out/lan/.next/standalone /opt/teatime/web
COPY --from=build /out/lan/.next/static /opt/teatime/web/apps/web/.next/static
COPY --from=build /out/lan/public /opt/teatime/web/apps/web/public
COPY --from=build /out/share/.next/standalone /opt/teatime/web-share
COPY --from=build /out/share/.next/static /opt/teatime/web-share/apps/web/.next/static
COPY --from=build /out/share/public /opt/teatime/web-share/apps/web/public
COPY --from=build /app/apps/egress /opt/teatime/egress
COPY --from=build /app/node_modules/ws /opt/teatime/egress/node_modules/ws
COPY packages/db/sql /sql
COPY deploy/reporter /opt/teatime/reporter
COPY deploy/share /opt/teatime/share
COPY --from=build /app/node_modules/ws /opt/teatime/share/node_modules/ws
COPY --from=build /app/node_modules/postgres /opt/teatime/share/node_modules/postgres
COPY deploy/entrypoint.sh /entrypoint.sh
ARG TEATIME_GIT_SHA=unknown
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh && printf '%s' "$TEATIME_GIT_SHA" > /opt/teatime/version

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"
ENTRYPOINT ["/entrypoint.sh"]
