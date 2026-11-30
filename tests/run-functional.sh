#!/bin/sh
set -eu

compose() {
  docker compose -p "evitest-functional-$$" -f tests/compose.yaml "$@"
}

cleanup() {
  status=$?
  trap - EXIT
  if [ "$status" -ne 0 ]; then
    compose logs api db || true
  fi
  compose down --rmi local || { [ "$status" -ne 0 ] || status=1; }
  exit "$status"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

compose run --build --rm tests
compose run --build --rm browser
