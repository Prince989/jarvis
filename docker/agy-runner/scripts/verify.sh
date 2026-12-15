#!/usr/bin/env bash
set -euo pipefail

agy --version

usage_out="$(mktemp)"
usage_err="$(mktemp)"
trap 'rm -f "$usage_out" "$usage_err"' EXIT

set +e
agy usage --json >"$usage_out" 2>"$usage_err"
status=$?
set -e

if [ "$status" -eq 0 ] && jq -e . "$usage_out" >/dev/null; then
  cat "$usage_out"
  exit 0
fi

combined="$(cat "$usage_err" "$usage_out")"
if printf '%s\n' "$combined" | grep -Eiq 'auth|login|oauth|credential|unauthenticated|not logged|sign in|unauthorized'; then
  echo "agy is not authenticated. Run the one-time interactive Google OAuth login first:" >&2
  echo "  docker compose run --rm -it agy-runner agy" >&2
  exit 1
fi

echo "agy usage --json failed (exit ${status})." >&2
if [ -s "$usage_err" ]; then
  cat "$usage_err" >&2
fi
if [ -s "$usage_out" ]; then
  cat "$usage_out" >&2
fi
if [ "$status" -eq 0 ]; then
  exit 1
fi
exit "$status"
