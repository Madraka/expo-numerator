#!/usr/bin/env node

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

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

const PAN = "4242424242424241";
const VALID_PAN = "4242424242424242";
const SECURITY_CODE = "987";

function main() {
  assertRedactedRuntimeState();
  assertTemporalRedaction();
  assertDisplayBoundary();
  assertComponentBoundary();
  assertPublicTypeBoundary();
  assertExampleBoundary();
  console.log("Payment-card security contract passed.");
}

function assertRedactedRuntimeState() {
  let state = input.applyPaymentCardNumberText(
    input.createPaymentCardInputState(),
    PAN
  );
  state = input.applyPaymentCardExpiryText(state, "1230");
  state = input.applyPaymentCardSecurityCodeText(state, SECURITY_CODE);
  state = input.commitPaymentCardInputState(state);
  const publicState = input.getPaymentCardInputPublicState(state, {
    now: new Date(2026, 6, 20),
  });
  const serialized = JSON.stringify(publicState);

  assert.equal(serialized.includes(PAN), false, "public state exposed PAN");
  assert.equal(
    serialized.includes(SECURITY_CODE),
    false,
    "public state exposed security code"
  );
  assert.equal(publicState.number.last4, null);
  assert.equal(publicState.error?.code, "INVALID_PAYMENT_CARD_NUMBER");
  assert.equal(JSON.stringify(publicState.error?.details).includes(PAN), false);
}

function assertTemporalRedaction() {
  const options = {
    acceptedNumberLengths: [16],
    now: new Date(2026, 6, 20),
  };
  let state = input.focusPaymentCardInputField(
    input.createPaymentCardInputState(),
    "number",
    options
  );
  const published = [];

  for (let length = 1; length <= VALID_PAN.length; length += 1) {
    state = input.applyPaymentCardNumberText(
      state,
      VALID_PAN.slice(0, length),
      undefined,
      options
    );
    published.push(input.getPaymentCardInputPublicState(state, options));
  }

  assert.equal(
    published.every((snapshot) => snapshot.number.last4 === null),
    true,
    "callback history exposed rolling last-four windows"
  );
  assert.equal(
    JSON.stringify(published).includes(VALID_PAN),
    false,
    "callback history exposed PAN"
  );

  const committed = input.commitPaymentCardInputState(state, options);
  const finalState = input.getPaymentCardInputPublicState(committed, options);

  assert.equal(finalState.number.last4, "4242");
  assert.equal(finalState.number.passesChecksum, true);
}

function assertDisplayBoundary() {
  const compact = card.maskPaymentCardNumber(PAN);
  const grouped = card.maskPaymentCardNumber(PAN, { style: "grouped" });

  assert.equal(compact, "•••• 4241");
  assert.equal(grouped, "•••• •••• •••• 4241");
  assert.equal(compact.includes(PAN.slice(0, -4)), false);
  assert.throws(
    () => card.maskPaymentCardNumber(PAN, { visibleEnd: 5 }),
    (error) => error?.code === "INVALID_PAYMENT_CARD_NUMBER"
  );
}

function assertComponentBoundary() {
  const component = read("src/payment-card/PaymentCardInput.tsx");
  const publicIndex = read("src/payment-card/index.ts");

  for (const protectedProp of [
    '"defaultValue"',
    '"disableFullscreenUI"',
    '"disableKeyboardShortcuts"',
    '"onChange"',
    '"onChangeText"',
    '"secureTextEntry"',
    '"value"',
  ]) {
    assert.equal(
      component.includes(protectedProp),
      true,
      `component does not protect ${protectedProp}`
    );
  }

  for (const rawTextCallback of [
    '"onChange"',
    '"onEndEditing"',
    '"onKeyPress"',
    '"onSubmitEditing"',
  ]) {
    assert.equal(
      component.includes(rawTextCallback),
      true,
      `component does not list ${rawTextCallback} as protected`
    );
  }

  // Protected props must be removed at runtime, not only omitted in types.
  for (const field of ["Number", "Expiry", "SecurityCode"]) {
    assert.equal(
      component.includes(`...safe${field}InputProps`),
      true,
      `${field} field props are spread without runtime stripping`
    );
  }
  assert.equal(component.includes("stripProtectedTextInputProps"), true);
  assert.equal(
    /validate\(\) \{[\s\S]*?numberRef\.current\?\.blur\(\);[\s\S]*?input\.validate\(\)/.test(
      component
    ),
    true,
    "validate() must blur native fields before committing"
  );

  assert.equal(component.includes("secureTextEntry: true"), true);
  assert.equal(component.includes("disableFullscreenUI: true"), true);
  assert.equal(
    component.includes("supportsPaymentCardKeyboardShortcutControl"),
    true
  );
  assert.equal(
    component.includes("...sensitiveKeyboardShortcutProps"),
    true
  );
  assert.equal(
    component.includes("getPaymentCardInputPublicStateSignature"),
    true
  );
  assert.equal(
    component.includes("contextMenuHidden: !allowClipboardActions"),
    true
  );
  assert.equal(publicIndex.includes("usePaymentCardInput"), false);
  assert.equal(publicIndex.includes("PaymentCardInputFieldState"), false);
  assert.equal(
    component.includes('input.state.selectionSyncField === "number"'),
    true
  );
}

function assertPublicTypeBoundary() {
  const fixture = path.join(
    repoRoot,
    "scripts",
    "fixtures",
    "payment-card-public-types.ts"
  );
  const program = ts.createProgram([fixture], {
    esModuleInterop: true,
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.Node16,
    moduleResolution: ts.ModuleResolutionKind.Node16,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    target: ts.ScriptTarget.ES2020,
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);

  assert.equal(
    diagnostics.length,
    0,
    diagnostics
      .map((diagnostic) =>
        ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")
      )
      .join("\n")
  );
}

function assertExampleBoundary() {
  const example = read("example/src/showcase/pages/payment-card-page.tsx");

  for (const forbidden of [
    "console.",
    "AsyncStorage",
    "SecureStore",
    "JSON.stringify(details)",
  ]) {
    assert.equal(
      example.includes(forbidden),
      false,
      `example contains forbidden sensitive-data path: ${forbidden}`
    );
  }

  assert.equal(example.includes("inputRef.current?.clear()"), true);
  assert.equal(example.includes("preventScreenCaptureAsync"), true);
  assert.equal(example.includes("enableAppSwitcherProtectionAsync"), true);
  assert.equal(
    example.includes("style: [showcaseStyles.input, styles.numberInput]"),
    true
  );
  assert.equal(example.includes('flexBasis: "100%"'), true);
  assert.equal(example.includes('minWidth: "100%"'), true);
  assert.equal(example.includes('width: "100%"'), true);
}

function read(file) {
  return fs.readFileSync(path.join(repoRoot, file), "utf8");
}

main();
