ARG pull_from=docker.io
ARG base_image=node:20.10.0-alpine3.18
ARG fullPathImage=${pull_from}/${base_image}

FROM ${fullPathImage} AS build

WORKDIR /usr/app

ARG GITHUB_TOKEN
ENV NODE_AUTH_TOKEN=${GITHUB_TOKEN}

COPY package*.json ./
RUN echo "//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}" > ~/.npmrc
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM ${fullPathImage} AS deploy
ARG env
ENV NODE_ENV=$env
WORKDIR /usr/app

COPY --from=build /usr/app/dist ./dist
COPY --from=build /usr/app/node_modules ./node_modules

CMD [ "node", "dist/main"]
