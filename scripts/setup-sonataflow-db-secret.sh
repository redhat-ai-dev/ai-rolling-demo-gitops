#!/usr/bin/env bash
set -euo pipefail

namespace="${1:?Usage: setup-sonataflow-db-secret.sh NAMESPACE RELEASE}"
release="${2:?Usage: setup-sonataflow-db-secret.sh NAMESPACE RELEASE}"
secret="${release}-sonataflow-db"
username=rolling_demo_sonataflow

existing="$(kubectl -n "$namespace" get secret "$secret" --ignore-not-found -o name)"
if [[ -n "$existing" ]]; then
  existing_user="$(kubectl -n "$namespace" get secret "$secret" -o jsonpath='{.data.username}')"
  existing_password="$(kubectl -n "$namespace" get secret "$secret" -o jsonpath='{.data.password}')"
  if [[ "$existing_user" != "$(printf '%s' "$username" | base64)" || -z "$existing_password" ]]; then
    printf 'Existing Secret %s has invalid SonataFlow credentials.\n' "$secret" >&2
    exit 1
  fi
  exit 0
fi

password="$(openssl rand -hex 32)"
kubectl -n "$namespace" create secret generic "$secret"   --from-file=username=<(printf '%s' "$username")   --from-file=password=<(printf '%s' "$password")   -o name
