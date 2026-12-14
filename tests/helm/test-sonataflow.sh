#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
chart="$repo_root/charts/rhdh"
rendered="$(mktemp)"
trap 'rm -f "$rendered"' EXIT

helm template rhdhai-rhdh-dev "$chart" --namespace rhdhai-development > "$rendered"
yq -o=json '.' "$rendered" | jq -es '
  ([.[] | select(.kind == "SonataFlowPlatform")] | length == 1) and
  (first(.[] | select(.kind == "SonataFlowPlatform")) |
   .metadata.name == "sonataflow-platform" and
   .metadata.annotations["argocd.argoproj.io/sync-wave"] == "2" and
   (.spec.services | keys == ["dataIndex", "jobService"]) and
   (all(.spec.services[];
      .enabled and
      .persistence.postgresql.secretRef == {
        name: "rhdhai-rhdh-dev-sonataflow-db", userKey: "username", passwordKey: "password"
      } and
      .persistence.postgresql.serviceRef == {
        name: "rhdhai-rhdh-dev-postgresql", namespace: "rhdhai-development", databaseName: "sonataflow"
      }))) and
  ([.[] | select(.kind == "NetworkPolicy" and (.metadata.name | startswith("rhdhai-rhdh-dev-sonataflow-"))) |
    .metadata.name] | sort == [
      "rhdhai-rhdh-dev-sonataflow-backstage-egress",
      "rhdhai-rhdh-dev-sonataflow-bootstrap-egress",
      "rhdhai-rhdh-dev-sonataflow-database-ingress",
      "rhdhai-rhdh-dev-sonataflow-services"
    ]) and
  ([.[] | select(.kind == "Job" and (.metadata.name | test("sonataflow-create-db|create-sf-db")))] |
   length == 1 and
   (.[0] |
    .metadata.name == "rhdhai-rhdh-dev-sonataflow-create-db" and
    .metadata.annotations["argocd.argoproj.io/hook"] == "Sync" and
    .metadata.annotations["argocd.argoproj.io/sync-wave"] == "1" and
    (.spec.template.spec.containers[0].env |
      any(.name == "PGPASSWORD" and .valueFrom.secretKeyRef.name == "rhdhai-rhdh-dev-postgresql") and
      any(.name == "SONATAFLOW_PASSWORD" and .valueFrom.secretKeyRef.name == "rhdhai-rhdh-dev-sonataflow-db")))) and
  (first(.[] | select(.kind == "Deployment" and .metadata.name == "rhdhai-rhdh-dev-backstage")) |
   .metadata.annotations["argocd.argoproj.io/sync-wave"] == "3") and
  (all(.[]; .kind != "Secret" or .metadata.name != "rhdhai-rhdh-dev-sonataflow-db"))
' >/dev/null

helm template rolling-demo "$chart" --namespace rolling-demo-ns   -f "$repo_root/ci/values-ci.yaml" > "$rendered"
yq -o=json '.' "$rendered" | jq -es '
  all(.[]; .kind != "SonataFlowPlatform" and (.metadata.name | contains("sonataflow") | not))
' >/dev/null

echo "SonataFlow uses the dedicated database and stays out of Kind"
