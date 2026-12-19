# Security Policy

`expo-numerator` formats and parses money, payment-card and IBAN data in
React Native apps, so security reports get priority over all other work.

## Supported versions

Before 1.0, only the latest minor release line receives fixes.

| Version | Supported |
|---|---|
| 0.2.x (latest) | ✅ |
| < 0.2 | ❌ upgrade to the latest release |

Security fixes ship as a patch release of the latest minor version and are
listed in [CHANGELOG.md](CHANGELOG.md).

## Reporting a vulnerability

**Please do not open a public issue, pull request or discussion for a
security problem.**

Report it privately through GitHub:
[**Report a vulnerability**](https://github.com/Madraka/expo-numerator/security/advisories/new)
(repository **Security** tab → **Advisories** → **Report a vulnerability**).

Please include:

- the affected version(s) and entry point (for example `expo-numerator/payment-card`);
- a minimal reproduction (input text, options and observed output);
- the impact you expect: data exposure, wrong amounts, bypassed validation,
  denial of service and so on.

## What to expect

This is a volunteer-maintained project. The goals are:

- an acknowledgement within **3 business days**;
- an initial assessment, with a severity and a planned fix version, within
  **7 days**;
- a fix developed in a private fork or advisory and released before details
  are made public; the advisory credits you unless you prefer otherwise.

## Scope

In scope:

- the published npm package: JavaScript/TypeScript sources, the native Expo
  module and the config plugin;
- incorrect money, decimal, rounding or allocation results that silently
  change amounts;
- leaks of raw payment-card or IBAN data through logs, callbacks, accessibility
  labels or props, against the guarantees in
  [docs/PAYMENT_CARD_SECURITY.md](docs/PAYMENT_CARD_SECURITY.md);
- denial of service from crafted input (pathological lengths, exponential
  parsing).

Out of scope:

- the `example/` showcase app;
- vulnerabilities that apply only to development dependencies (`npm audit`
  without `--omit=dev`) and never reach the published package;
- PCI DSS compliance of an app as a whole. `PaymentCardInput` does not
  tokenize, charge or store card data; see the payment-card security guide.
