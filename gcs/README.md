# FSP Game Controller Services

## Installation 

```
$ npm install
```

## Running the app

```bash
# development 
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Test 

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Hash

```bash
# Write in the 'build-output-hashes' the output hashes
$ npm run log-output-hashes

# Compares the output hashes between the latest ones and the ones created at build
$ npm run compare-output-hashes

# It will build the app and generate the source hashes and output hashes
$ npm run build
```

## Environment variables

- **GCS_ENDPOINT**

  - **Description:** The endpoint on which the gRPC server runs.
  - **Example value:** - `127.0.0.1:3017`

- **GAME_MATH_ENDPOINT**

  #### Option 1 - fsp-math-engine:

  - **Description:** Math service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-math-engine
  - **Example value:** - `127.0.0.1:3013`

  #### Option 2 - fsp-game-math-mock:

  - **Description:** Math service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-game-math-mock
  - **Example value:** - `127.0.0.1:3012`

  #### Option 3 - fsp-ggn-compatibility-layer:

  - **Description:** Math service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-ggn-compatibility-layer
  - **Example value:** - `127.0.0.1:9090`

- **STATE_ENDPOINT**

  - **Description:** Game State Manager service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-game-state-manager
  - **Example value:** - `127.0.0.1:3021`

- **SESSION_ENDPOINT**

  - **Description:** Game Session Manager service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-game-session-manager
  - **Example value:** - `127.0.0.1:3035`

- **WAGERING_ENDPOINT**

  - **Description:** Demo Casino service endpoint
  - **Service repository:**: https://github.com/Flutter-Global/fsp-demo-casino
  - **Example value:** - `127.0.0.1:3050`


- **IS_JACKPOT_GAME**

  - **Description:** Flag to enable or disable jackpot features in the game. If set to `true`, the game will integrate with the Jackpot Engine to provide jackpot functionalities. If set to `false`, all jackpot-related features will be disabled.
  - **Example value:** - `true`

- **JACKPOT_ENGINE_ENDPOINT**

  - **Description:** Jackpot Engine endpoint. **Mandatory only if** the IS_JACKPOT_ENABLED variable is set to true. If the jackpot engine is enabled, make sure to set the correct endpoint for the jackpot engine service.
  - **Service repository:**: https://github.com/Flutter-Global/fsp-jackpot-engine
  - **Example value:** - `127.0.0.1:3072`

- **GAME_VERSION**

  - **Description:** The version of the game running along with the GCS
  - **Example value:** - `1.20.6`

- **GAME_TYPE**

  - **Description:** The type of the game used for the machine
  - **Example value:** - `high-low`

- **ENV**

  - **Description:** Server environment
  - **Example value:** - `local`

- **SERVICE_NAME**

  - **Description:** The name of the service
  - **Example value:** - `gcs`

- **LOG_LEVEL**

    - **Description**: The log level of the project.
    - **Example Value**: `info`
    - **Example Values**: `info`, `trace`, `debug`, `warn`, `error`, `fatal`

- **LOG_PRETTY_PRINT**

  - **Description**: Sets the logger configuration to print pretty logs.
  - **Example Value**: `true`


## Dependencies

This project depends on `fsp-math-engine`, `fsp-game-state-manager`, `fsp-game-session-manager`, `fsp-demo-casino`. Make sure you install and run all of the above microservices as well while running the `fsp-gcs` service.

## Documentation

The documentation is available at [fsp-docs](https://improved-adventure-1wpwwr5.pages.github.io/docs/game-controller-services/gcs-overview) and on [Confluence](https://confluence.pyrsoftware.ca/confluence/display/FS/GCS+-+Game+Controller+Service).

## Dependencies' versions

Currently, the state machine has been tested with these commit hashes of the other services:

- State Manager: `2b254c3eb59996ef893a3bb40215a83ecfdb90d8`
- Session Manager: `d719955ab776d4043a2e9bfbd23fd46a5d198407`
- Casino: `3ae51fd606af87c0f2545ccd6eb8f084f75eeeb1`
- Math Engine: `f73b241f408b8015a87e92be13a726de9f414a3c`
- GGN Compatibility Layer: `To be added`

You can use `git checkout <commit hash>` to switch to the version compatible with GCS.

We're doing our best to keep GCS updated and working with the latest versions of the services above, but make sure you open a new [Issue](https://github.com/Flutter-Global/fsp-gcs/issues) in case you need GCS working with a different version of the services above.

## GAME_MATH_ENDPOINT options

For this endpoint there are three available math services, one of them should be used.
