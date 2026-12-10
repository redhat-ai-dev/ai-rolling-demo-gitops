## Rolling demo setup

Here are the steps required to setup an instance of the rolling demo on your own:

### Pre-requisites

#### Cluster requirements

Three install paths are available depending on your cluster and RHOAI setup:

| Install command                                          | Minimum node type      | GPU nodes | RHOAI required           | Model Catalog |
| -------------------------------------------------------- | ---------------------- | --------- | ------------------------ | ------------- |
| `make install`                                           | `g5.2xlarge` or bigger | Yes       | Yes (installed by script) | Sidecar bridge |
| `make install-no-rhoai`                                  | Any OCP node           | No        | No                       | None          |
| `make install-kserve-catalog-bridge-rhoai-handled-separately` | Any OCP node           | No        | Yes (provisioned separately) | KServe connector plugin |

For `make install` (full stack), you need an [OpenShift cluster (version 4.19+)](https://docs.redhat.com/en/documentation/openshift_container_platform/4.20/html-single/web_console/index) with GPU-capable nodes (`g5.2xlarge` or bigger), and you must also clone the [odh-kubeflow-model-registry-setup](https://github.com/redhat-ai-dev/odh-kubeflow-model-registry-setup) repo locally.

For `make install-no-rhoai` (lightweight), any OCP 4.19+ cluster works — no GPU nodes, no RHOAI, and no `odh-kubeflow-model-registry-setup` repo is needed. Set `ODH_SETUP_DIR` to any non-empty placeholder value (e.g., `"n/a"`) in your `private-env` since the script validates it is set but will not use it when `SKIP_RHOAI_SETUP=true`.

For `make install-kserve-catalog-bridge-rhoai-handled-separately`, RHOAI (including KServe and the Kubeflow Model Registry) must already be provisioned on the cluster before running the install. This target connects RHDH to the existing RHOAI instance using the `kserve-kubeflow-connector` plugin instead of the legacy sidecar bridge. See the dedicated section below for details.

#### Orchestrator prerequisites for the 2.1 MCP tools

The OpenShift deployment exposes the Catalog, TechDocs, Scaffolder,
Orchestrator, Scorecard, and Kubernetes MCP tools. Before the first Argo CD
sync, install the cluster-wide [Orchestrator infrastructure chart (2.1.0)](https://redhat-developer.github.io/red-hat-developers-documentation-rhdh/release-2.1/configure_helm-chart-config-reference/)
and verify that OpenShift Serverless and OpenShift Serverless Logic are ready.
The rolling-demo chart creates the SonataFlow platform in the RHDH namespace.
Fresh installs populate its service binding from the rolling-demo PostgreSQL
secret.

For an existing Argo CD deployment, pause automatic sync while preparing the
upgrade. Use the application's release name and namespace to refresh the binding
from the existing database credential:

```bash
bash scripts/setup-sonataflow-db-binding.sh rolling-demo-ns rolling-demo
```

Pass the existing PostgreSQL secret name as the third argument if it differs
from `<release>-postgresql`. If the old chart supplied
`<release>-postgresql-svcbind-postgres`, remove the Argo CD tracking annotation and instance label from that Secret if present, while sync is paused. This hands ownership to
the installer so Argo CD does not prune the binding when the new chart stops
rendering it. Then sync the updated chart and resume automatic sync.

After sync, check that the Data Index and Jobs Service deployments in the RHDH
namespace are ready. With your deployment's MCP bearer token, open
`/api/mcp-actions/v1` and call `tools/list`. Expect 19 unprefixed actions.
Smoke-test the new backends with `list-workflows`, `list-metrics` and
`get-kubernetes-clusters`.

#### Dependencies

In order to be able to set everything up you need to have installed:

- [yq](https://github.com/mikefarah/yq)
- [cosign](https://docs.sigstore.dev/cosign/system_config/installation/)
- [oc](https://docs.redhat.com/en/documentation/openshift_container_platform/4.8/html/cli_tools/openshift-cli-oc)
- [kubectl](https://kubernetes.io/docs/reference/kubectl/)
- [argocd](https://argo-cd.readthedocs.io/en/stable/cli_installation/)
- [openssl](https://github.com/openssl/openssl)
- [envsubst](https://github.com/a8m/envsubst)

#### Setup the `private-env` file

- Create a file called `private-env` inside the [scripts/](../scripts/) directory and copy all the contents of the [scripts/env](../scripts/env) file there.

- Your `scripts/private-env` should look like:

```bash
# GitOps repo settings
# GITOPS_REPO_URL: the URL of the gitops repository. If you are working
# from a fork, set this to your fork's URL.
export GITOPS_REPO_URL="https://github.com/your-org/ai-rolling-demo-gitops.git"
# GITOPS_TARGET_REVISION: the git branch ArgoCD will track.
export GITOPS_TARGET_REVISION="dev"
# ODH_SETUP_DIR: the local path to the cloned odh-kubeflow-model-registry-setup repo.
export ODH_SETUP_DIR="/path/to/odh-kubeflow-model-registry-setup"
# RHDH_NAMESPACE: the namespace where RHDH and related resources are deployed.
export RHDH_NAMESPACE="rolling-demo-ns"
# ARGOCD_APP_NAME: the argoCD application name.
export ARGOCD_APP_NAME="rolling-demo"

# Github secrets
# For more information on how to setup your github app
# you can take a look here:
# https://github.com/redhat-ai-dev/ai-rhdh-installer/blob/main/docs/APP-SETUP.md
export GITHUB_APP_APP_ID="your-github-apps-app-id"
export GITOPS_GIT_TOKEN="your-github-token"
# GITOPS_GIT_ORG: the GitHub organization used for catalog discovery in RHDH.
export GITOPS_GIT_ORG="your-github-org-name"
export GITHUB_APP_CLIENT_ID="your-github-app-client-id"
export GITHUB_APP_CLIENT_SECRET="your-github-app-client-secret"
export GITHUB_APP_WEBHOOK_URL="your-github-app-webhook-url"
export GITHUB_APP_WEBHOOK_SECRET="your-github-app-webhook-secret"
export GITHUB_APP_PRIVATE_KEY="your-github-app-private-key"

# ArgoCD secrets
export ARGOCD_USER="your-user" # default value is "admin"
# NOTE: To be able to run all tests locally you'll need
# to export some dummy values for ARGOCD_PASSWORD, ARGOCD_HOSTNAME,
# ARGOCD_API_TOKEN.

# RHDH secrets
export BACKEND_SECRET="a-randomly-generated-string"
# RHDH_CLUSTER_ROUTER_BASE: the domain suffix of all OCP routes.
# This is used to derive the RHDH URL and is injected as an ArgoCD
# Helm parameter override for the clusterRouterBase chart value.
export RHDH_CLUSTER_ROUTER_BASE="apps.mycluster.openshift.com"

# RHDH Postgres Secrets - any valid password strings for these two env vars will do
export POSTGRESQL_POSTGRES_PASSWORD="your-preffered-postgres-pass"
export POSTGRESQL_USER_PASSWORD="your-preffered-user-pass"

# Quay.io secrets
# For more information on how to setup quay.io you check the doc
# here: https://github.com/redhat-ai-dev/ai-rhdh-installer/blob/main/docs/APP-SETUP.md#quay-setup
export QUAY_DOCKERCONFIGJSON="your-quay.io-dockerconfig.json"

# KeyCloak (RH SSO) secrets
# In this area you can point to an already existing keycloak instance.
#
# Hint:: As per RHDHPAI use case You could replace the values below with the ones in
# the Dev Instance: https://console-openshift-console.apps.rosa.redhat-ai-dev.m6no.p3.openshiftapps.com/
# Namespace: rolling-demo-ns and Secret: keycloak-secrets.
# Remember to Base64 Decode the values for the various environment variables stored in the `keycloak-secrets`.
export KEYCLOAK_CLIENT_ID="your-client-id"
export KEYCLOAK_CLIENT_SECRET="your-secret"
# KEYCLOAK_REALM: The realm you want to use for your deployment.
# Check more info for realms here: https://www.keycloak.org/docs/latest/server_admin/index.html#_configuring-realms
export KEYCLOAK_REALM="your-realm"
export KEYCLOAK_LOGIN_REALM=${KEYCLOAK_REALM}
export KEYCLOAK_METADATA_URL="https://your-keycloak-host/auth/realms/${KEYCLOAK_REALM}"
export KEYCLOAK_BASE_URL="https://your-keycloak-host/auth"

# Llama Stack secrets (for Lightspeed Core Service)
# Hint:: Per RHDHPAI case the Llama Stack tokens can be found in https://console-openshift-console.apps.rosa.redhat-ai-dev.m6no.p3.openshiftapps.com/
# Secret: llama-stack-secrets (keys are identical with the env var names below).
# Remember to Base64 Decode the values for the various environment variables stored in the `llama-stack-secrets`.
export VLLM_URL="https://meta-llama-31-8b-3scale-apicast-production.your-3scale-host:443/v1"
export VLLM_API_KEY="your-llama-stack-token"
# VALIDATION_PROVIDER: The LLM provider type - must be one of: vllm, ollama, openai
export VALIDATION_PROVIDER="vllm"
# VALIDATION_MODEL_NAME: The name of the model to use for validation
export VALIDATION_MODEL_NAME="llama-31-8b-version1"
# NOTEBOOKS_QUERY_PROVIDER_ID: The Llama Stack provider ID used to route notebook queries to the
# inference backend. Its set of values is similar to VALIDATION_PROVIDER.
export NOTEBOOKS_QUERY_PROVIDER_ID="vllm"
# NOTEBOOKS_QUERY_MODEL: The model identifier as exposed by Llama Stack. Note this may differ
# from the kserve deployment name or vLLM model path. It takes values similar to VALIDATION_MODEL_NAME.
export NOTEBOOKS_QUERY_MODEL="llama-31-8b-version1"

# Vertex AI (Gemini) — optional; these defaults are applied when left unset
export VERTEX_AI_PROJECT="passthrough"
export VERTEX_AI_LOCATION="global"
# VERTEX_AI_CREDENTIALS: contents of a GCP service account JSON key
export VERTEX_AI_CREDENTIALS=""

# Boost / OGX (AI Catalog agent chat)
# BOOST_OGX_URL: the URL of the OGX service backing the Boost agent chat.
export BOOST_OGX_URL="http://ogx-service:8321"
# BOOST_MODEL: the LLM model name used by Boost agents. Leave empty to use the OGX default.
export BOOST_MODEL=""

# Postgres secrets
export LIGHTSPEED_POSTGRES_PASSWORD="your-preffered-lightspeed-psql-password"
export LIGHTSPEED_POSTGRES_USER="your-preffered-lightspeed-psql-username"
export LIGHTSPEED_POSTGRES_DB="your-preffered-lightspeed-psql-dbname"
```

### Installation

After configuring your `scripts/private-env` file, run the setup from the repository root:

```bash
# Full install (GPU + RHOAI + Model Catalog)
make install

# Lightweight install — no GPU, no RHOAI, no Model Catalog Bridge
make install-no-rhoai

# RHOAI already provisioned — connect via kserve-kubeflow-connector plugin
make install-kserve-catalog-bridge-rhoai-handled-separately
```

#### Offline Knowledge Portal

OKP is enabled through `redhat-developer-hub.intelligentAssistant.okp.enabled` in `charts/rhdh/values.yaml`. The RHDH chart owns its Deployment, Service, Route, image, resources, and runtime settings. The rolling demo uses the chart's shipped OKP defaults, which may change when the chart dependency is updated.

The chart supplies `OKP_SERVICE_URL` to the Lightspeed Core container, including when Core mounts the existing `lightspeed-stack-config` ConfigMap. Do not add a manual URL in `intelligentAssistant.core.extraEnv`. On OpenShift, the chart derives the HTTPS endpoint from the release name, namespace, and `redhat-developer-hub.openshift.clusterRouterBase`.

Native OKP resources use `<release>-backstage-ia-okp`, replacing the former `<release>-lightspeed-okp` resources. The RHDH resources retain `<release>-backstage`. OKP uses the index included in its image and does not declare a PVC. The separate `custom-org-docs` BYOK initialization and retrieval configuration continue to use the shared Lightspeed data volume.

Kind disables native OKP in `ci/values-ci.yaml`; `scripts/ci-setup.sh` also removes OKP retrieval configuration for that environment. Before promoting `development` to `main`, validate the native endpoint, certificate trust, product-documentation retrieval, and BYOK retrieval on a test cluster. Record the resource replacement and any deployed storage overrides as part of that validation.

#### `make install-no-rhoai` — lightweight install for smaller clusters

`make install-no-rhoai` sets `SKIP_RHOAI_SETUP=true` and runs the same `setup.sh` entry point as the full install. It is the right choice when your cluster has no GPU nodes or you do not need the Model Catalog Bridge.

**What is skipped:**

- Node Feature Discovery (NFD) operator and instance
- NVIDIA GPU operator and ClusterPolicy
- ODH Kubeflow Model Registry setup (`setup-rhoai.sh`)
- Model Catalog RBAC (ServiceAccount, ClusterRole, ClusterRoleBinding, etc.) in the deployed Helm chart

**What is still installed:**

- OpenShift GitOps operator (ArgoCD)
- OpenShift Pipelines operator and Pipelines-as-Code
- RHDH (via ArgoCD + the `rhdh-chart`)
- Developer Lightspeed and its PostgreSQL instance
- AI Software Templates
- All Kubernetes secrets, service accounts, and namespaces

**`private-env` note for `make install-no-rhoai`:**

`ODH_SETUP_DIR` is validated as a required variable even when `SKIP_RHOAI_SETUP=true`. Set it to any non-empty placeholder so the check passes:

```bash
export ODH_SETUP_DIR="n/a"
```

#### `make install-kserve-catalog-bridge-rhoai-handled-separately` — RHOAI provisioned separately

Use this target when RHOAI (OpenShift AI) with KServe and the Kubeflow Model Registry has already been provisioned on the cluster — for example by a cluster admin, a separate automation pipeline, or a prior manual setup. This target skips all RHOAI operator installation and instead connects RHDH to the existing RHOAI instance using the `kserve-kubeflow-connector` backend plugin.

**Pre-requisites:**

- RHOAI is installed and running on the cluster with KServe InferenceServices and the Kubeflow Model Registry available
- You know the cluster API URL and Kubeflow Model Registry REST API URL

**What is skipped:**

- Node Feature Discovery (NFD) operator and instance
- NVIDIA GPU operator and ClusterPolicy
- ODH Kubeflow Model Registry setup (`setup-rhoai.sh`)

**What is still installed:**

- OpenShift GitOps operator (ArgoCD)
- OpenShift Pipelines operator and Pipelines-as-Code
- RHDH (via ArgoCD + the `rhdh-chart`)
- Developer Lightspeed and its PostgreSQL instance
- AI Software Templates
- Model Catalog RBAC (ServiceAccount, ClusterRole, ClusterRoleBinding, RoleBindings, Secrets) — needed by the kserve-kubeflow-connector plugin to access KServe resources
- `kserve-kubeflow-connector` backend plugin — replaces the legacy sidecar bridge (location, storage-rest, rhoai-normalizer) with an in-process Backstage plugin

**`private-env` additions for this target:**

```bash
# Required: cluster API URL where RHOAI/KServe is running
export K8S_CLUSTER_URL="https://api.mycluster.openshift.com:6443"
# Required: Kubeflow Model Registry REST API URL
export KUBEFLOW_MODEL_CATALOG_URL="https://model-registry.rhoai-model-registries.svc:8443"
# Optional: auto-resolved from the rhdh-rhoai-bridge-token secret if left empty
export K8S_SA_TOKEN=""
export K8S_CA_DATA=""
```

`ODH_SETUP_DIR` is not required for this target.

The `setup.sh` script automates the entire setup process by calling focused subscripts in order:

1. [`install-operators.sh`](../scripts/install-operators.sh) — installs the required operators (OpenShift GitOps, OpenShift Pipelines, Node Feature Discovery, NVIDIA GPU) and creates the NFD instance and NVIDIA ClusterPolicy. Skipped for NFD and GPU when `SKIP_GPU_SETUP=true` or `SKIP_RHOAI_SETUP=true`.
2. [`setup-rhoai.sh`](../scripts/setup-rhoai.sh) — applies the ODH Kubeflow Model Registry kustomize and waits for the setup job to complete.
3. [`setup-argocd.sh`](../scripts/setup-argocd.sh) — retrieves ArgoCD admin credentials and generates an API token.
4. [`setup-namespaces.sh`](../scripts/setup-namespaces.sh) — creates the RHDH and LightSpeed Postgres namespaces.
5. [`setup-sa-tokens.sh`](../scripts/setup-sa-tokens.sh) — creates service accounts and generates their tokens.
6. [`setup-secrets.sh`](../scripts/setup-secrets.sh) — creates all required Kubernetes secrets in the target namespaces.
7. [`setup-pipelines.sh`](../scripts/setup-pipelines.sh) — configures the Cosign signing secret and runs the Tekton pipeline setup.
8. [`apply-argocd-application.sh`](../scripts/apply-argocd-application.sh) — applies the ArgoCD Application with your configured `GITOPS_REPO_URL`, `GITOPS_TARGET_REVISION`, and `RHDH_CLUSTER_ROUTER_BASE` values.

#### Skipping steps

You can skip earlier steps if they have already been completed on your cluster:

- `SKIP_INSTALL_DEPS=true` — skips all operator and instance installation.
- `SKIP_GPU_SETUP=true` — skips NFD and GPU operator installation. RHOAI setup still runs unless `SKIP_RHOAI_SETUP` is also set.
- `SKIP_RHOAI_SETUP=true` — skips NFD + GPU operator installation and RHOAI setup. When used alone (as in `make install-no-rhoai`), also disables Model Catalog RBAC in the deployed chart.
- `RHOAI_PREINSTALLED=true` — used together with `SKIP_RHOAI_SETUP=true`. Skips RHOAI setup but keeps Model Catalog RBAC enabled and connects to an existing RHOAI instance via the `kserve-kubeflow-connector` plugin. This is what `make install-kserve-catalog-bridge-rhoai-handled-separately` sets.

For example, to jump straight to the rolling demo preparation:

```bash
SKIP_INSTALL_DEPS=true SKIP_RHOAI_SETUP=true make install
```

#### Secondary instance

If there's an instance of RHDH Rolling Demo already existing on your cluster (with Cosign keys, TektonConfig, and Pipelines-as-Code secrets already configured), you can deploy an additional instance by providing a different namespace and ArgoCD application name:

```bash
RHDH_NAMESPACE=my-secondary-ns \
ARGOCD_APP_NAME=my-secondary-app-name \
IS_SECONDARY_INSTANCE=true \
SKIP_INSTALL_DEPS=true \
SKIP_RHOAI_SETUP=true \
make install
```

`setup.sh` will automatically compute `RHDH_BASE_URL` and `RHDH_CALLBACK_URL` from `ARGOCD_APP_NAME`, `RHDH_NAMESPACE`, and `RHDH_CLUSTER_ROUTER_BASE`.

When `IS_SECONDARY_INSTANCE=true`:

- The Cosign signing secret is not regenerated.
- The TektonConfig `transparency.url` is not patched.
- The `pipelines-as-code-secret` and the LightSpeed Postgres secret in the `PAC_NAMESPACE` are not created.
- The ArgoCD Application is deployed with `global.isSecondaryInstance=true`.

#### Optional overrides

The following variables have built-in defaults and do not need to be set in `private-env` unless you want to change them. All operator channel and CSV defaults are based on OCP 4.20:

| Variable                        | Default                                   | Description                                                                                                                                                                      |
| ------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARGOCD_NAMESPACE`              | `openshift-gitops`                        | Namespace where ArgoCD (OpenShift GitOps) is installed.                                                                                                                          |
| `PAC_NAMESPACE`                 | `openshift-pipelines`                     | Namespace where OpenShift Pipelines and Pipelines-as-Code run.                                                                                                                   |
| `LIGHTSPEED_POSTGRES_NAMESPACE` | `lightspeed-postgres`                     | Namespace where the LightSpeed PostgreSQL instance is deployed.                                                                                                                  |
| `GITOPS_OPERATOR_CHANNEL`       | `latest`                                  | Subscription channel for the OpenShift GitOps operator.                                                                                                                          |
| `GITOPS_STARTING_CSV`           | `openshift-gitops-operator.v1.19.1`       | Starting CSV for the OpenShift GitOps operator.                                                                                                                                  |
| `PIPELINES_OPERATOR_CHANNEL`    | `latest`                                  | Subscription channel for the OpenShift Pipelines operator.                                                                                                                       |
| `PIPELINES_STARTING_CSV`        | `openshift-pipelines-operator-rh.v1.21.0` | Starting CSV for the OpenShift Pipelines operator.                                                                                                                               |
| `NFD_OPERATOR_CHANNEL`          | `stable`                                  | Subscription channel for the Node Feature Discovery operator.                                                                                                                    |
| `NFD_STARTING_CSV`              | auto-detected                             | Starting CSV for the Node Feature Discovery operator. Auto-detected from the cluster catalog for the active `NFD_OPERATOR_CHANNEL`. Set explicitly to pin to a specific version. |
| `GPU_OPERATOR_CHANNEL`          | `v25.10`                                  | Subscription channel for the NVIDIA GPU operator.                                                                                                                                |
| `GPU_STARTING_CSV`              | `gpu-operator-certified.v25.10.1`         | Starting CSV for the NVIDIA GPU operator.                                                                                                                                        |
| `K8S_SA_TOKEN`                  | auto-resolved                             | Service account token for KServe access. Auto-resolved from the `rhdh-rhoai-bridge-token` secret if left empty. Used by `make install` and `make install-kserve-catalog-bridge-rhoai-handled-separately`. |
| `K8S_CA_DATA`                   | auto-resolved                             | Base64-encoded CA certificate for the cluster API. Auto-resolved from the `rhdh-rhoai-bridge-token` secret if left empty. Used by `make install` and `make install-kserve-catalog-bridge-rhoai-handled-separately`. |
| `SKIP_GPU_SETUP`                | `false`                                   | Skip NFD and NVIDIA GPU operator installation. RHOAI setup still runs unless `SKIP_RHOAI_SETUP` is also set. Useful for clusters without GPU nodes that still need RHOAI for non-inference workloads. |

These can be set in `private-env` or passed directly on the command line:

```bash
PAC_NAMESPACE=my-pipelines-ns make install
```

#### Customize operator channels and CSV versions

To see the available subscription channels and current CSV for any operator, query the `PackageManifest` from your cluster:

```bash
# List all available channels for an operator
oc get packagemanifest <package-name> -n openshift-marketplace \
  -o jsonpath='{range .status.channels[*]}{.name}{"\n"}{end}'

# Get the current CSV for a specific channel
oc get packagemanifest <package-name> -n openshift-marketplace \
  -o jsonpath='{.status.channels[?(@.name=="<channel-name>")].currentCSV}'
```

#### Working from a fork

If you are working from a fork of this repository, set these env vars in your `private-env`:

```bash
export GITOPS_REPO_URL="https://github.com/your-user/ai-rolling-demo-gitops.git"
export GITOPS_TARGET_REVISION="main"
```

The `setup.sh` script uses `yq` to inject these values into `gitops/application.yaml` at apply time, so the file in git is not modified.

#### How clusterRouterBase is configured

The `clusterRouterBase` value in `charts/rhdh/values.yaml` is a Helm chart value and cannot use `${ENV_VAR}` substitution at runtime. Instead, `setup.sh` injects it as an ArgoCD Helm parameter override when applying `gitops/application.yaml`. This means the value from `RHDH_CLUSTER_ROUTER_BASE` in your `private-env` is used without modifying any files in git.
