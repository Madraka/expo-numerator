# Release Checklist

Use this checklist before publishing a release candidate.

## Required Gates

```sh
npm run lint
npm run typecheck
npm test -- --runInBand
npm run build
npm run api:surface
npm run value-format:smoke
npm run arithmetic:smoke
npm run currency:registry
npm run unit:registry
npm run iban:registry
npm run report:contracts
npm run docs:check
npm run skills:check
npm run skills:install:check
npm run benchmark:budget
npm run example:install
npm run example:typecheck
npm run expo:check
npm run example:expo-check
npm run hardening
npm run benchmark
npm run --silent value-format:report
npm run --silent input:replay:report
npm run --silent payment-card:replay:report
npm run payment-card:security
npm run --silent benchmark:report
npm run release:check
npm run prepublishOnly
npm pack --dry-run
```

For payment-card releases, require the shared Maestro flow to pass on both a
local Android Emulator and a local iOS Simulator. Build and install release
variants of the example app, keep both virtual devices booted, then run:

```sh
npm --prefix example run ios -- --configuration Release
npm --prefix example run android -- --variant release
npm run payment-card:native-e2e
```

The platform-specific commands `payment-card:native-e2e:ios` and
`payment-card:native-e2e:android` may be run separately. A successful native
build alone does not replace the Maestro behavior gate. The GitHub Actions
`Native E2E` workflow (`.github/workflows/native-e2e.yml`) runs the same flow on
GitHub-hosted Android Emulator and iOS Simulator Release builds and is an
accepted equivalent when no local toolchain is available. The EAS `Payment Card
Native E2E` workflow remains an optional hosted equivalent when its runner plan
is available; EAS access is not required for a release.

## Package Contract

- `main` points to `build/cjs/index.cjs`.
- `module` points to `build/esm/index.mjs`.
- `types` points to `build/index.d.ts`.
- `react-native` and the `react-native` export condition point to `src/index.ts`.
- `sideEffects` remains `false`.
- `homepage` points to the public package documentation surface.
- Packed contents include `build`, `src`, native stubs, `docs`, `plugin`,
  `app.plugin.js`, `AGENTS.md`, `.agent`, `skills`, `README.md`,
  `CHANGELOG.md`, and `LICENSE`.
- Packed contents must exclude private planning paths such as `docs/private/`
  and `docs/PHASE_PLAN.md`.
- Packed contents exclude `src/__tests__` and generated `.js` artifacts from the
  declaration build root.
- Package smoke must cover decimal, money, percent/input, unit registry, unit
  conversion, payment-card redaction/display, IBAN parse/input exports, and
  value/format smoke wiring across ESM and CJS.
- Public API surface check must cover exact CJS/ESM runtime export manifests,
  runtime parity, declaration exports, package metadata, and forbidden scaffold
  exports.
- Value/format smoke must pass canonical value invariants, money/percent/unit
  formatting, notation parts, and locale format/parse roundtrips against the
  built package.
- Arithmetic smoke must pass decimal add/subtract/multiply/divide behavior,
  typed arithmetic errors, strict/rounded money minor-unit conversions, and
  deterministic allocation checks against the built package.
- Report contracts must validate value/format and input replay JSON outputs for
  group/scenario/profile coverage and all-passing results.
- Payment-card replay/security gates must keep normal state, errors, reports,
  callback history, and example output free of full PAN/CVC while verifying
  commit, clear, masking, expiry autofill, and semantic event deduplication.
- Public docs must pass `npm run docs:check` so README, API reference, usage,
  integration, and consumer import policy stay aligned.
- Repo-local agent skills must pass `npm run skills:check` so consumer usage
  rules and maintainer architecture, domain, example, and release rules stay
  discoverable to future Codex and Claude sessions.
- Agent skill install readiness must pass `npm run skills:install:check` so
  Codex global setup and Claude repo-local setup stay documented and executable.
- Benchmark budget must validate the decimal, rounding, format, and parse
  benchmark report schema plus conservative minimum throughput floors.
- Unit registry smoke must pass alias ownership, locale preference, best-fit
  candidate, and packed runtime checks.
- IBAN registry smoke must lock the pinned SWIFT release metadata, country
  ordering/count, length bounds, representative structures, and MOD 97-10
  failures.
- Example app TypeScript and Expo dependency checks must pass through package
  scripts so showcase regressions are caught by the same release gate. The root
  package check intentionally allows the package-level TypeScript-latest policy;
  the Expo SDK 58 example app check stays strict.
- Release readiness must pass `npm run release:check`. It verifies package
  metadata, package-lock version sync, required release docs, optional tag
  version matching, and npm tarball contents.

## GitHub Workflow

- `CI` runs on pull requests and pushes to `main`/`master`. It installs the root
  package with `npm ci`, installs the example app with `npm run example:install`,
  then runs lint, typecheck, Jest, and the full hardening gate.
- GitHub workflows run on Node.js 22 LTS, satisfying Expo SDK 58 and React
  Native 0.88's Node.js 22.13+ requirement.
- `Release Candidate` is manually triggered with a `release_tag` input. It runs
  `npm run prepublishOnly`, emits machine-readable value/input/payment-card/
  benchmark reports as artifacts, and performs an npm pack dry-run.
- `scripts/run-payment-card-native-e2e.js` runs the shared no-screen-recording
  Maestro flow against installed release builds on a booted Android Emulator
  and iOS Simulator. `ANDROID_SERIAL` and `IOS_UDID` can select explicit local
  devices.
- `Native E2E` runs on pull requests that touch native, source, example, or
  package files, and on manual dispatch. It prebuilds the example app, builds
  Android and iOS Release variants on `ubuntu-latest` (emulator) and `macos-26`
  (latest stable Xcode), and runs the shared Maestro flow through
  `npm run payment-card:native-e2e:<platform>`.
- `example/.eas/workflows/payment-card-e2e.yml` is an optional hosted version of
  the same gate. It builds Android and iOS in parallel and runs Maestro when the
  Expo account has access to hosted Maestro runners.
- `Publish` runs only for tags matching `v*.*.*`. The tag must match
  `package.json` as `v${version}` because `release:check` reads
  `GITHUB_REF_NAME`. It runs in three least-privilege jobs: `build` (read-only
  token, no persisted checkout credentials) installs dependencies, runs the
  full release gate, packs the tarball and extracts the version's CHANGELOG
  section; `publish` (the only job with `id-token: write`, installing nothing
  from the lockfile) publishes the tarball through OIDC Trusted Publishing
  with provenance; `release` (the only job with `contents: write`) creates the
  GitHub Release with the tarball and that version's notes. `release:check`
  fails if workflow-wide write/OIDC permissions or dependency installs in the
  OIDC job come back.
- The publish job installs npm 11.5.1 or newer because npm Trusted Publishing
  requires npm 11.5.1+ and Node.js 22.14.0+.

## Version and Publish Procedure

1. Update `package.json` version with `npm version <patch|minor|major> --no-git-tag-version`.
2. Verify `package-lock.json` changed with the same version.
3. Update `CHANGELOG.md` release notes.
4. Run `npm run prepublishOnly`.
5. Run `npm run release:check`.
6. For payment-card changes, run `npm run payment-card:native-e2e` against
   locally installed release builds, or confirm the GitHub Actions `Native E2E`
   workflow is green on both platforms. The EAS workflow is optional.
7. Commit the version and release-note changes.
8. Create and push the matching tag, for example `git tag v0.1.1 && git push origin v0.1.1`.
9. Confirm the `Publish` workflow completes and the npm/GitHub release artifacts match.

Required npm Trusted Publisher configuration:

- Provider: GitHub Actions.
- Organization or user: `Madraka`.
- Repository: `expo-numerator`.
- Workflow filename: `publish.yml`.
- Environment: unset.
- Allowed action: `npm publish`.

The workflow must keep `id-token: write` and must not set `NPM_TOKEN` or
`NODE_AUTH_TOKEN`. After the trusted publisher is configured, set npm publishing
access to require two-factor authentication and disallow tokens, revoke obsolete
npm write tokens, and remove any obsolete `NPM_TOKEN` GitHub Actions secret.

## Known Non-blocking Warnings

- Expo SDK 58 uses the TypeScript 6.0 compatibility line in both the root
  package and the example app.
- Expo dependency checks can occasionally fail with a transient JSON fetch
  error. Re-run the same command; the dependency result must still end as
  `{"dependencies":[],"upToDate":true}`.
