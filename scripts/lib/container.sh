#!/usr/bin/env bash
# Sourced by the init-db scripts that run their database in a container.
# `ensure_container <name> <docker run args…>` starts the container <name>, creating it with
# `docker run -d --name <name> <args…>` when it does not exist. An existing container keeps the
# image and options it was created with; remove it to apply new ones.

source "$(dirname "${BASH_SOURCE[0]}")/orbstack.sh"

ensure_container() {
  local name="$1" log
  shift
  log="[$(basename "$0" .sh)]"

  if docker ps -a --format '{{.Names}}' | grep -qxF "${name}"; then
    if ! docker ps --format '{{.Names}}' | grep -qxF "${name}"; then
      echo "${log} starting existing container ${name}..."
      docker start "${name}" >/dev/null
    fi
  else
    echo "${log} creating container ${name}..."
    docker run -d --name "${name}" "$@" >/dev/null
  fi
}
