#!/usr/bin/env node

const assert = require("node:assert/strict");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");
const card = require(path.join(
  repoRoot,
  "build",
  "cjs",
  "payment-card",
  "index.cjs"
));
const input = require(path.join(
  repoRoot,
  "build",
  "cjs",
  "payment-card",
  "paymentCardInputState.cjs"
));

const NOW = new Date(2026, 6, 20);
const VISA_TEST_NUMBER = "4242424242424242";
const AMEX_TEST_NUMBER = "378282246310005";

const selectors = Object.freeze({
  number: "expo-numerator-card-number-input",
  expiry: "expo-numerator-card-expiry-input",
  securityCode: "expo-numerator-card-cvc-input",
  redactedState: "expo-numerator-card-redacted-state",
  clear: "expo-numerator-card-clear",
});

const scenarios = [
  {
    name: "paste and caret grouping",
    replay() {
      const state = input.applyPaymentCardNumberNativeTextChange(
        input.createPaymentCardInputState(),
        "٤٢٤٢-٤٢٤٢ ٤٢٤٢ ٤٢٤٢"
      );

      return {
        digitCount: state.numberDigits.length,
        grouping: state.numberText.split(" ").map((group) => group.length),
        last4: card.getPaymentCardLast4(state.numberDigits),
        selection: state.numberSelection,
      };
    },
    expected: {
      digitCount: 16,
      grouping: [4, 4, 4, 4],
      last4: "4242",
      selection: { start: 19, end: 19 },
    },
  },
  {
    name: "transient formatted caret synchronization",
    replay() {
      const formatted = input.applyPaymentCardNumberNativeTextChange(
        input.createPaymentCardInputState(),
        "42424"
      );
      const staleSelection = input.setPaymentCardInputSelection(
        formatted,
        "number",
        { start: 5, end: 5 }
      );
      const acknowledged = input.setPaymentCardInputSelection(
        formatted,
        "number",
        formatted.numberSelection
      );

      return {
        grouping: formatted.numberText.split(" ").map((group) => group.length),
        desiredSelection: formatted.numberSelection,
        ignoredStaleSelection: staleSelection === formatted,
        syncBeforeAcknowledgement: formatted.selectionSyncField,
        syncAfterAcknowledgement: acknowledged.selectionSyncField,
      };
    },
    expected: {
      grouping: [4, 1],
      desiredSelection: { start: 6, end: 6 },
      ignoredStaleSelection: true,
      syncBeforeAcknowledgement: "number",
      syncAfterAcknowledgement: null,
    },
  },
  {
    name: "blur mask and focus reveal",
    replay() {
      const entered = input.applyPaymentCardNumberText(
        input.createPaymentCardInputState(),
        VISA_TEST_NUMBER
      );
      const blurred = input.blurPaymentCardInputField(entered, "number");
      const expiryFocused = input.focusPaymentCardInputField(blurred, "expiry");
      const numberFocused = input.focusPaymentCardInputField(
        expiryFocused,
        "number"
      );

      return {
        blurred: blurred.numberText,
        staysMaskedOutsideNumber: expiryFocused.numberText,
        revealedGrouping: numberFocused.numberText
          .split(" ")
          .map((group) => group.length),
      };
    },
    expected: {
      blurred: "•••• 4242",
      staysMaskedOutsideNumber: "•••• 4242",
      revealedGrouping: [4, 4, 4, 4],
    },
  },
  {
    name: "brand adapter and alternate grouping",
    replay() {
      const options = { brandResolver: resolveTestBrand, now: NOW };
      const state = input.applyPaymentCardNumberText(
        input.createPaymentCardInputState(),
        AMEX_TEST_NUMBER,
        undefined,
        options
      );
      const committed = input.commitPaymentCardInputState(state, options);
      const publicState = input.getPaymentCardInputPublicState(
        committed,
        options
      );

      return {
        brand: publicState.number.brand,
        digitCount: publicState.number.digitCount,
        grouping: state.numberText.split(" ").map((group) => group.length),
        last4: publicState.number.last4,
      };
    },
    expected: {
      brand: "American Express",
      digitCount: 15,
      grouping: [4, 6, 5],
      last4: "0005",
    },
  },
  {
    name: "full-year expiry autofill normalization",
    replay() {
      const values = ["12/2030", "12 2030", "122030", "2030-12", "٢٠٣٠-١٢"];

      return values.map((value) => {
        const state = input.applyPaymentCardExpiryNativeTextChange(
          input.createPaymentCardInputState(),
          value
        );
        const publicState = input.getPaymentCardInputPublicState(state, {
          now: NOW,
        });

        return {
          text: state.expiryText,
          month: publicState.expiry.month,
          year: publicState.expiry.year,
          status: publicState.expiry.status,
        };
      });
    },
    expected: Array.from({ length: 5 }, () => ({
      text: "12/30",
      month: 12,
      year: 2030,
      status: "complete",
    })),
  },
  {
    name: "explicit handoff and clear",
    replay() {
      let state = input.applyPaymentCardNumberNativeTextChange(
        input.createPaymentCardInputState(),
        VISA_TEST_NUMBER
      );
      state = input.applyPaymentCardExpiryNativeTextChange(state, "1230");
      state = input.applyPaymentCardSecurityCodeNativeTextChange(state, "123");
      state = input.commitPaymentCardInputState(state);

      const publicState = input.getPaymentCardInputPublicState(state, {
        now: NOW,
      });
      const sensitive = input.readPaymentCardSensitiveDetails(state, {
        now: NOW,
      });
      const cleared = input.clearPaymentCardInputState();
      const clearedPublicState = input.getPaymentCardInputPublicState(cleared, {
        now: NOW,
      });

      return {
        complete: publicState.isComplete,
        last4: publicState.number.last4,
        sensitiveAccess: sensitive === null ? "blocked" : "explicit-only",
        sensitiveLengths:
          sensitive === null
            ? null
            : {
                number: sensitive.number.length,
                securityCode: sensitive.securityCode.length,
              },
        cleared: {
          complete: clearedPublicState.isComplete,
          last4: clearedPublicState.number.last4,
        },
      };
    },
    expected: {
      complete: true,
      last4: "4242",
      sensitiveAccess: "explicit-only",
      sensitiveLengths: { number: 16, securityCode: 3 },
      cleared: { complete: false, last4: null },
    },
  },
];

function main() {
  const results = scenarios.map((scenario) => {
    const actual = scenario.replay();
    assert.deepEqual(actual, scenario.expected, scenario.name);

    return {
      name: scenario.name,
      passed: true,
      actual,
      expected: scenario.expected,
    };
  });
  const report = { selectors, scenarios: results };
  const serialized = JSON.stringify(report);

  assert.equal(serialized.includes(VISA_TEST_NUMBER), false);
  assert.equal(serialized.includes(AMEX_TEST_NUMBER), false);

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(`Payment-card replay passed (${results.length} scenarios).`);
}

function resolveTestBrand(digits) {
  return digits.startsWith("37")
    ? {
        brand: "American Express",
        grouping: [4, 6, 5],
        numberLengths: [15],
        securityCodeLengths: [4],
      }
    : null;
}

main();
