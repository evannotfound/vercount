#!/bin/sh
set -eu

service=${1:-}
case "$service" in
  web|api|all) shift ;;
  *) echo "Usage: $0 <web|api|all> [kamal command...]" >&2; exit 2 ;;
esac

if [ "$#" -eq 0 ]; then
  set -- deploy
fi
if [ "$service" = "all" ] && [ "$1" != "deploy" ]; then
  echo "Use web or api for maintenance commands; all supports deploy only." >&2
  exit 2
fi

cd "$(dirname "$0")/.."
wrapper="$HOME/.local/lib/kamal-maintenance/deploy"
if [ ! -x "$wrapper" ]; then
  echo "Install the shared kamal-maintenance/deploy wrapper first (docs/deployment.md)." >&2
  exit 1
fi

run() (
  selected=$1
  shift
  # Never use a caller's stale origin in place of the committed reference.
  unset DEPLOY_HOST
  exec op run --env-file config/env/deploy.env -- \
    "$wrapper" "$@" --config-file "config/deploy.$selected.yml"
)

if [ "$service" = "all" ]; then
  run web "$@"
  run api "$@"
else
  run "$service" "$@"
fi
