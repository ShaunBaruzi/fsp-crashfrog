ARG pull_from=docker.io
ARG base_image=node:22.22.0-alpine3.23
ARG fullPathImage=${pull_from}/${base_image}

FROM ${fullPathImage} AS build

WORKDIR /usr/app

ARG GITHUB_TOKEN
ENV NODE_AUTH_TOKEN=${GITHUB_TOKEN}

COPY package*.json ./
RUN echo "//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}" > ~/.npmrc
RUN npm ci
COPY . .
RUN npm run build

FROM ${fullPathImage} AS deploy
ARG env
ENV NODE_ENV=$env
ENV OTEL_SERVICE_NAME=fsp-gcs
WORKDIR /usr/app

COPY --from=build /usr/app/dist ./dist
COPY --from=build /usr/app/node_modules ./node_modules
COPY --from=build /usr/app/.critical_files /.critical_files
COPY --from=build /usr/app/build.txt ./
COPY --from=build /usr/app/node_modules/@flutter-global/fsp-core-common/dist/scripts/log-output-hashes.js ./
COPY --from=build /usr/app/node_modules/@flutter-global/fsp-core-common/dist/scripts/compare-hashes.js ./
RUN addgroup -g 2001 fsp && adduser -D -u 2000 -G fsp -s /sbin/nologin fsp && chown -R fsp:fsp /usr/app
USER fsp
CMD [ "node", "--require", "./node_modules/@flutter-global/fsp-opentelemetry-instrumentation-node/index.js", "dist/src/main" ]
