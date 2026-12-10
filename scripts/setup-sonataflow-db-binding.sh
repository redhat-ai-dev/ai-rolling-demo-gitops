#!/usr/bin/env bash
set -euo pipefail

namespace="${1:?Usage: setup-sonataflow-db-binding.sh NAMESPACE RELEASE [POSTGRES_SECRET]}"
release="${2:?Usage: setup-sonataflow-db-binding.sh NAMESPACE RELEASE [POSTGRES_SECRET]}"
postgres_secret="${3:-${release}-postgresql}"
binding="${release}-postgresql-svcbind-postgres"

password_b64="$(kubectl -n "$namespace" get secret "$postgres_secret"   -o jsonpath='{.data.postgres-password}')"
if [[ -z "$password_b64" ]]; then
  printf 'Secret %s is missing postgres-password in namespace %s.\n' "$postgres_secret" "$namespace" >&2
  exit 1
fi

# Preserve the type of bindings originally created by the PostgreSQL chart.
kubectl -n "$namespace" apply --server-side --field-manager=rolling-demo-sonataflow --force-conflicts -f - <<EOF_SECRET
apiVersion: v1
kind: Secret
metadata:
  name: $binding
type: servicebinding.io/postgresql
data:
  username: "cG9zdGdyZXM="
  password: "$password_b64"
EOF_SECRET
