# Contributing to expo-numerator

Thanks for helping. Many apps rely on this package for money, phone, IBAN and
payment-card handling, so every change goes through the same gates as a
release.

## Ground rules

- **String-first decimals.** Never use JavaScript floating-point math for
  decimal, money, percent or unit semantics.
- **Typed errors.** Public APIs throw a typed `NumeratorError`, or return a
  `safe*` result. Do not add silent coercion.
- **Intentional public API.** Import only from `expo-numerator` or a public
  domain subpath. A new public symbol must be added to the API surface checks
  (`npm run api:surface`).
- **Never weaken a gate to land a change.** That covers bundle or benchmark
  budgets, hardening scripts, release checks and the payment-card security
  checks. If a budget has to move, say why in the pull request.
- **Security issues go through [SECURITY.md](SECURITY.md)**, not public issues.

## Setup

Requirements: Node.js 22, 24 or 26, and npm.

```sh
npm ci
npm run example:install
```

You do not need a local Xcode or Android toolchain: the **Native E2E** workflow
builds the example app on GitHub-hosted simulators for every pull request that
touches native or source files.

## Find the right guidance

The repository keeps agent and contributor guidance by domain. Start with
[skills/README.md](skills/README.md):

1. [`skills/common/expo-numerator/SKILL.md`](skills/common/expo-numerator/SKILL.md): project-wide rules.
2. [`skills/maintainer/expo-numerator-maintainer/SKILL.md`](skills/maintainer/expo-numerator-maintainer/SKILL.md): source, tests, package and CI.
3. The domain skill for your change: core, money-input, locale-format-parse,
   unit, phone, payment-card, iban, expo-example or package-release.

## Making a change

1. Branch from `main`, for example `fix/parse-grouping` or `feat/unit-labels`.
2. Add or update tests next to the behavior. Rounding changes need positive
   and negative ties, zeros and large values. Format or parse changes should
   keep the round-trip and `Intl.NumberFormat` parity suites in
   `src/__tests__/hardening/` green.
3. Regenerate generated data with its script, never by hand:
   - `npm run generate:cldr-lite` for locale symbols;
   - `node scripts/generate-phone-metadata.js` for phone metadata.
4. Add an entry under **Unpublished** in [CHANGELOG.md](CHANGELOG.md). Put
   output changes under **Breaking changes**.
5. Update the consumer docs in `docs/` when public usage changes.

## Verify

```sh
npm run lint
npm run typecheck
npm test -- --runInBand
npm run hardening
```

`npm run hardening` builds the package once. On that build it runs:

- the CLDR-lite and phone metadata checks;
- the bundle and benchmark budgets;
- the value, input-replay and payment-card smoke tests;
- the docs and skills checks;
- the example typecheck and Expo doctor;
- the package smoke test and release-readiness checks.

After changing agent instructions or skills, also run `npm run skills:check`.

## Pull requests

- Keep each pull request to one topic, and link its issue with
  `Closes #123`.
- Use Conventional Commit titles: `fix(parse): …`, `feat(unit): …`,
  `chore(ci): …`, `docs: …`.
- CI must be green: the Node 22/24/26 validation matrix and, when it runs,
  Native E2E.

Releases are cut by maintainers with
[docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md). npm publishing uses
Trusted Publishing from the `v*.*.*` tag workflow, with no tokens.
