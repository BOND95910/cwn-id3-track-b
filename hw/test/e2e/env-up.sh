#!/usr/bin/env bash
# TC-ENV-1 prep: the plan's start commands (with -p cwn-b-e2e), timed until GET /api/health = 200.
# Writes e2e/env-up.json; BUG_MODE etc. come from .env (copied from .env.example).
set -u
E2E=$(cd "$(dirname "$0")" && pwd)
cd "$E2E/../../app"
started=$(date -Is)
t0=$(date +%s)
cp .env.example .env
docker compose -p cwn-b-e2e up -d --build
code=000 body=
while :; do
  resp=$(curl -s -m 5 -w '\n%{http_code}' http://127.0.0.1:3430/api/health)
  code=${resp##*$'\n'} body=${resp%$'\n'*}
  [ "$code" = 200 ] && break
  [ $(( $(date +%s) - t0 )) -gt 660 ] && break
  sleep 1
done
secs=$(( $(date +%s) - t0 ))
printf '{"started":"%s","seconds":%d,"status":%s,"body":%s}\n' "$started" "$secs" "$code" "$(printf '%s' "$body" | python -c 'import json,sys;print(json.dumps(sys.stdin.read()))')" > "$E2E/env-up.json"
cat "$E2E/env-up.json"
