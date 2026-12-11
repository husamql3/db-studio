#!/usr/bin/env bash
# Sourced by the init-db scripts that seed a local database.

# Sets DATABASE_URL in the root .env to $1, replacing the line that has one or adding it, so the
# server opens the database just seeded.
write_database_url() {
  local env_file content
  env_file="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/.env"
  touch "${env_file}"
  content="$(URL="$1" awk '
    /^DATABASE_URL=/ { print "DATABASE_URL=" ENVIRON["URL"]; found = 1; next }
    { print }
    END { if (!found) print "DATABASE_URL=" ENVIRON["URL"] }
  ' "${env_file}")"
  printf '%s\n' "${content}" > "${env_file}"
}
