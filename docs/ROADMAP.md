# Roadmap

This is the public roadmap for `expo-numerator`. Internal phase notes, scratch
planning, personal instructions, and non-release work notes must stay out of git
under `docs/private/` or another ignored local path.

## Current Release Line

`0.2.0` is the current release line with:

- String-first decimal, money, percent, and unit values.
- Decimal arithmetic, rounding, comparison, normalization, and scale helpers.
- Currency registry, minor-unit helpers, and deterministic money allocation.
- Locale registry, digit normalization, grouping validation, format, and parse
  APIs.
- Measurement unit registry, conversion, best-fit display, and locale
  preferences.
- E.164 phone parsing, formatting, mobile-first validation, global
  libphonenumber/ITU-backed country metadata, and styles-free phone input/picker
  surfaces. Phone metadata now has lite/mobile/max profile reporting and
  dev-only libphonenumber oracle parity tests for long-term hardening.
- React Native input state helpers, headless hook, styles-free input component,
  and ready-made money, percent, integer, and unit inputs.
- Provider-neutral payment-card summaries, last-four masking, expiry/checksum
  helpers, and a styles-free native card input with an explicitly redacted
  callback boundary.
- SWIFT-registry-backed IBAN normalization, country structure and MOD 97-10
  checksum validation, safe display/masking, and caret-safe native input.
- Expo SDK 58 payment-card security lab with route-owned screen/app-switcher
  protection, dedicated replay/security hardening gates, and a shared local
  Android/iOS Maestro release flow with optional EAS automation.
- Expo integration helpers, provider/hook, optional localization lookup, and
  crash-safe native metadata fallbacks.
- Domain subpath exports and package smoke checks for CJS, ESM, declarations,
  and React Native source conditions.

## Planned Milestones

Work is tracked as GitHub issues grouped by milestone. Each issue carries a
`priority:` and `area:` label.

- [v0.1.7 — data-integrity & security fixes](https://github.com/Madraka/expo-numerator/milestone/1)
  (released): patch release for inputs and parsers that can silently change values
  (blur/paste grouping, `defaultValue`, controlled round-trips), phone region
  and type resolution for shared calling codes, locale fallback and
  `parseMoney` strictness, the ESM `require()` crash, tarball contents, and
  payment-card and publish-workflow hardening.
- [v0.2.0 — correctness hardening](https://github.com/Madraka/expo-numerator/milestone/2)
  (released): decimal and money contracts (result length, zero scale, rounding-mode and
  input validation, ISO 4217 coverage), format/parse/unit semantics (compact
  rollover, plurals, `signDisplay`, strict parse variants, Arabic/Persian
  localization, unit symbol case), phone dialing prefixes and extensions,
  provider and input edge cases, truthful peer ranges, and phone metadata bundle
  cost.
- [v0.3.0 — infrastructure & DX](https://github.com/Madraka/expo-numerator/milestone/3):
  component and round-trip property test suites, CI and repository health, documentation and TypeDoc, dependency and tooling
  upgrades, localized long unit labels, real per-profile phone metadata, and an
  Expo Modules 2.0 evaluation.

Security-sensitive findings are fixed before they are described publicly; see
the changelog of the release that ships the fix.

## Public Development Themes

- Broader locale coverage through the CLDR-lite generator.
- Broader device-level React Native input matrices beyond the payment-card
  Android/iOS release flow.
- Additional ecosystem adapters where they can stay optional and dependency
  light.
- More public examples for real application workflows.
- Continued package, bundle, benchmark, docs, and release hardening.
- CI runtime maintenance on supported Node.js LTS lines for Expo SDK 58.

## Release Gates

Public roadmap work should remain releaseable only when these gates pass:

```sh
npm run lint
npm run typecheck
npm test -- --runInBand
npm run docs:check
npm run hardening
```

See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for the full release process.
