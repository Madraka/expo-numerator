import {
  NumeratorError,
  addDecimal,
  allocateMinorUnits,
  allocateMoney,
  compareDecimal,
  decimal,
  divideDecimal,
  formatNumber,
  fromMinorUnits,
  getCurrencyMeta,
  hasScale,
  isCurrencyCode,
  isDecimal,
  money,
  multiplyDecimal,
  normalizeDecimal,
  registerCurrency,
  roundDecimal,
  safeDecimal,
  safeMoney,
  safePercent,
  safeUnit,
  subtractDecimal,
  toMinorUnits,
} from "../../index";

describe("decimal value model", () => {
  it("normalizes leading zeros while preserving explicit fractional precision", () => {
    expect(decimal("000123.4500")).toEqual({
      kind: "decimal",
      value: "123.4500",
      scale: 4,
      sign: 1,
    });
  });

  it("normalizes negative zero to canonical zero and keeps its scale", () => {
    expect(decimal("-0.000")).toEqual({
      kind: "decimal",
      value: "0.000",
      scale: 3,
      sign: 0,
    });
    expect(decimal("-0")).toEqual({ kind: "decimal", value: "0", sign: 0 });
  });

  it("keeps the requested scale for zero results", () => {
    expect(roundDecimal("0.001", { scale: 2 }).value).toBe("0.00");
    expect(divideDecimal("0", "3", { scale: 2 }).value).toBe("0.00");
    expect(formatNumber(roundDecimal("0.001", { scale: 2 }))).toBe("0.00");
    expect(hasScale(decimal("0.00"), 2)).toBe(true);
    expect(fromMinorUnits(0n, "USD").amount).toBe("0.00");
    expect(
      allocateMoney(money("0.02", "USD"), [1, 1, 1]).map(
        (share) => share.amount,
      ),
    ).toEqual(["0.01", "0.01", "0.00"]);
    expect(compareDecimal("0.00", "0")).toBe(0);
  });

  it("does not apply the input length limit to computed results", () => {
    expect(addDecimal("9".repeat(128), "1").value).toBe(`1${"0".repeat(128)}`);
    expect(
      multiplyDecimal("1".repeat(65), "1".repeat(65)).value.length,
    ).toBeGreaterThan(128);
    expect(roundDecimal("1".repeat(30), { scale: 100 }).value.length).toBe(131);

    let compound = decimal("100.00");

    for (let year = 0; year < 70; year += 1) {
      compound = multiplyDecimal(compound, "1.05");
    }

    expect(compound.scale).toBe(142);
    expect(() => decimal("1".repeat(129))).toThrow("VALUE_OUT_OF_RANGE");
    expect(() =>
      normalizeDecimal("1".repeat(500), { maxInputLength: Number.NaN }),
    ).toThrow("VALUE_OUT_OF_RANGE");
  });

  it.each([
    ["+00123", "123", 1],
    ["-00123", "-123", -1],
    ["+000.500", "0.500", 1],
    ["-000.500", "-0.500", -1],
    ["000000", "0", 0],
  ])("normalizes signed fixture %s", (input, value, sign) => {
    expect(decimal(input)).toMatchObject({ value, sign });
  });

  it("preserves large decimal strings without number conversion", () => {
    expect(decimal("999999999999999999999999.123456789").value).toBe(
      "999999999999999999999999.123456789",
    );
  });

  it("accepts only safe integers through the number convenience path", () => {
    expect(decimal(123).value).toBe("123");
    expect(() => decimal(123.45)).toThrow(NumeratorError);
  });

  it.each([
    "",
    " ",
    ".1",
    "1.",
    "1,234.56",
    "1_000",
    "1e3",
    "NaN",
    "Infinity",
    "１２３",
    "1\u200B2",
    "1\u00A02",
    "💸",
  ])("throws typed INVALID_DECIMAL for malformed fixture %p", (input) => {
    expect(() => decimal(input)).toThrow(NumeratorError);

    const result = safeDecimal(input);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_DECIMAL");
    }
  });

  it("throws typed errors for length limits", () => {
    try {
      normalizeDecimal("1".repeat(129));
    } catch (error) {
      expect(error).toBeInstanceOf(NumeratorError);
      expect((error as NumeratorError).code).toBe("VALUE_OUT_OF_RANGE");
    }
  });

  it("compares decimals with different scales deterministically", () => {
    expect(compareDecimal("1.10", "1.1")).toBe(0);
    expect(compareDecimal("-2", "-1")).toBe(-1);
    expect(
      compareDecimal("999999999999999999999.1", "999999999999999999999.01"),
    ).toBe(1);
  });

  it("adds and subtracts decimals without floating point conversion", () => {
    expect(addDecimal("999999999999999999999.99", "0.01").value).toBe(
      "1000000000000000000000.00",
    );
    expect(addDecimal("1.20", "2.3").value).toBe("3.50");
    expect(subtractDecimal("1.20", "2.30").value).toBe("-1.10");
    expect(subtractDecimal("2.30", "1.20").value).toBe("1.10");
  });

  it("multiplies decimals with deterministic scale", () => {
    expect(multiplyDecimal("12.30", "3.0").value).toBe("36.900");
    expect(multiplyDecimal("-0.5", "0.20").value).toBe("-0.100");
  });

  it("divides decimals with explicit scale and rounding", () => {
    expect(divideDecimal("1", "3", { scale: 4 }).value).toBe("0.3333");
    expect(
      divideDecimal("2", "3", { roundingMode: "halfExpand", scale: 2 }).value,
    ).toBe("0.67");
    expect(
      divideDecimal("-2", "3", { roundingMode: "ceil", scale: 0 }).value,
    ).toBe("0");
    expect(
      divideDecimal("-2", "3", { roundingMode: "floor", scale: 0 }).value,
    ).toBe("-1");
  });

  it("throws typed arithmetic errors for invalid division", () => {
    expect(() => divideDecimal("1", "0", { scale: 2 })).toThrow(NumeratorError);

    try {
      divideDecimal("1", "0", { scale: 2 });
    } catch (error) {
      expect((error as NumeratorError).code).toBe("ARITHMETIC_FAILED");
    }
  });

  it("exposes guard helpers for core values", () => {
    const value = decimal("12.30");

    expect(isDecimal(value)).toBe(true);
    expect(hasScale(value, 2)).toBe(true);
  });

  it("returns non-throwing results for safe constructors", () => {
    expect(safeDecimal("12.30")).toEqual({
      ok: true,
      value: {
        kind: "decimal",
        value: "12.30",
        scale: 2,
        sign: 1,
      },
    });

    expect(safeMoney("12.30", "TRY")).toMatchObject({
      ok: true,
      value: {
        kind: "money",
        amount: "12.30",
        currency: "TRY",
      },
    });

    expect(safePercent("0.125")).toEqual({
      ok: true,
      value: {
        kind: "percent",
        value: "0.125",
      },
    });

    expect(safeUnit("12.5", "kilometer")).toEqual({
      ok: true,
      value: {
        dimension: "length",
        kind: "unit",
        unit: "kilometer",
        value: "12.5",
      },
    });
  });

  it("returns typed failures from safe constructors", () => {
    const invalidMoney = safeMoney("1", "FOO");
    const invalidUnit = safeUnit("1", "");

    expect(invalidMoney.ok).toBe(false);
    expect(invalidUnit.ok).toBe(false);

    if (!invalidMoney.ok) {
      expect(invalidMoney.error.code).toBe("INVALID_CURRENCY");
    }

    if (!invalidUnit.ok) {
      expect(invalidUnit.error.code).toBe("INVALID_UNIT");
    }
  });

  it("validates rounding modes up front", () => {
    expect(() =>
      roundDecimal("1.24", {
        scale: 1,
        roundingMode: "HALF_EVEN" as never,
      }),
    ).toThrow("ROUNDING_FAILED");
    expect(() =>
      divideDecimal("2", "4", { scale: 1, roundingMode: "bogus" as never }),
    ).toThrow("ROUNDING_FAILED");
    expect(() =>
      toMinorUnits("1.00", "USD", { roundingMode: "halfeven" as never }),
    ).toThrow("ROUNDING_FAILED");
  });

  it("re-validates deserialized DecimalValue objects", () => {
    const forged = { kind: "decimal", value: "5", sign: 0 } as never;

    expect(addDecimal(forged, "1").value).toBe("6");
    expect(compareDecimal({ kind: "decimal", value: "-5" } as never, "1")).toBe(
      -1,
    );
    expect(() =>
      decimal({ kind: "decimal", value: "abc", sign: 1 } as never),
    ).toThrow("INVALID_DECIMAL");
    expect(decimal(JSON.parse(JSON.stringify(decimal("1.50"))))).toEqual(
      decimal("1.50"),
    );
  });

  it("rejects wrong input types with typed errors and accepts bigint", () => {
    expect(decimal(10n).value).toBe("10");
    expect(() => decimal(null as never)).toThrow("INVALID_DECIMAL");

    const nullResult = safeDecimal(null as never);
    expect(nullResult.ok ? null : nullResult.error.code).toBe(
      "INVALID_DECIMAL",
    );

    const numericCurrency = safeMoney("1", 840 as never);
    expect(numericCurrency.ok ? null : numericCurrency.error.code).toBe(
      "INVALID_CURRENCY",
    );
    expect(isCurrencyCode(123)).toBe(false);
    expect(() => allocateMinorUnits(100n, [null as never])).toThrow(
      "INVALID_DECIMAL",
    );
  });

  it("covers ISO 4217 fund codes and protects built-in currencies", () => {
    expect(getCurrencyMeta("CLF").minorUnit).toBe(4);
    expect(getCurrencyMeta("UYI").minorUnit).toBe(0);
    expect(getCurrencyMeta("COU").minorUnit).toBe(2);
    expect(() => registerCurrency({ code: "usd", minorUnit: 0 })).toThrow(
      "INVALID_CURRENCY",
    );
    expect(getCurrencyMeta("USD").minorUnit).toBe(2);
  });
});
