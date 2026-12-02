## 1. Production packaging

- [x] 1.1 Package standalone web and 1Password-capable API images, preserve ordinary API startup, protect Docker context, and verify builds where available.
- [x] 1.2 Add web readiness and trusted ingress IP handling in both services with focused behavioral coverage.

## 2. Deployment workflow

- [x] 2.1 Add separate Kamal configs, environment references, origin resolution, and local deployment/maintenance commands with focused workflow tests.
- [x] 2.2 Isolate database configuration and web-only migration hooks, cover API/rollback skips, and document deployment prerequisites, ingress, cutover and rollback.

## Verification

- Deployment subprocess tests: 23 passed. Web ingress/readiness tests: 3 passed. Existing dashboard API tests: 8 passed. Go client-IP and focused rate-limit/request-log tests passed.
- Both configurations validate with Kamal 2.12 and a dummy origin. Shell syntax, focused web lint, and diff checks passed.
- Both complete Docker images built on local linux/arm64; web compilation/type validation completed in the image build. Standalone assets, runtime dependencies, CLI availability and API default command were inspected without starting application servers.
- Configured production linux/amd64 builds and live runtime/ingress checks remain operator verification. Host `tsc --noEmit` encounters existing TS7006 errors in `domains.test.ts:153`, unlike the clean image build.
- Independent review found no in-scope defects. No production deployment, secrets retrieval, migrations, or traffic cutover was performed.
