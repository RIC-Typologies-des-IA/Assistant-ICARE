#!/usr/bin/env bash
# Reproduce the repository's GitHub Actions checks locally.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PROFILE="all"
SKIP_NIX=0
SKIP_FORMAL=0
SKIP_BROWSER=0
SKIP_RUNTIME=0

usage() {
  cat <<'EOF'
Usage: bash scripts/check-local.sh [options]

Profiles:
  (no option)   Run every reproducible CI check (browser, Pi runtime, TLA+, Nix VM build)
  --browser     Browser CI + Pages artifact checks
  --runtime     Pi runtime tests and launcher checks
  --formal      TLA+ finite-state verification
  --no-nix      Run all checks except the potentially long Nix/QEMU VM build
  --help        Show this help

Environment:
  TLA_TOOLS_JAR  Optional path to an existing tla2tools.jar
EOF
}

while (($#)); do
  case "$1" in
    --browser) PROFILE="browser" ;;
    --runtime) PROFILE="runtime" ;;
    --formal) PROFILE="formal" ;;
    --no-nix) SKIP_NIX=1 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Option inconnue : $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

case "$PROFILE" in
  browser) SKIP_RUNTIME=1; SKIP_FORMAL=1; SKIP_NIX=1 ;;
  runtime) SKIP_BROWSER=1; SKIP_FORMAL=1; SKIP_NIX=1 ;;
  formal) SKIP_BROWSER=1; SKIP_RUNTIME=1; SKIP_NIX=1 ;;
esac

STARTED=$SECONDS
STEP_COUNT=0
FAILED_STEP=""
ARTIFACT_DIR="$ROOT/.artifacts/local-checks"
mkdir -p "$ARTIFACT_DIR"
LOG_FILE="$ARTIFACT_DIR/check-$(date -u +%Y%m%dT%H%M%SZ).log"
exec > >(tee "$LOG_FILE") 2>&1

step() {
  local label="$1"; shift
  local began=$SECONDS
  STEP_COUNT=$((STEP_COUNT + 1))
  printf '\n[%02d] %s\n' "$STEP_COUNT" "$label"
  if "$@"; then
    printf '  OK — %ss\n' "$((SECONDS - began))"
  else
    local status=$?
    FAILED_STEP="$label"
    printf '  ÉCHEC (code %s) — %ss\n' "$status" "$((SECONDS - began))"
    exit "$status"
  fi
}

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Commande requise absente : $1" >&2
    return 127
  }
}

browser_install() {
  need node
  need npm
  local major
  major="$(node -p 'Number(process.versions.node.split(".")[0])')"
  if ((major < 24)); then
    echo "Node.js 24 ou supérieur est requis (version détectée : $(node --version))." >&2
    return 1
  fi
  (
    cd browser
    npm install --no-audit --no-fund --no-save playwright @bytecodealliance/jco@1.40.0 parse5@7.3.0
    npm run build:vendor
    npm run build:components
    npx playwright install chromium
  )
}

browser_static_checks() {
  local files=(
    browser/index.html browser/app.js
    browser/vendor/markdown-it.min.js browser/vendor/purify.min.js
    browser/vendor/highlight.min.js browser/vendor/mermaid.min.js
    browser/vendor/pdf.mjs browser/vendor/pdf.worker.mjs
    browser/vendor/tesseract.min.js browser/vendor/tesseract-worker.min.js
    browser/vendor/tesseract-core/tesseract-core-simd-lstm.wasm.js
    browser/vendor/tessdata/fra.traineddata.gz
  )
  local file
  for file in "${files[@]}"; do test -s "$file" || { echo "Fichier absent ou vide : $file" >&2; return 1; }; done

  local modules=(
    browser/app.js browser/experiments.js browser/workflow-engine.js
    browser/workflow-editor.js browser/laboratory.js browser/pdf-processing.js
    browser/agent.js browser/workspace-tools.js browser/storage.js
    browser/credentials.js browser/pwa.js browser/component-runtime.js
    component-model/examples/ontology-validator/ontology-validator.js
    component-model/examples/context-summary/context-summary.js
    component-model/examples/storage-probe/storage-probe.js
    browser/scripts/build-components.mjs browser/inference.js
    enterprise-gateway/server.mjs browser/scoring.js browser/gateway-config.js
    browser/sw.js browser/markdown.js browser/theme.js
  )
  for file in "${modules[@]}"; do node --check "$file" || return; done

  node - <<'NODE'
const fs = require("node:fs");
const pkg = JSON.parse(fs.readFileSync("browser/package.json", "utf8"));
const source = fs.readFileSync("browser/version.js", "utf8");
const version = source.match(/"([^"]+)"/)?.[1];
const parts = version?.split(".");
if (!version || pkg.version !== version || parts?.length !== 3 || parts.some(x => !/^\d+$/.test(x))) {
  throw new Error("Version MAJOR.MINOR.PATCH invalide ou incohérente : " + pkg.version + " / " + version);
}
NODE
  python -m json.tool browser/icare.json >/dev/null
  python -m json.tool browser/manifest.webmanifest >/dev/null
  test -s browser/system-prompt.md

  # Verify the exact set of files needed by the Pages artifact, including generated WASM.
  for file in     browser/version.js browser/component-runtime.js browser/components/registry.json     browser/components/ontology-validator/ontology-validator.js     browser/components/ontology-validator/ontology-validator.core.wasm     browser/components/context-summary/context-summary.js     browser/components/context-summary/context-summary.core.wasm     browser/components/storage-probe/storage-probe.js     browser/components/storage-probe/storage-probe.core.wasm; do
    test -s "$file" || { echo "Artefact de publication absent ou vide : $file" >&2; return 1; }
  done
}

browser_tests() {
  node --test browser/test/*.test.js
  node browser/test/component-wasm-smoke.mjs
  node browser/test/smoke.mjs
  node browser/test/pwa-update.mjs
  node --test enterprise-gateway/test/*.test.mjs
}

runtime_checks() {
  need node
  local major
  major="$(node -p 'Number(process.versions.node.split(".")[0])')"
  if ((major < 24)); then echo "Node.js 24 ou supérieur est requis." >&2; return 1; fi
  (
    cd pi-runtime
    npm install --ignore-scripts --no-audit --no-fund
    npm test
  )
  bash -n tools/icare
  node --check pi-runtime/src/server.js
}

formal_checks() {
  need java
  need curl
  local jar="${TLA_TOOLS_JAR:-${XDG_CACHE_HOME:-$HOME/.cache}/icare/tla2tools-1.8.0.jar}"
  if [[ ! -s "$jar" ]]; then
    mkdir -p "$(dirname "$jar")"
    echo "Téléchargement de TLA+ tools 1.8.0 vers $jar"
    curl --fail --location --silent --show-error \
      https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar \
      --output "$jar"
  fi
  local java_version
  java_version="$(java -XshowSettings:properties -version 2>&1 | awk -F' = ' '/java.specification.version/{print $2; exit}')"
  if [[ ! "$java_version" =~ ^[0-9]+$ ]] || ((java_version < 21)); then
    echo "Java 21 ou supérieur est requis pour TLC (version détectée : $java_version)." >&2
    return 1
  fi
  java -version
  java -cp "$jar" tlc2.TLC -workers 2 -config spec/ICAREConversationDeletion.cfg spec/ICAREConversationDeletion.tla
  java -cp "$jar" tlc2.TLC -workers 2 -config spec/ICAREProjectAccess.cfg spec/ICAREProjectAccess.tla
  java -cp "$jar" tlc2.TLC -workers 2 -config spec/ICAREConversationForests.cfg spec/ICAREConversationForests.tla
}

nix_vm_build() {
  need nix
  nix --extra-experimental-features "nix-command flakes" build --no-link .#nixosConfigurations.icare-vm.config.system.build.vm
}

if ((!SKIP_BROWSER)); then
  step "Installer les dépendances navigateur et reconstruire vendor/WASM" browser_install
  step "Vérifier modules, versions, JSON, prompts et artefacts Pages" browser_static_checks
  step "Tests unitaires, WASM smoke, Chromium smoke, PWA et Enterprise Gateway" browser_tests
fi

if ((!SKIP_RUNTIME)); then
  step "Tests et vérifications du runtime Pi" runtime_checks
fi

if ((!SKIP_FORMAL)); then
  step "Vérification formelle TLC des trois modèles" formal_checks
fi

if ((!SKIP_NIX)); then
  step "Évaluation et construction de la VM QEMU/NixOS" nix_vm_build
fi

printf '\nTous les contrôles sélectionnés ont réussi (%s étapes, %ss).\n' "$STEP_COUNT" "$((SECONDS - STARTED))"
printf 'Journal : %s\n' "$LOG_FILE"
