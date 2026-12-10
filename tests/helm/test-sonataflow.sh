#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
chart="$repo_root/charts/rhdh"
rendered="$(mktemp)"
trap 'rm -f "$rendered"' EXIT

helm template rolling-demo "$chart" --namespace rolling-demo-ns   --set redhat-developer-hub.postgresql.auth.existingSecret=rolling-demo-postgresql > "$rendered"

yq -o=json '.' "$rendered" | jq -es '
  ([.[] | select(.kind == "SonataFlowPlatform")] | length == 1) and
  (first(.[] | select(.kind == "SonataFlowPlatform")) |
   .metadata.name == "sonataflow-platform" and
   .metadata.annotations["argocd.argoproj.io/sync-wave"] == "2" and
   (.spec.services | keys == ["dataIndex", "jobService"]) and
   (all(.spec.services[];
      .enabled and
      .persistence.postgresql.secretRef == {
        name: "rolling-demo-sonataflow-db", userKey: "username", passwordKey: "password"
      } and
      .persistence.postgresql.serviceRef == {
        name: "rolling-demo-postgresql", namespace: "rolling-demo-ns", databaseName: "sonataflow"
      }))) and
  ([.[] | select(.kind == "NetworkPolicy" and (.metadata.name | startswith("rolling-demo-sonataflow-"))) |
    .metadata.name] | sort == [
      "rolling-demo-sonataflow-backstage-egress",
      "rolling-demo-sonataflow-bootstrap-egress",
      "rolling-demo-sonataflow-database-ingress",
      "rolling-demo-sonataflow-services"
    ]) and
  ([.[] | select(.kind == "Job" and (.metadata.name | test("sonataflow-create-db|create-sf-db")))] |
   length == 1 and
   (.[0] |
    .metadata.name == "rolling-demo-sonataflow-create-db" and
    .metadata.annotations["argocd.argoproj.io/hook"] == "Sync" and
    .metadata.annotations["argocd.argoproj.io/sync-wave"] == "1" and
    (.spec.template.spec.containers[0].env |
      any(.name == "PGPASSWORD" and .valueFrom.secretKeyRef.name == "rolling-demo-postgresql") and
      any(.name == "SONATAFLOW_PASSWORD" and .valueFrom.secretKeyRef.name == "rolling-demo-sonataflow-db")))) and
  (first(.[] | select(.kind == "Deployment" and .metadata.name == "rolling-demo-backstage")) |
   .metadata.annotations["argocd.argoproj.io/sync-wave"] == "3") and
  (all(.[]; .kind != "Secret" or .metadata.name != "rolling-demo-sonataflow-db"))
' >/dev/null

helm template rolling-demo "$chart" --namespace rolling-demo-ns   -f "$repo_root/ci/values-ci.yaml" > "$rendered"
yq -o=json '.' "$rendered" | jq -es '
  all(.[]; .kind != "SonataFlowPlatform" and (.metadata.name | contains("sonataflow") | not))
' >/dev/null

echo "SonataFlow uses the dedicated database and stays out of Kind"
