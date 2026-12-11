# use bun (1.4.4) for building, same version as
# `packageManager`
ARG BUN_VERSION=1.4.4
FROM oven/bun:${BUN_VERSION} AS build

WORKDIR /app

# copy root package.json and lockfile
COPY bun.lock package.json bunfig.toml ./

# copy every package `package.json` to the working
# directory
COPY packages/desktop/package.json ./packages/desktop/
COPY packages/proxy/package.json ./packages/proxy/
COPY packages/server/package.json ./packages/server/
COPY packages/shared/package.json ./packages/shared/
COPY packages/ui/package.json ./packages/ui/
COPY packages/web/package.json ./packages/web/

COPY www/package.json ./www/

# `--ignore-scripts`: the root `prepare` script (husky) needs
# .git, which .dockerignore leaves out, and the server build
# needs no Electron binary download
RUN bun install --frozen-lockfile --ignore-scripts

COPY . .

RUN bunx turbo run build --filter=db-studio

# node for staging (same version as CI)
FROM node:24-bookworm-slim

WORKDIR /app

# copy from building stage
COPY --from=build /app/packages/server/package.json ./
COPY --from=build /app/packages/server/dist ./dist

# npm rejects the `workspace:*` devDependencies, and the
# runtime needs none of them
RUN npm pkg delete devDependencies && npm install --omit=dev

# create a config directory and privialge the user node
RUN mkdir -p /home/node/config && chown -R node:node /home/node/config

# set the `DB_STUDIO_CONFIG_DIR`
ENV DB_STUDIO_CONFIG_DIR=/home/node/config
VOLUME ["/home/node/config"]

USER node

ENV HOST=0.0.0.0
ENV PORT=3333
ENV NODE_ENV=production

EXPOSE 3333

# healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3333)+'/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]

# run
CMD ["node", "dist/index.js", "--no-open"]
