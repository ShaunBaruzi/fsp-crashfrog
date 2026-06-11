# CrashFrog Local Sandbox

This folder is a disconnected local-only clone of HiLo for publishing a second game into fsp-local without editing the tracked fsp-platform-local repository.

## Structure

- `client/` - cloned and renamed HiLo client
- `math/` - cloned HiLo math engine
- `seed/` - local-only seed and publish helper
- `docker-compose.crashfrog.yml` - local runtime override
- `routing.env` - generated package routing override for comms

## RTP Simulation

The math package includes an engine-only RTP harness for large Monte Carlo runs such as `500000` plays.

See:

- [math/README.md](math/README.md)

Quick example:

```sh
cd /Users/shaun.baruzi/GitHub/CrashFrog/math
npm run rtp:harness -- --plays=500000 --risk=all --cashout-at=1
```

## Prerequisites

1. `fsp-platform-local` dependencies and Docker stack are available.
2. `secrets.env` exists in `fsp-platform-local`.
3. Base platform services are up.

## Start CrashFrog Runtime

Run from anywhere:

```sh
docker compose \
  -f /Users/shaun.baruzi/GitHub/fsp-platform-local/compose.yml \
  -f /Users/shaun.baruzi/GitHub/fsp-platform-local/compose.misc.yml \
  -f /Users/shaun.baruzi/GitHub/fsp-platform-local/compose.vendor.yml \
  -f /Users/shaun.baruzi/GitHub/fsp-platform-local/compose.games.yml \
  -f /Users/shaun.baruzi/GitHub/CrashFrog/docker-compose.crashfrog.yml \
  --env-file /Users/shaun.baruzi/GitHub/fsp-platform-local/secrets.env \
  --env-file /Users/shaun.baruzi/GitHub/fsp-platform-local/config.env \
  --env-file /Users/shaun.baruzi/GitHub/CrashFrog/routing.env \
  up -d crashfrog-math-engine crashfrog-fsp-gcs fsp-communication-service
```

## Seed And Publish CrashFrog

```sh
cd /Users/shaun.baruzi/GitHub/CrashFrog/seed
npm install
npm run seed
```

That script will:

1. create or reuse the required GCM entities
2. create the CrashFrog game project/package/variant/run profile
3. seed game configuration engine data and Cassandra game configuration
4. build and publish client assets to `fsp-platform-local/cdn-assets/assets/<package-id>/web/`
5. update `routing.env` with the generated package id mapped to `crashfrog-fsp-gcs:3042`
6. recreate `fsp-communication-service`
7. write `seed/crashfrog-output.json` with the generated ids

## Notes

- The client Vite base is rewritten by replacing `__PACKAGE_ID__` with the generated package id.
- `routing.env` is local-only and safe to regenerate.
- Nothing in this folder is tied to the main git repo unless you explicitly initialize and connect a remote yourself.

## Create Another Variant

Run this from the CrashFrog template folder:

```sh
./create-variant.mjs --name "HiLoRed" --code hilored
```

Optional flags:

- `--bet-min 10 --bet-max 500 --bet-step 10 --bet-default 50` to set an editable bet range
- `--bet 50,100,200` to derive an editable range from example values
- `--gcs-port 3042` to pin the GCS port
- `--math-port 9093` to pin the math port
- `--dir /Users/shaun.baruzi/GitHub/HiLoRed` to choose the output path

Generated variants now default to editable range bets even if you do not pass any bet flags.

The generator will:

1. copy this working sandbox to a new sibling folder
2. rename the helper scripts and compose file to the new game code
3. reset the client base URL back to a package-id token
4. rewrite service names, absolute paths, ports, seed metadata, and client package name
5. prepare a fresh `routing.env` from `fsp-platform-local/config.env`
