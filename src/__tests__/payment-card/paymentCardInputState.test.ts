import {
  applyPaymentCardExpiryText,
  applyPaymentCardExpiryNativeTextChange,
  applyPaymentCardNumberNativeTextChange,
  applyPaymentCardNumberText,
  applyPaymentCardSecurityCodeText,
  applyPaymentCardSecurityCodeNativeTextChange,
  blurPaymentCardInputField,
  clearPaymentCardInputState,
  commitPaymentCardInputState,
  createPaymentCardInputState,
  focusPaymentCardInputField,
  getPaymentCardInputPublicState,
  getPaymentCardInputPublicStateSignature,
  readPaymentCardSensitiveDetails,
  setPaymentCardInputSelection,
} from "../../payment-card/paymentCardInputState";
import type {
  PaymentCardBrandResolver,
  PaymentCardInputFieldState,
} from "../../payment-card/paymentCardTypes";

const NOW = new Date(2026, 6, 20);
const VISA_TEST_NUMBER = "4242424242424242";
const AMEX_TEST_NUMBER = "378282246310005";

describe("payment-card input state", () => {
  it("keeps the expiry incomplete while a four-digit year is being typed", () => {
    const options = { now: new Date(2026, 10, 15) };
    let state = focusPaymentCardInputField(
      createPaymentCardInputState(),
      "expiry",
      options,
    );

    state = applyPaymentCardExpiryText(state, "12/20");
    expect(getPaymentCardInputPublicState(state, options).expiry.status).toBe(
      "incomplete",
    );

    state = applyPaymentCardExpiryText(state, "12/2030");
    expect(getPaymentCardInputPublicState(state, options).expiry.status).toBe(
      "complete",
    );
  });

  it("formats pasted Unicode digits and places the caret after the same digit", () => {
    const state = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      "٤٢٤٢-٤٢٤٢ ٤٢٤٢ ٤٢٤٢",
      { start: 9, end: 9 },
    );

    expect(state.numberDigits).toBe(VISA_TEST_NUMBER);
    expect(state.numberText).toBe("4242 4242 4242 4242");
    expect(state.numberSelection).toEqual({ start: 9, end: 9 });
  });

  it("preserves caret intent for mid-string insert and deletion replays", () => {
    const inserted = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      "42425 4242",
      { start: 5, end: 5 },
    );
    const deleted = applyPaymentCardNumberText(inserted, "4242 4242", {
      start: 4,
      end: 4,
    });

    expect(inserted.numberText).toBe("4242 5424 2");
    expect(inserted.numberSelection).toEqual({ start: 6, end: 6 });
    expect(deleted.numberText).toBe("4242 4242");
    expect(deleted.numberSelection).toEqual({ start: 4, end: 4 });
  });

  it("infers native append, mid-string insert, replacement, and backspace carets", () => {
    const initial = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      "42424242",
    );
    const appended = applyPaymentCardNumberNativeTextChange(
      initial,
      "4242 42429",
    );
    const inserted = applyPaymentCardNumberNativeTextChange(
      initial,
      "42429 4242",
    );
    const replaced = applyPaymentCardNumberNativeTextChange(initial, "4242 9");
    const deleted = applyPaymentCardNumberNativeTextChange(initial, "4242 424");

    expect(appended.numberSelection).toEqual({ start: 11, end: 11 });
    expect(inserted.numberText).toBe("4242 9424 2");
    expect(inserted.numberSelection).toEqual({ start: 6, end: 6 });
    expect(replaced.numberSelection).toEqual({ start: 6, end: 6 });
    expect(deleted.numberSelection).toEqual({ start: 8, end: 8 });
  });

  it("controls native selection only while a formatter-inserted separator is acknowledged", () => {
    const formatted = applyPaymentCardNumberNativeTextChange(
      createPaymentCardInputState(),
      "42424",
    );
    const staleNativeSelection = setPaymentCardInputSelection(
      formatted,
      "number",
      { start: 5, end: 5 },
    );
    const acknowledged = setPaymentCardInputSelection(
      formatted,
      "number",
      formatted.numberSelection,
    );
    const duplicateAcknowledgement = setPaymentCardInputSelection(
      acknowledged,
      "number",
      acknowledged.numberSelection,
    );
    const nextNativeEdit = applyPaymentCardNumberNativeTextChange(
      acknowledged,
      "4242 42",
    );

    expect(formatted.numberText).toBe("4242 4");
    expect(formatted.numberSelection).toEqual({ start: 6, end: 6 });
    expect(formatted.selectionSyncField).toBe("number");
    expect(staleNativeSelection).toBe(formatted);
    expect(acknowledged.selectionSyncField).toBeNull();
    expect(duplicateAcknowledgement).toBe(acknowledged);
    expect(nextNativeEdit.numberSelection).toEqual({ start: 7, end: 7 });
    expect(nextNativeEdit.selectionSyncField).toBeNull();
  });

  it("uses the same transient selection sync for expiry separators", () => {
    const formatted = applyPaymentCardExpiryNativeTextChange(
      createPaymentCardInputState(),
      "123",
    );
    const acknowledged = setPaymentCardInputSelection(
      formatted,
      "expiry",
      formatted.expirySelection,
    );

    expect(formatted.expiryText).toBe("12/3");
    expect(formatted.expirySelection).toEqual({ start: 4, end: 4 });
    expect(formatted.selectionSyncField).toBe("expiry");
    expect(acknowledged.selectionSyncField).toBeNull();
  });

  it("infers native expiry and CVC caret positions", () => {
    const expiry = applyPaymentCardExpiryText(
      createPaymentCardInputState(),
      "1230",
    );
    const expiryEdited = applyPaymentCardExpiryNativeTextChange(
      expiry,
      "11/30",
    );
    const securityCode = applyPaymentCardSecurityCodeText(expiry, "123");
    const securityCodeEdited = applyPaymentCardSecurityCodeNativeTextChange(
      securityCode,
      "193",
    );

    expect(expiryEdited.expirySelection).toEqual({ start: 2, end: 2 });
    expect(securityCodeEdited.securityCodeSelection).toEqual({
      start: 2,
      end: 2,
    });
  });

  it("masks on number blur and only reveals again when the number is focused", () => {
    const entered = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      VISA_TEST_NUMBER,
    );
    const masked = blurPaymentCardInputField(entered, "number");
    const expiryFocused = focusPaymentCardInputField(masked, "expiry");
    const numberFocused = focusPaymentCardInputField(expiryFocused, "number");

    expect(masked.numberText).toBe("•••• 4242");
    expect(expiryFocused.numberText).toBe("•••• 4242");
    expect(numberFocused.numberText).toBe("4242 4242 4242 4242");
  });

  it("ignores native empty echoes after masked and secure fields blur", () => {
    let state = focusPaymentCardInputField(
      createPaymentCardInputState(),
      "number",
    );
    state = applyPaymentCardNumberNativeTextChange(state, VISA_TEST_NUMBER);
    state = blurPaymentCardInputField(state, "number");
    const masked = applyPaymentCardNumberNativeTextChange(state, "");

    state = focusPaymentCardInputField(masked, "securityCode");
    state = applyPaymentCardSecurityCodeNativeTextChange(state, "123");
    state = blurPaymentCardInputField(state, "securityCode");
    const secured = applyPaymentCardSecurityCodeNativeTextChange(state, "");

    expect(masked.numberDigits).toBe(VISA_TEST_NUMBER);
    expect(masked.numberText).toBe("•••• 4242");
    expect(secured.securityCodeDigits).toBe("123");
  });

  it("accepts autofill-style expiry and security-code text", () => {
    let state = applyPaymentCardExpiryText(
      createPaymentCardInputState(),
      "12 / 30",
    );
    state = applyPaymentCardSecurityCodeText(state, "١٢٣");
    const publicState = getPaymentCardInputPublicState(state, { now: NOW });

    expect(state.expiryText).toBe("12/30");
    expect(state.securityCodeDigits).toBe("123");
    expect(publicState.expiry.status).toBe("complete");
    expect(publicState.securityCode.status).toBe("complete");
  });

  it.each([
    ["12/2030", "12/30"],
    ["12 2030", "12/30"],
    ["122030", "12/30"],
    ["2030-12", "12/30"],
    ["٢٠٣٠-١٢", "12/30"],
  ])("normalizes expiry autofill value %s", (value, expected) => {
    const state = applyPaymentCardExpiryNativeTextChange(
      createPaymentCardInputState(),
      value,
    );
    const publicState = getPaymentCardInputPublicState(state, { now: NOW });

    expect(state.expiryText).toBe(expected);
    expect(state.expiryDigits).toBe("1230");
    expect(state.expirySelection).toEqual({ start: 5, end: 5 });
    expect(publicState.expiry).toEqual({
      status: "complete",
      month: 12,
      year: 2030,
      expired: false,
    });
  });

  it("preserves the five-digit MMYYYY draft until the full year is entered", () => {
    let state = applyPaymentCardExpiryNativeTextChange(
      createPaymentCardInputState(),
      "1220",
    );
    state = applyPaymentCardExpiryNativeTextChange(state, "12/203");

    expect(state.expiryDigits).toBe("12203");
    expect(state.expiryText).toBe("12/203");
    expect(
      getPaymentCardInputPublicState(state, { now: NOW }).expiry.status,
    ).toBe("incomplete");

    state = applyPaymentCardExpiryNativeTextChange(state, "12/2030");

    expect(state.expiryDigits).toBe("1230");
    expect(state.expiryText).toBe("12/30");
    expect(
      getPaymentCardInputPublicState(state, { now: NOW }).expiry.status,
    ).toBe("complete");
  });

  it("keeps partial drafts tolerant until blur", () => {
    const partial = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      "424242",
    );

    expect(getPaymentCardInputPublicState(partial, { now: NOW })).toEqual(
      expect.objectContaining({
        error: null,
        number: expect.objectContaining({ status: "incomplete" }),
      }),
    );

    const touched = blurPaymentCardInputField(partial, "number");
    expect(
      getPaymentCardInputPublicState(touched, { now: NOW }).number.status,
    ).toBe("invalid");
  });

  it("keeps generic accepted lengths potentially valid until blur or commit", () => {
    let state = focusPaymentCardInputField(
      createPaymentCardInputState(),
      "number",
    );
    state = applyPaymentCardNumberText(state, VISA_TEST_NUMBER);

    expect(getPaymentCardInputPublicState(state, { now: NOW }).number).toEqual(
      expect.objectContaining({
        status: "potentiallyValid",
        last4: null,
        passesChecksum: null,
      }),
    );

    const committed = commitPaymentCardInputState(state);
    expect(
      getPaymentCardInputPublicState(committed, { now: NOW }).number,
    ).toEqual(
      expect.objectContaining({
        status: "complete",
        last4: "4242",
        passesChecksum: true,
      }),
    );
  });

  it("does not declare intermediate generic Luhn matches complete", () => {
    let state = createPaymentCardInputState();

    for (const value of [
      "424242424242",
      "42424242424242",
      "424242424242424",
      VISA_TEST_NUMBER,
      "424242424242424242",
    ]) {
      state = applyPaymentCardNumberText(state, value);
      expect(
        getPaymentCardInputPublicState(state, { now: NOW }).number.status,
      ).toBe("potentiallyValid");
    }
  });

  it("supports consumer-supplied presentation metadata without issuer lookup", () => {
    const receivedPrefixes: string[] = [];
    const resolver: PaymentCardBrandResolver = (digits) => {
      receivedPrefixes.push(digits);
      return digits.startsWith("37")
        ? {
            brand: "American Express",
            grouping: [4, 6, 5],
            numberLengths: [15],
            securityCodeLengths: [4],
          }
        : null;
    };
    const options = { brandResolver: resolver, now: NOW };
    let state = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      AMEX_TEST_NUMBER,
      undefined,
      options,
    );
    state = applyPaymentCardExpiryText(state, "1230");
    state = applyPaymentCardSecurityCodeText(state, "1234", undefined, options);
    const publicState = getPaymentCardInputPublicState(state, options);

    expect(state.numberText).toBe("3782 822463 10005");
    expect(publicState.number.brand).toBe("American Express");
    expect(publicState.isStructurallyValid).toBe(true);
    expect(receivedPrefixes.every((prefix) => prefix.length <= 8)).toBe(true);
    expect(receivedPrefixes).not.toContain(AMEX_TEST_NUMBER);
  });

  it("rejects configured number lengths outside the 12-to-19 boundary", () => {
    const state = applyPaymentCardNumberText(
      createPaymentCardInputState(),
      VISA_TEST_NUMBER,
    );

    expect(() =>
      getPaymentCardInputPublicState(state, {
        acceptedNumberLengths: [11],
        now: NOW,
      }),
    ).toThrow("INVALID_PAYMENT_CARD_NUMBER");
    const capped = applyPaymentCardNumberText(
      state,
      "42424242424242424242",
      undefined,
      { acceptedNumberLengths: [19] },
    );
    expect(capped.numberDigits).toHaveLength(19);
  });

  it("returns raw details only through explicit access after completion", () => {
    let state = commitPaymentCardInputState(createCompleteVisaState());

    expect(readPaymentCardSensitiveDetails(state, { now: NOW })).toEqual({
      number: VISA_TEST_NUMBER,
      expiryMonth: 12,
      expiryYear: 2030,
      securityCode: "123",
    });

    state = applyPaymentCardSecurityCodeText(state, "12");
    expect(readPaymentCardSensitiveDetails(state, { now: NOW })).toBeNull();
  });

  it("never includes PAN or CVC in normal state or typed errors", () => {
    let state = createCompleteVisaState();
    state = applyPaymentCardNumberText(state, "4242424242424241");
    state = commitPaymentCardInputState(state);
    const publicState = getPaymentCardInputPublicState(state, { now: NOW });
    const serialized = JSON.stringify(publicState);

    expect(serialized).not.toContain("4242424242424241");
    expect(serialized).not.toContain("123");
    expect(publicState.number.last4).toBeNull();
    expect(publicState.error?.code).toBe("INVALID_PAYMENT_CARD_NUMBER");
  });

  it("uses a stable signature for semantically equal redacted state", () => {
    const first = getPaymentCardInputPublicState(
      createPaymentCardInputState(),
      { now: NOW },
    );
    const second = getPaymentCardInputPublicState(
      createPaymentCardInputState(),
      { now: new Date(NOW) },
    );

    expect(getPaymentCardInputPublicStateSignature(first)).toBe(
      getPaymentCardInputPublicStateSignature(second),
    );
  });

  it("does not expose rolling last-four windows while the number is entered", () => {
    let state = focusPaymentCardInputField(
      createPaymentCardInputState(),
      "number",
    );
    const publishedLast4: (string | null)[] = [];

    for (let length = 1; length <= VISA_TEST_NUMBER.length; length += 1) {
      state = applyPaymentCardNumberText(
        state,
        VISA_TEST_NUMBER.slice(0, length),
        undefined,
        { acceptedNumberLengths: [16] },
      );
      publishedLast4.push(
        getPaymentCardInputPublicState(state, {
          acceptedNumberLengths: [16],
          now: NOW,
        }).number.last4,
      );
    }

    expect(publishedLast4.every((last4) => last4 === null)).toBe(true);

    const blurred = blurPaymentCardInputField(state, "number", {
      acceptedNumberLengths: [16],
    });
    expect(
      getPaymentCardInputPublicState(blurred, {
        acceptedNumberLengths: [16],
        now: NOW,
      }).number.last4,
    ).toBe("4242");
  });

  it("clears every sensitive and redacted field", () => {
    const cleared = clearPaymentCardInputState();

    expect(cleared).toEqual(createPaymentCardInputState());
    expect(getPaymentCardInputPublicState(cleared, { now: NOW })).toEqual(
      expect.objectContaining({
        focusedField: null,
        isComplete: false,
        number: expect.objectContaining({ last4: null }),
      }),
    );
    expect(readPaymentCardSensitiveDetails(cleared, { now: NOW })).toBeNull();
  });
});

function createCompleteVisaState(): PaymentCardInputFieldState {
  let state = applyPaymentCardNumberText(
    createPaymentCardInputState(),
    VISA_TEST_NUMBER,
  );
  state = applyPaymentCardExpiryText(state, "1230");
  return applyPaymentCardSecurityCodeText(state, "123");
}
