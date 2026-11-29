import {
  formatPaymentCardAccessibilityLabel,
  formatPaymentCardExpiry,
  formatPaymentCardNumber,
  formatPaymentCardSummary,
  formatPaymentCardSummaryExpiry,
  getPaymentCardLast4,
  isPaymentCardExpired,
  maskPaymentCardNumber,
  normalizePaymentCardNumber,
  passesPaymentCardChecksum,
  paymentCardSummary,
  safePaymentCardSummary,
} from "../../payment-card";

describe("payment-card domain", () => {
  it("masks non-16-digit numbers without splitting the visible digits", () => {
    expect(maskPaymentCardNumber("378282246310005", { style: "grouped" })).toBe(
      "••• •••• •••• 0005",
    );
    expect(
      maskPaymentCardNumber("4242424242424242424", { style: "grouped" }),
    ).toBe("••• •••• •••• •••• 2424");
    expect(
      maskPaymentCardNumber("4242424242424242", { style: "grouped" }),
    ).toBe("•••• •••• •••• 4242");
  });

  it("accepts full-width digits and rejects absurdly long input early", () => {
    expect(passesPaymentCardChecksum("４２４２４２４２４２４２４２４２")).toBe(
      true,
    );
    expect(() => passesPaymentCardChecksum("1".repeat(100_000))).toThrow(
      "INVALID_PAYMENT_CARD_NUMBER",
    );
  });

  it("normalizes Unicode digits and formats generic card-number groups", () => {
    expect(normalizePaymentCardNumber("٤٢٤٢-٤٢٤٢ ٤٢٤٢ ٤٢٤٢")).toBe(
      "4242424242424242",
    );
    expect(formatPaymentCardNumber("4242424242424242")).toBe(
      "4242 4242 4242 4242",
    );
    expect(
      formatPaymentCardNumber("378282246310005", {
        grouping: [4, 6, 5],
      }),
    ).toBe("3782 822463 10005");
  });

  it("reports checksum integrity without claiming payment validity", () => {
    expect(passesPaymentCardChecksum("4242 4242 4242 4242")).toBe(true);
    expect(passesPaymentCardChecksum("4242 4242 4242 4241")).toBe(false);
  });

  it("masks only the final four digits by default", () => {
    expect(maskPaymentCardNumber("4242424242424242")).toBe("•••• 4242");
    expect(
      maskPaymentCardNumber("4242424242424242", {
        maskCharacter: "x",
        style: "grouped",
      }),
    ).toBe("xxxx xxxx xxxx 4242");
    expect(getPaymentCardLast4("4242-4242-4242-4242")).toBe("4242");
  });

  it("never allows display helpers to reveal more than four trailing digits", () => {
    expect(() =>
      maskPaymentCardNumber("4242424242424242", { visibleEnd: 5 }),
    ).toThrow("INVALID_PAYMENT_CARD_NUMBER");
    expect(
      maskPaymentCardNumber("4242424242424242", {
        maskCharacter: "*",
        visibleEnd: 0,
      }),
    ).toBe("****");
  });

  it("constructs frozen provider-neutral summaries", () => {
    const summary = paymentCardSummary({
      brand: " Visa ",
      last4: "4242",
      expiryMonth: 12,
      expiryYear: 2029,
      funding: "credit",
      wallet: "apple-pay",
    });

    expect(summary).toEqual({
      kind: "payment-card-summary",
      brand: "Visa",
      last4: "4242",
      expiryMonth: 12,
      expiryYear: 2029,
      funding: "credit",
      wallet: "apple-pay",
    });
    expect(Object.isFrozen(summary)).toBe(true);
    expect(formatPaymentCardSummary(summary)).toBe(
      "Visa \u2066•••• 4242\u2069",
    );
    expect(formatPaymentCardSummaryExpiry(summary)).toBe("12/29");
  });

  it("creates redacted accessibility labels without mask-character noise", () => {
    const summary = paymentCardSummary({ brand: "Visa", last4: "4242" });

    expect(formatPaymentCardAccessibilityLabel(summary)).toBe(
      "Visa, ending in 4 2 4 2",
    );
    expect(
      formatPaymentCardAccessibilityLabel(summary, {
        endingInLabel: "sonu",
        separateDigits: false,
      }),
    ).toBe("Visa, sonu 4242");
  });

  it("keeps unknown provider brands displayable", () => {
    expect(
      formatPaymentCardSummary({ brand: "future-network", last4: "9876" }),
    ).toBe("future-network \u2066•••• 9876\u2069");
  });

  it("formats and evaluates expiry at month granularity", () => {
    expect(formatPaymentCardExpiry({ expiryMonth: 3, expiryYear: 2030 })).toBe(
      "03/30",
    );
    expect(
      formatPaymentCardExpiry(
        { expiryMonth: 3, expiryYear: 2030 },
        { yearFormat: "4-digit" },
      ),
    ).toBe("03/2030");
    expect(
      isPaymentCardExpired(
        { expiryMonth: 3, expiryYear: 2030 },
        { asOf: new Date(2030, 2, 31, 23, 59, 59) },
      ),
    ).toBe(false);
    expect(
      isPaymentCardExpired(
        { expiryMonth: 3, expiryYear: 2030 },
        { asOf: new Date(2030, 3, 1) },
      ),
    ).toBe(true);
  });

  it("returns typed summary failures without echoing sensitive input", () => {
    const result = safePaymentCardSummary({ last4: "4242424242424242" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYMENT_CARD_SUMMARY");
      expect(JSON.stringify(result.error)).not.toContain("4242424242424242");
    }
  });

  it("rejects malformed number and expiry inputs with typed errors", () => {
    expect(() => normalizePaymentCardNumber("4242secret")).toThrow(
      "INVALID_PAYMENT_CARD_NUMBER",
    );
    expect(() =>
      formatPaymentCardExpiry({ expiryMonth: 13, expiryYear: 2030 }),
    ).toThrow("INVALID_PAYMENT_CARD_EXPIRY");
    expect(
      safePaymentCardSummary({
        last4: "4242",
        expiryMonth: 12,
      }).ok,
    ).toBe(false);
  });
});
