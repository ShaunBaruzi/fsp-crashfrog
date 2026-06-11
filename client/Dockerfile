
ARG fullPathImage=docker.io/node:lts-alpine3.18

FROM ${fullPathImage} AS build
 
WORKDIR /usr/app

ARG GITHUB_TOKEN
ENV NODE_AUTH_TOKEN=${GITHUB_TOKEN}


COPY package*.json ./
COPY yarn*.json ./
RUN echo "//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}" > ~/.npmrc

RUN npm ci --ignore-scripts
COPY src ./src
COPY vite.config.ts .
COPY tsconfig.json .
COPY tsconfig.node.json .
COPY index.html .

CMD ["npm", "run", "build"]