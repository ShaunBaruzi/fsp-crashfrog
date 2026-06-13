#!/bin/zsh
set -euo pipefail

route_files=(
  /Users/shaun.baruzi/Documents/GitHub/fsp-crashfrog/routing.env
)

merged_routing_env="$(mktemp)"
trap 'rm -f "$merged_routing_env"' EXIT

node --input-type=module - "${route_files[@]}" > "$merged_routing_env" <<'NODE'
import fs from 'node:fs';

const mergedRoutes = {};

for (const filePath of process.argv.slice(2)) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) {
    continue;
  }

  const separatorIndex = raw.indexOf('=');
  if (separatorIndex === -1) {
    throw new Error(`Invalid routing file: ${filePath}`);
  }

  const key = raw.slice(0, separatorIndex);
  const value = raw.slice(separatorIndex + 1);

  if (key !== 'FSP_CS_LOCAL_GCS_URLS') {
    throw new Error(`Unexpected routing key in ${filePath}: ${key}`);
  }

  Object.assign(mergedRoutes, JSON.parse(value));
}

process.stdout.write(`FSP_CS_LOCAL_GCS_URLS=${JSON.stringify(mergedRoutes)}\n`);
NODE

compose_args=(
  -f /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/compose.yml
  -f /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/compose.misc.yml
  -f /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/compose.vendor.yml
  -f /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/compose.games.yml
  -f /Users/shaun.baruzi/Documents/GitHub/fsp-crashfrog/docker-compose.crashfrog.yml
  --env-file /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/secrets.env
  --env-file /Users/shaun.baruzi/Documents/GitHub/fsp-platform-local/config.env
  --env-file "$merged_routing_env"
)

docker compose "${compose_args[@]}" \
  up -d crashfrog-math-engine crashfrog-fsp-gcs

docker compose "${compose_args[@]}" \
  up -d --force-recreate fsp-communication-service