#!/bin/sh
set -eu

API_STAGE_RUN_ID=$(node -e "process.stdout.write(require('node:crypto').randomUUID())")
API_STAGE_ADMIN_EMAIL="api-${API_STAGE_RUN_ID}@evitest.test"
API_STAGE_ADMIN_PASSWORD=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
API_STAGE_DB_PASSWORD=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
API_STAGE_DATA_KEY=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")
export API_STAGE_RUN_ID API_STAGE_ADMIN_EMAIL API_STAGE_ADMIN_PASSWORD API_STAGE_DB_PASSWORD API_STAGE_DATA_KEY

compose() {
  docker compose -p "evitest-api-${API_STAGE_RUN_ID}" -f tests/compose-api.yaml "$@"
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

compose run --build --rm api-tests
