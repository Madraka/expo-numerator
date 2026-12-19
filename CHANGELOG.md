# Changelog

## Unpublished

### 🛠 Breaking changes

Output changes that bring formatting in line with `Intl.NumberFormat`, found by
the new Intl parity suite ([#42](https://github.com/Madraka/expo-numerator/issues/42)):

- `maximumFractionDigits` only caps the fraction and no longer pads it:
  `formatNumber("7", { maximumFractionDigits: 4 })` is `"7"`, not `"7.0000"`,
  and scientific rollover prints `"1E3"`. Use `minimumFractionDigits` for a
  fixed width. Without `maximumFractionDigits` the input scale is still kept.
- A currency that touches the digits is separated by a no-break space unless
  its touching character is a symbol (CLDR currency spacing): `"USD\u00a05.00"`,
  `"AED\u00a01,234.50"`, `"5,00\u00a0EUR"`; `"$5.00"` and `"US$5.00"` are
  unchanged.
- `currencySign: "accounting"` uses parentheses only in locales whose CLDR
  accounting pattern has them (en-US, fr-FR, nl-NL, ja-JP …); tr-TR, de-DE,
  es-ES, ru-RU and others keep the minus sign (`"-7,00 $"`).
- nl-NL money puts the sign after the currency (`"€ -7,00"`).
- RTL locales emit CLDR's bidi mark before a displayed sign (`"\u061c-٧"` in
  ar-EG, `"\u200e−۷"` in fa-IR); `formatNumberToParts` reports it as a
  `literal` part. Parsing still accepts text with or without it, and input
  components never put it into editable text.
- Compact notation rounds values below 1 to two significant digits
  (`"0.13"`, not `"0.1"`) and does not group four-digit results in locales
  without a thousands pattern (de-DE `"1235"`).

### 🎉 New features

- Locale symbols gain optional `signBidiMark`, `accountingParentheses` and
  `currencySignPosition` fields; locales derived from `Intl` fill them in
  automatically.

### 🐛 Bug fixes

- Strict parsing no longer rejects a signed number whose first group has three
  digits when the sign differs from the locale minus (fa-IR `"-۱۲۳٬۴۵۰"`), and
  `validateGrouping` accepts ASCII and Unicode signs for every locale ([#42](https://github.com/Madraka/expo-numerator/issues/42)).

### 💡 Others

- New hardening suites ([#42](https://github.com/Madraka/expo-numerator/issues/42)):
  - format → parse round trips for every registered locale × currency ×
    currency display (~10k money cases), plus sign display, accounting,
    number and percent;
  - a BigInt reference model for `roundDecimal`, `divideDecimal` and
    `allocateMinorUnits` across all rounding modes;
  - `Intl.NumberFormat` parity for number, percent and money formatting, with
    the remaining gaps listed explicitly.
- CI hygiene ([#43](https://github.com/Madraka/expo-numerator/issues/43)):
  - every action is pinned to a commit SHA on its current major, and the
    release gate rejects unpinned `uses:`;
  - Dependabot covers npm (root and example) and GitHub Actions;
  - the validation job runs on Node 22, 24 and 26, and `engines` declares
    `node >=18`;
  - `hardening` builds the package once instead of four times, and
    `prepublishOnly` no longer builds twice;
  - Maestro and Xcode versions are pinned, and the publish job no longer
    writes an `.npmrc` token placeholder.
- Repository health ([#44](https://github.com/Madraka/expo-numerator/issues/44)):
  `SECURITY.md`, `CONTRIBUTING.md`, issue and pull request templates,
  `CODEOWNERS` and a CodeQL workflow (JavaScript/TypeScript and Actions).
- `npm audit fix` clears all critical and high dev-dependency advisories;
  the remaining 5 moderate ones come only through `expo` and
  `expo-module-scripts` ([#46](https://github.com/Madraka/expo-numerator/issues/46)).

## 0.2.0 - 2026-11-29

### 🛠 Breaking changes

These are correctness fixes from the v0.2.0 milestone that change observable
output or peer requirements:

- Peer floors are now `react-native >=0.79` and `expo >=53`, the versions the
  documented subpath imports and the Android module actually need ([#41](https://github.com/Madraka/expo-numerator/issues/41)).
- ar-EG and fa-IR format with native digits by default, like
  `Intl.NumberFormat`; pass `numberingSystem: "latn"` for Latin digits ([#31](https://github.com/Madraka/expo-numerator/issues/31)).
- Automatic grouping follows CLDR minimum grouping digits: es-ES, it-IT and
  pt-PT format `1234` as `1234` ([#39](https://github.com/Madraka/expo-numerator/issues/39)).
- `convertUnit` without a `scale` returns exact terminating results without
  padding (`"1000"`, not `"1000.000000"`) ([#33](https://github.com/Madraka/expo-numerator/issues/33)).
- Unit symbols of up to three characters match case-sensitively, and the
  lowercase byte aliases `kb`/`mb`/`gb`/`tb` are removed ([#32](https://github.com/Madraka/expo-numerator/issues/32)).
- Zero keeps its scale (`roundDecimal("0.001", { scale: 2 })` is `"0.00"`),
  and an empty unit code throws `INVALID_UNIT` ([#20](https://github.com/Madraka/expo-numerator/issues/20)), ([#23](https://github.com/Madraka/expo-numerator/issues/23)).
- Misspelled rounding modes, `minimumFractionDigits > maximumFractionDigits`,
  and redefining built-in currencies/units without `{ override: true }` now
  throw ([#21](https://github.com/Madraka/expo-numerator/issues/21)), ([#29](https://github.com/Madraka/expo-numerator/issues/29)), ([#25](https://github.com/Madraka/expo-numerator/issues/25)).
- Phone parsing follows libphonenumber for dialing prefixes, trunk prefixes,
  extensions and letters; one or two stray letters are rejected ([#34](https://github.com/Madraka/expo-numerator/issues/34)).

### 🎉 New features

- `numberingSystem` format option (`latn`, `arab`, `arabext`, `deva`, `beng`,
  `thai`, `fullwide`) ([#31](https://github.com/Madraka/expo-numerator/issues/31)).
- `bigint` is accepted as a `DecimalInput` ([#23](https://github.com/Madraka/expo-numerator/issues/23)).
- ISO 4217 fund and index codes `BOV`, `CHE`, `CHW`, `CLF`, `COU`, `MXV`, `USN`
  and `UYI` ([#24](https://github.com/Madraka/expo-numerator/issues/24)).
- `PhoneValue.extension`, rendered by `formatPhone` (` ext. 78`, `;ext=78`)
  ([#34](https://github.com/Madraka/expo-numerator/issues/34)).
- `registerCurrency`/`registerUnit` accept `{ override: true }` ([#25](https://github.com/Madraka/expo-numerator/issues/25)).

### 🐛 Bug fixes

- Computed decimal results are no longer limited to 128 characters, and
  `maxInputLength` must be a positive integer ([#19](https://github.com/Madraka/expo-numerator/issues/19)).
- Deserialized `DecimalValue` objects are re-validated, and wrong input types
  throw typed errors instead of `TypeError` ([#22](https://github.com/Madraka/expo-numerator/issues/22)), ([#23](https://github.com/Madraka/expo-numerator/issues/23)).
- `NumeratorProvider` no longer rebuilds on every render with inline options,
  and inputs without a `locale` prop use the provider locale ([#36](https://github.com/Madraka/expo-numerator/issues/36)).
- Compact notation rounds and rolls over below the first threshold
  (`999.96` → `1K`) ([#26](https://github.com/Madraka/expo-numerator/issues/26)).
- Long unit labels choose the plural from the displayed number ([#27](https://github.com/Madraka/expo-numerator/issues/27)).
- `formatMoney` applies `signDisplay` to the rounded amount and follows the
  locale currency pattern for code/name displays ([#28](https://github.com/Madraka/expo-numerator/issues/28)).
- Strict parsing accepts space-like group separators, Unicode minus signs and
  bidi marks; loose parsing accepts Arabic separators ([#30](https://github.com/Madraka/expo-numerator/issues/30)).
- ar-EG/fa-IR compact patterns are generated ([#31](https://github.com/Madraka/expo-numerator/issues/31)).
- Exact rational conversion factors for km/h, knot, angles and lb/ft³
  ([#33](https://github.com/Madraka/expo-numerator/issues/33)).
- tr-TR negative percents put the sign outside the affix and parse back;
  `-u-` locale extensions and `-u-ms-` are handled for unit systems ([#39](https://github.com/Madraka/expo-numerator/issues/39)).
- `PhoneOtpInput` keeps digits only, accepts pasted separators and fires
  callbacks once ([#35](https://github.com/Madraka/expo-numerator/issues/35)).
- Number inputs accept Arabic and full-width separators, respect
  `maxInputLength` without dropping digits, fire `onValueChange` only on
  changes, and no longer group leading zeros ([#37](https://github.com/Madraka/expo-numerator/issues/37)).
- IBANs accept the printed `IBAN ` label, card numbers accept full-width
  digits, expiry stays incomplete while a four-digit year is typed, and
  grouped card masks keep the last digits together ([#38](https://github.com/Madraka/expo-numerator/issues/38)).
- Phone parsing and formatting now match libphonenumber exactly across all
  example numbers (region, type, validity, formats, national re-parse)
  ([#34](https://github.com/Madraka/expo-numerator/issues/34)).
- `PhoneInput` no longer forwards `metadataProfile` to the native input
  ([#40](https://github.com/Madraka/expo-numerator/issues/40)).

### 💡 Others

- Phone metadata is pinned to libphonenumber v9.0.42 (the release in the
  google-libphonenumber 3.2.48 oracle) and trimmed to 328 KB.
- Entry-graph gzip budgets guard each subpath's bundle cost ([#40](https://github.com/Madraka/expo-numerator/issues/40)).
- `typesVersions` resolves subpath types under `moduleResolution: node10`
  ([#41](https://github.com/Madraka/expo-numerator/issues/41)).
- Native E2E retries npm registry fetches on hosted runners.

## 0.1.7 - 2026-11-29

### 🛠 Breaking changes

These are bug fixes, but they change observable output:

- Phone numbers that match a region's general pattern but no number type are
  now `isValid: false` (libphonenumber semantics), and numbers that match no
  available format are returned unformatted instead of grouped by a guessed
  pattern.
- Unregistered locales whose separators differ from every registered locale
  of the same language (for example `pl-PL`, `es-MX`, `de-CH`, `sv-SE`) now use
  separators derived from `Intl.NumberFormat` instead of falling back to
  another locale.
- `parseMoney` rejects currency markers that are not a single prefix or
  suffix, and integer inputs drop pasted fraction digits.

### 🎉 New features

### 🐛 Bug fixes

- `convertUnitToBestFit` and `formatUnitBestFit` now roll up to the next
  larger candidate when rounding to `scale` or `maximumFractionDigits` reaches
  that candidate's threshold, so `999.996 m` at scale 2 reads `1.00 km` instead
  of `1000.00 m`, and `3575 s` at scale 0 reads `1 h` instead of `60 min`.
  ([#1](https://github.com/Madraka/expo-numerator/issues/1))
- Input component refs (`NumberInput`, `MoneyInput`, `PercentInput`,
  `IntegerInput`, `UnitInput`, `PhoneInput`, `PhoneOtpInput`, `IbanInput`) and
  `PaymentCardInput` focus/blur now type-check against React Native 0.87+'s
  Strict TypeScript API by typing forwarded refs as
  `ComponentRef<typeof TextInput>`, which stays valid for older peers.
- Number inputs no longer change the value after blur: focus removes the
  blur grouping, and pasted grouping is recognized without
  `formatWhileEditing`, so `1,234` + `5` stays `12345` and pasting `1,234`
  into `MoneyInput` stays `1234`
  ([#3](https://github.com/Madraka/expo-numerator/issues/3)).
- `value: undefined` now means uncontrolled for every input component, so
  `defaultValue`/`initialValue` render and uncontrolled text survives prop
  changes ([#4](https://github.com/Madraka/expo-numerator/issues/4)).
- Controlled `NumberInput`, `PhoneInput` and `IbanInput` compare the external
  value by content and keep text, focus and caret when the parent echoes it,
  fixing infinite update loops and uneditable cents
  ([#5](https://github.com/Madraka/expo-numerator/issues/5)).
- Integer and zero-decimal inputs discard pasted fraction digits instead of
  gluing them on (`12.99` → `12`, not `1299`)
  ([#6](https://github.com/Madraka/expo-numerator/issues/6)).
- Phone region and type resolution follows libphonenumber for shared calling
  codes: `+1 201…` is US, +1 800/900 numbers are toll-free/premium-rate and no
  longer mobile-eligible, GG/JE/YT mobiles are recognized, and national input
  starting with the calling-code digits stays national
  ([#7](https://github.com/Madraka/expo-numerator/issues/7),
  [#8](https://github.com/Madraka/expo-numerator/issues/8),
  [#9](https://github.com/Madraka/expo-numerator/issues/9)).
- Phone formatting applies the national prefix rule to the format template
  (Argentina mobiles no longer corrupt digits), inherits main-country formats
  for shared-code territories, and leaves unmatched numbers unformatted
  ([#10](https://github.com/Madraka/expo-numerator/issues/10)).
- `PhoneInput` keeps typed trunk prefixes and Italian leading zeros, and the
  `country` prop re-parses the text when it changes
  ([#11](https://github.com/Madraka/expo-numerator/issues/11)).
- Unregistered locales never borrow another locale's separators: symbols are
  derived from `Intl.NumberFormat` when no same-language locale matches, so
  `parseNumber("1,500", { locale: "pl-PL" })` is `1.5`
  ([#12](https://github.com/Madraka/expo-numerator/issues/12)).
- Loose parsing treats a repeated separator as grouping (`1.234.567` →
  `1234567`) and validates group sizes
  ([#13](https://github.com/Madraka/expo-numerator/issues/13)).
- `parseMoney` accepts exactly one target currency marker as a prefix or
  suffix, no longer detects ZAR's `R` inside `EUR`/`TRY`/`BRL`, strips bidi
  marks, and parses every `formatMoney` output back
  ([#14](https://github.com/Madraka/expo-numerator/issues/14),
  [#15](https://github.com/Madraka/expo-numerator/issues/15)).
- Components rendered from the ESM build no longer throw
  `require is not defined` under Node ESM, Vite or webpack, and
  expo-localization is detected there
  ([#16](https://github.com/Madraka/expo-numerator/issues/16)).
- iOS device locales with ICU keywords (`@rg=…`, `@calendar=…`) no longer
  crash `createExpoNumerator`/`NumeratorProvider`; device locales that cannot
  be resolved fall back to `fallbackLocale`
  ([#18](https://github.com/Madraka/expo-numerator/issues/18)).

### 🔒 Security

- `PaymentCardInput` now strips protected `TextInput` props (including
  `onChange`, `onKeyPress`, `onEndEditing`, `onSubmitEditing`) from
  `numberInputProps`, `expiryInputProps` and `securityCodeInputProps` at
  runtime. They were only omitted in TypeScript, so JavaScript callers or
  spread form-library props could receive the full card number or CVC.
- `PaymentCardInput`'s `validate()` blurs the native fields before masking,
  so further typing can no longer replace a masked card number or publish
  rolling last-four values while the number field is still focused.
- The npm publish workflow now runs dependency installs in a read-only job;
  only a job that installs nothing from the lockfile can mint the npm Trusted
  Publishing token, and only the release job can write to the repository.

### 💡 Others

- Updated the development and example baseline to Expo SDK 58, React Native
  0.88.1, and React 19.3. The native module keeps the Expo Modules 1.0 DSL;
  Expo Modules 2.0 is still beta in SDK 58.
- Runtime `.mjs`/`.cjs` files ship without comments or dangling
  `sourceMappingURL` references, and the generated phone metadata omits
  fields duplicated by the typed patterns (ESM metadata 371 KB → 341 KB).
- Shipped agent guidance no longer contains a local absolute path, and
  `release:check` guards against it
  ([#17](https://github.com/Madraka/expo-numerator/issues/17)).
- Added React component tests, a libphonenumber region/type/format parity
  sweep, and a `formatMoney` → `parseMoney` round-trip test.
- Added a GitHub Actions `Native E2E` workflow that builds the example app as
  Android Emulator and iOS Simulator Release builds and runs the shared
  payment-card Maestro flow.

## 0.1.6 - 2026-07-21

### 🛠 Breaking changes

### 🎉 New features

- Added provider-neutral payment-card summaries, last-four masking, expiry
  formatting/checks, Unicode digit normalization, generic grouping, and Luhn
  checksum helpers through the root and `expo-numerator/payment-card` exports.
- Added a styles-free native `PaymentCardInput` for number, `MM/YY`, and CVC
  entry with autofill hints, caret-aware grouping, mask-on-blur, mandatory
  secure CVC entry, and explicit clear/focus/blur controls.
- Added an intentionally explicit `readSensitiveDetails()` handle while
  keeping ordinary state callbacks limited to brand, last four, digit counts,
  field status, expiry metadata, and checksum state.
- Added an optional consumer-owned brand presentation resolver without a
  bundled BIN/IIN database; it receives at most eight prefix digits and the PSP
  remains authoritative.
- Added an Expo SDK 57 Payment Card Lab with Visa/American Express grouping,
  safe card-on-file display, redacted state, clear/handoff behavior, screenshot
  prevention, and iOS app-switcher protection.
- Added `expo-numerator/iban` with canonical parsing, safe parsing, formatting,
  masking, accessible last-four output, country structure validation, and
  incremental MOD 97-10 checksum validation.
- Added a styles-free `IbanInput`, headless hook, and pure input state helpers
  with Unicode digit normalization, four-character grouping, caret preservation,
  controlled/uncontrolled values, lifecycle state, and opt-in mask-on-blur.
- Pinned country length and BBAN rules to SWIFT ISO 13616 IBAN Registry Release
  102 (June 2026) with public snapshot metadata.

### 🐛 Bug fixes

- Stabilized the Payment Card Lab field layout so content-sized card digits no
  longer move number, expiry, or CVC fields between wrapped rows.
- Changed formatted card/expiry caret handling from continuously controlled
  selection to transient separator acknowledgement, preventing stale native
  selection events from dropping or relocating digits during fast entry.
- Prevented callback-history PAN reconstruction by withholding rolling last
  four/checksum values until completion, and deduplicated semantically unchanged
  redacted callbacks.
- Added explicit validation for ambiguous generic card lengths so intermediate
  Luhn matches remain potentially valid instead of completing prematurely.
- Normalized `MM/YYYY`, digit-only full-year, `YYYY-MM`, and Unicode expiry
  autofill values to the canonical `MM/YY` display while preserving the
  five-digit draft during continuous `MMYYYY` entry.
- Ignored platform-generated empty native echoes after masked PAN and secure
  CVC blur so focus transitions cannot erase already-entered sensitive state.
- Preserved the React Native 0.72 peer boundary by guarding the newer iOS
  keyboard-shortcut control prop at runtime.
- Aligned Android library/versionName metadata with `0.1.6` and added a release
  guard so future package bumps cannot leave native metadata behind.
- Excluded Android build intermediates from npm tarballs and locked that
  boundary in the release-readiness check.

### 💡 Others

- Added payment-card replay, sensitive-data negative checks, focused Jest
  coverage, exact public API manifests, CJS/ESM/declaration/package smoke, and
  release tarball coverage.
- Added a public security guide covering PCI boundaries, masking versus
  truncation, provider-owned field recommendations, storage/logging
  prohibitions, explicit PSP handoff, and app-owned screen protection.
- Added a shared local Maestro release runner for Android Emulator and iOS
  Simulator card-entry, redaction, autofill, handoff, and clear verification
  without screen recording; the schema-validated EAS workflow remains an
  optional hosted equivalent rather than a release prerequisite.
- Added the machine-readable payment-card replay report to release-candidate
  artifacts.
- Added a payment-card maintainer skill so future changes preserve redaction,
  secure CVC, no-storage, no-gateway, and provider-owned-field rules.
- Added an IBAN showcase route, focused tests, registry integrity gate, replay
  scenarios, bundle/public API checks, package smoke coverage, and maintainer
  guidance.

## 0.1.4 - 2026-07-20

### 🛠 Breaking changes

- Updated the native module and example baseline to Expo SDK 57 and React Native
  0.86, including the Expo-required iOS and tvOS 16.4 deployment target.
- Changed `expo-localization` from an automatically installed optional
  dependency to an optional peer so Expo apps can install the SDK-compatible
  version with `npx expo install expo-localization`.

### 🎉 New features

### 🐛 Bug fixes

- Fixed clean CI and Git dependency installs by making the npm `prepare`
  lifecycle build the package before generated ESM and CommonJS entrypoints are
  required.

### 💡 Others

- Migrated the example splash configuration to the `expo-splash-screen` config
  plugin and enabled React Compiler after a 46/46 component health check.
- Adopted the Expo SDK 57 TypeScript toolchain and its stricter unchecked-index
  validation without weakening the shared compiler configuration.
- Updated the example Metro boundary for SDK 57 production exports, added the
  SDK-compatible `react-native-web`, and verified iOS, Android, and web bundles.
- Kept the TypeScript Jest transform ahead of the broader Babel transform used
  by `expo-module-scripts` 56 so the existing test suite remains executable.

## 0.1.3 - 2026-05-13

### 🛠 Breaking changes

### 🎉 New features

### 🐛 Bug fixes

- Kept `minorUnits` money entry tied to the currency registry minor-unit scale
  even when display fraction options are overridden.
- Prevented unit input profiles from rendering whole measurement values as
  money-like fixed-decimal text, so area examples such as `1500 m²` stay `1500`
  instead of `1500,00`.
- Disabled decimal entry by default for unit profiles whose registry-backed
  fraction default is `0`, such as `byte`.
- Made money formatting use the currency registry minor unit by default instead
  of trusting a caller-supplied `MoneyValue.scale` field.
- Added a unit value integrity guard so formatting, conversion, locale
  preference, and best-fit helpers reject values whose `dimension` does not
  match the registered unit code.
- Kept invalid unit input configuration inside `NumberInputState` as a typed
  invalid state instead of allowing the error to escape the input boundary.
- Prevented typed external input values from being silently reinterpreted across
  explicit money currency, unit code, or mode boundaries.
- Revalidated controlled input state when semantic identity options change, so
  a stable `value` cannot leak across updated `currency`, `unit`, or `mode`
  props.
- Renormalized scientific and engineering notation after coefficient rounding,
  preventing outputs such as `10.0E2` or `1000E3`.
- Rejected misplaced or duplicate percent markers during percent parsing, so
  malformed input such as `12%5` cannot be silently reinterpreted as a valid
  percentage.
- Applied unit dimension validation when `parseUnit` falls back to an explicit
  `unit` option for suffixless text.
- Exported `app.plugin.js` and the direct config-plugin subpath from the package
  export map, so Expo apps can use `"plugins": ["expo-numerator"]` without the
  resolver falling back to the root JavaScript API.

### 💡 Others

- Expanded input replay, value-format smoke, unit registry smoke, focused Jest
  and deterministic property coverage, plus public docs for money/unit input
  display policy, controlled input identity changes, percent marker validation,
  scientific notation rollover, unit parse fallback validation, and unit value
  boundary hardening.
- Added packed-package smoke and release-readiness checks for the config plugin,
  native module files, and Expo module metadata.

## 0.1.2 - 2026-05-10

### 🛠 Breaking changes

### 🎉 New features

- Added provider-independent phone verification state and server contract
  helpers for OTP flows without bundling SMS provider logic or credentials.
- Added styles-free `PhoneOtpInput` and `usePhoneVerification` surfaces for
  React Native OTP entry without coupling the package to an SMS provider.
- Expanded the `/phone` showcase with a simulated OTP verification flow,
  backend/provider contract table, and stable selectors for device smoke tests.
- Added provider-independent phone verification check/resend request helpers
  with idempotency, rate-limit keys, scoped rate-limit fields, and non-secret
  client context.
- Bounded phone verification policy values to safer OTP defaults, including a
  six-digit default minimum, explicit `allowShortCode` opt-in for four-digit
  compatibility flows, 10-minute maximum validity window, resend-delay floor,
  and NIST-aligned failed-attempt upper bound.

### 🐛 Bug fixes

- Prevented duplicate `PhoneOtpInput` completion callbacks when controlled
  state updates follow a completed code entry.

### 💡 Others

## 0.1.1 - 2026-05-09

### 🛠 Breaking changes

### 🎉 New features

- Added `expo-numerator/phone` as a first-class public domain with E.164
  parsing, RFC 3966 formatting, mobile-first validation, global country
  metadata, phone input state helpers, `PhoneInput`, and `PhoneCountryPicker`.
- Added checked-in phone metadata generated from Google libphonenumber metadata
  with `lite`, `mobile`, and `max` profile size reporting.
- Added richer phone type detection, typed phone examples, profile-aware
  `metadataProfile` options, and `getPhoneMetadataInfo(profile)`.
- Added libphonenumber-backed `availableFormats`, international formatting
  rules, national-prefix formatting, and digit-index caret handling for
  stronger as-you-type behavior.
- Added dev-only phone oracle coverage with `google-libphonenumber` and
  `libphonenumber-js` parity smoke tests.
- Added the `/phone` showcase route with profile switching, country sheet
  picker, as-you-type demo, output table, and type detection table.

- Added package release preparation for `0.1.1`.

- Scaffolded `expo-numerator` as a standalone Expo Module package.
- Added Foundation+Core public API for decimal, money, percent, unit, rounding,
  currency registry, typed errors, starter locale data, and digit maps.
- Added non-throwing `safeDecimal`, `safeMoney`, `safePercent`, and `safeUnit`
  result APIs.
- Added crash-safe optional native metadata stubs for iOS, Android, and web.
- Added a phase plan for the next decimal, locale, format, parse, input, and
  Expo integration milestones.
- Added locale registry, locale resolution, digit normalization, and grouping
  validation APIs for the Locale and Symbol Engine phase.
- Added string-based `formatNumber`, `formatMoney`, `formatPercent`, and
  unified `format` APIs for the Format Alpha phase.
- Added scientific and engineering notation alpha support plus
  `formatNumberToParts`.
- Added CLDR-lite compact notation formatting with generated short/long compact
  patterns for the curated locale seed, including Indian and East Asian compact
  scale families.
- Added `parseNumber`, `parseMoney`, `parsePercent`, and unified `parse` APIs
  with strict/loose parsing modes for the Parse Alpha phase.
- Added non-throwing `safeParseNumber`, `safeParseMoney`, `safeParsePercent`,
  and unified `safeParse` APIs for typed parser failures.
- Added registered currency listing helpers for parser validation and registry
  introspection.
- Added pure number input state helpers and the headless `useNumberInput` hook
  for the first React Native Input phase.
- Added a styles-free `NumberInput` component that lazy-loads React Native
  `TextInput` at render time and keeps package root imports Node-testable.
- Added `applyNumberInputNativeTextChange` for diff-based React Native
  `TextInput.onChangeText` caret handling.
- Added Input v2 mode and lifecycle state for decimal, money, percent, and unit
  values, including `defaultValue`/controlled `value`, dirty/focus tracking,
  commit, and reset helpers.
- Added `formatWhileEditing` for banking-style live grouped input while keeping
  the existing plain-editing and blur-formatting model available.
- Added money `entryMode` profiles for plain, live grouped end-locked,
  minor-unit, and integer-major financial entry flows.
- Added `npm run input:replay` and JSON replay fixtures for CI-safe input
  scenario verification.
- Expanded input replay smoke to cover public money, percent, integer, and unit
  input profiles against the built package.
- Added `createExpoNumerator`, `NumeratorProvider`, `useNumerator`, optional
  `expo-localization` discovery, native metadata fallback accessors, and a
  no-op Expo config plugin for the Expo Integration phase.
- Added a CLDR-lite generator, generated locale registry seed, deterministic
  property tests, bundle budget checks, and local benchmark script for the
  hardening phase.
- Expanded the CLDR-lite seed to 17 curated locales and moved percent
  prefix/suffix placement into generated locale data.
- Added generated CLDR-lite currency symbol placement patterns and Intl parity
  snapshots for prefix/suffix money formatting across curated locales.
- Added generated ESM `.mjs` and CJS `.cjs` publish entrypoint trees plus a
  packed-package smoke test for ESM import, CJS require, and package metadata.
- Added release-candidate package checklist documentation and stricter packed
  content smoke checks.
- Added a measurement unit registry, canonical unit values with dimensions,
  `formatUnit`, `parseUnit`, `safeParseUnit`, and unit registry helpers.
- Added `convertUnit` and `canConvertUnit` for linear same-dimension unit
  conversions without JavaScript number conversion.
- Added offset-aware Celsius, Fahrenheit, and Kelvin conversion through the same
  unit conversion engine.
- Expanded measurement coverage with angle, acceleration, force, torque,
  density, electric current, electric potential, and additional real-world
  length/area/volume/mass/time/speed/data/frequency/energy/power/pressure
  units.
- Added locale-aware unit system preferences and `convertUnitForLocale` for
  metric, US, and UK measurement display profiles.
- Added `formatUnitForLocale` for one-call locale preference conversion and
  formatted unit output.
- Added `convertUnitToBestFit`, `formatUnitBestFit`, and best-fit unit
  candidates for magnitude-aware display scaling.
- Added registry hardening tests for unit alias collisions, locale preference
  dimensions, best-fit candidates, and packaged alias smoke coverage.
- Added `npm run unit:registry` and wired it into `npm run hardening` for
  build-output unit registry integrity checks.
- Added `npm run api:surface` and wired it into `npm run hardening` to lock CJS,
  ESM, declaration, package metadata, and forbidden scaffold exports.
- Tightened `api:surface` so CJS and ESM runtime exports must match the exact
  public manifest without unmanifested exports.
- Added `npm run value-format:smoke` and wired it into `npm run hardening` for
  built-package value invariants, formatting matrices, parts, and locale
  roundtrips.
- Added `npm run --silent value-format:report` for grouped JSON value/format
  smoke output and package-level tests for the report script wiring.
- Added `npm run --silent input:replay:report` and `npm run report:contracts`
  to validate machine-readable smoke reports before release.
- Added `npm run --silent benchmark:report` and `npm run benchmark:budget` so
  decimal, rounding, format, and parse performance evidence is CI-checkable.
- Added `npm run expo:check` and `npm run example:expo-check`, then wired
  example TypeScript plus root/example Expo dependency checks into hardening.
- Added string-engine `addDecimal`, `subtractDecimal`, `multiplyDecimal`, and
  explicit-scale `divideDecimal` APIs.
- Added `toMinorUnits` and `fromMinorUnits` for strict or explicitly rounded
  money minor-unit policy.
- Added `allocateMinorUnits` and `allocateMoney` for deterministic
  largest-remainder allocation without losing minor-unit totals.
- Added `npm run arithmetic:smoke` and wired it into hardening for built-package
  decimal arithmetic and money policy checks.
- Added `createMoneyInputOptions` for registry-backed money input profiles.
- Added `createPercentInputOptions` and `createIntegerInputOptions` for reusable
  percent and integer input profiles.
- Added `createUnitInputOptions` for reusable unit input profiles.
- Expanded the built-in ISO 4217 currency seed to 150+ active numeric/minor-unit
  entries, including zero-, three-, and four-minor-unit currencies.
- Added `npm run currency:registry` and wired it into `npm run hardening` for
  built-package currency metadata, minor-unit, numeric-code, and parser smoke
  checks.
- Added `createNumerator` as a simple locale-bound domain facade for common
  money, decimal, percent, unit, input, and locale workflows.
- Added ready-made `MoneyInput`, `PercentInput`, `IntegerInput`, and
  `UnitInput` components on top of the shared React Native input engine.
- Added domain subpath exports for focused imports across `core`, `money`,
  `rounding`, `locale`, `format`, `parse`, `unit`, `input`, and `expo`.
- Added repo-local agent skills, startup instructions, and `npm run skills:check`
  to keep consumer usage plus maintainer architecture, domain, example, and
  release rules discoverable.
- Added `skills/README.md` and `CLAUDE.md` so Codex and Claude setup instructions
  share the same consumer/maintainer skill routing.
- Added `npm run skills:install:*` commands for dry-run install checks, Codex
  global skill installation, and Claude repo-local setup verification.
- Added official consumer documentation under `docs/README.md`, `docs/API.md`,
  `docs/USAGE.md`, and `docs/INTEGRATION.md`, plus `npm run docs:check`.
- Moved internal phase planning out of the public docs surface and added
  `docs/ROADMAP.md` plus gitignore rules for private planning notes.
- Added explicit example app dependency installation to CI, release-candidate,
  and publish workflows so Expo Router example typecheck passes in clean
  checkout environments.
- Updated GitHub Actions workflows from Node.js 20 to Node.js 22 LTS for the
  Expo SDK 55 CI, release-candidate, and publish gates.
- Added GitHub Actions CI, release-candidate validation, npm publish, and
  GitHub Release workflows with centralized release readiness checks.

### 🐛 Bug fixes

- Fixed the Parse showcase so active-locale examples are generated from the
  locale formatter and rendered through safe parse APIs instead of throwing
  during route render for non-US locales.

### 💡 Others

- Replaced generated example module/view boilerplate with a numeric engine demo.
- Rebuilt the example app as a professional page-based showcase and test center
  for values, formatting, parsing, input, Expo integration, and hardening.
- Expanded Values and Format showcase pages with canonical value invariants,
  safe failures, minor-unit exactness, locale roundtrips, and money/percent/unit
  formatting matrices.
- Added value/format smoke visibility to the Hardening showcase page and locked
  the new gate into package contract tests.
- Expanded the example app with dedicated locale, rounding, typed error, and
  package contract pages for page-level manual and automated coverage.
- Added a showcase contract check that keeps route files, Stack screens, screen
  selectors, and selector documentation aligned.
- Tightened the showcase contract to validate Input Lab and Currency Lab
  selectors, including template-generated `testID` values.
- Expanded the Input Lab with live money, percent, unit, and integer-constrained
  input definitions so format/parse/value options are visible in the example.
- Expanded the Package showcase to exercise domain subpath imports inside the
  Expo Router example app.
- Added a dedicated Units showcase page for length, area, volume, mass, aliases,
  localized display, and typed unit parse failures.
- Added a dedicated Currency showcase page for registry coverage, ISO
  minor-unit behavior, symbol mismatch guards, and locale-bound money display.
- Expanded the Currency showcase with search and minor-unit filters for
  registry smoke testing.
- Migrated the example app to Expo Router with route-level pages and safe-area
  aware scroll surfaces.
- Added MIT license and package metadata for the npm standalone package.
- Aligned the root package and example app with the Expo SDK 55 dependency
  matrix.
- Removed SDK 54-era example webpack/babel config and the removed
  `newArchEnabled` app config flag.
- Expanded decimal reliability fixtures and rounding mode coverage.
- Added locale, numbering-system, and grouping validation tests.
- Added CLDR-lite coverage tests for European spacing, Arabic/Persian
  separators and digits, Indian grouping, and locale percent affixes.
- Added deterministic format tests for `en-US`, `tr-TR`, `en-IN`, currency
  minor units, accounting negatives, and percent formatting.
- Added parse tests for localized grouping, non-Latin digits, strict grouping
  failures, currency mismatch detection, accounting negatives, percent values,
  and format/parse roundtrips.
- Added input engine tests for paste, deletion, negative toggle, blur
  formatting, partial text, digit normalization, and integer-only constraints.
- Added a caret acceptance matrix covering insertion, replacement, locale
  decimal mapping, pasted minus signs, max length, and boundary deletion.
- Added input acceptance documentation and stable example app selectors for
  device-level input smoke tests.
- Added input replay smoke to `npm run hardening`.
- Added Expo integration and config plugin tests, and updated the example app to
  demonstrate provider-bound formatting plus `NumberInput`.
- Added hardening scripts to `prepublishOnly` through `npm run hardening`.
- Added `npm run release:check` for package metadata, lockfile, tag, docs, and
  npm tarball readiness validation.
- Added Expo Doctor for the example app to the hardening gate.
- Added package export tests for ESM, CJS, and Metro source entrypoint
  declarations.
- Added public error contract documentation for throwing and safe APIs.
- Pointed package homepage metadata at the npm package documentation surface to
  avoid Expo prepare/readme homepage warnings.
