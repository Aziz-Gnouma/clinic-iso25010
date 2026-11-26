#!/usr/bin/env bash
# Runs every test layer and writes the reports under ./reports.
# Prerequisites: Docker running, `npm ci` done in backend/, frontend/ and tests/.
# Usage (from the repository root):  bash tests/scripts/run-all-tests.sh
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
mkdir -p reports/{api,perf,security,dast,e2e}
RESULTS=()
step() { echo; echo "================ $1 ================"; }
record() { RESULTS+=("$1: $([ "$2" -eq 0 ] && echo PASS || echo FAIL)"); }

# Docker volume paths: Git Bash on Windows needs `pwd -W`; Linux/macOS use pwd.
HOST_ROOT="$(pwd -W 2>/dev/null || pwd)"
export MSYS_NO_PATHCONV=1

step "1. Static analysis + maintainability (ESLint: complexity, layer rule, security plugin)"
(cd backend && npm run lint && npm run typecheck); record "Backend lint/SAST" $?
(cd frontend && npm run lint && npx tsc -b); record "Frontend lint (a11y)" $?

step "2. Unit tests + coverage (domain + use cases, threshold 90 %)"
(cd backend && npm run test:cov); record "Unit tests" $?

step "3. Start the stack (portability: one command)"
docker compose up -d --build db
(cd backend && npm run test:int -- --coverage); record "Integration tests (PostgreSQL)" $?
LOGIN_RATE_LIMIT=500 docker compose up -d --build --wait; record "Docker stack healthy" $?

step "4. API contract tests (Newman)"
(cd tests && npm run api); record "API tests (Newman)" $?

step "5. E2E tests (Playwright: Chromium + Firefox, axe accessibility)"
(cd tests && npm run e2e); record "E2E tests (Playwright)" $?

step "6. Performance (k6: 20 VUs, p95 < 500 ms)"
docker run --rm --network mediclinic_default -v "$HOST_ROOT/tests/perf:/scripts" -v "$HOST_ROOT/reports/perf:/reports" \
  grafana/k6:0.54.0 run /scripts/load-test.js; record "Performance (k6)" $?

step "7. SCA (npm audit + Trivy on the shipped images)"
(cd frontend && npm audit --omit=dev --audit-level=high); record "SCA frontend (npm audit)" $?
for img in mediclinic-api mediclinic-web; do
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$HOST_ROOT/reports/security:/out" aquasec/trivy:0.57.1 \
    image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 --format table --output "/out/trivy-$img.txt" "$img:latest"
  record "SCA image $img (Trivy)" $?
done

step "8. SAST (Semgrep OWASP Top 10)"
docker run --rm -v "$HOST_ROOT:/src" semgrep/semgrep:1.95.0 semgrep scan --metrics=off --error \
  --config p/owasp-top-ten --config p/nodejs --config p/typescript --config p/jwt \
  --json --output /src/reports/security/semgrep.json backend/src frontend/src frontend/nginx
record "SAST (Semgrep)" $?

step "9. DAST (OWASP ZAP baseline on the UI + API scan from the OpenAPI document)"
docker run --rm --network mediclinic_default -v "$HOST_ROOT/reports/dast:/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:2.15.0 \
  zap-baseline.py -t http://web:8080 -r zap-baseline-web.html -J zap-baseline-web.json -c zap-rules.conf -I
record "DAST baseline (ZAP)" $?
docker run --rm --network mediclinic_default -v "$HOST_ROOT/reports/dast:/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:2.15.0 \
  zap-api-scan.py -t http://web:8080/api/docs-json -f openapi -r zap-api.html -J zap-api.json -I
record "DAST API (ZAP)" $?

echo; echo "================ SUMMARY ================"
printf '%s\n' "${RESULTS[@]}" | tee reports/summary.txt
