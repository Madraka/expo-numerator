import { NumeratorError } from "../../core/errors/NumeratorError";
import {
  compareDecimal,
  formatMoney,
  formatNumber,
  formatPercent,
  getCurrencyMeta,
  getRegisteredLocaleCodes,
  money,
  parse,
  parseMoney,
  parseNumber,
  parsePercent,
  parseUnit,
  percent,
  roundDecimal,
  safeParseMoney,
} from "../../index";

describe("parseNumber", () => {
  it("parses locale separators and grouping in strict mode", () => {
    expect(parseNumber("1,234,567.89", { locale: "en-US" }).value).toBe(
      "1234567.89",
    );
    expect(parseNumber("1.234.567,89", { locale: "tr-TR" }).value).toBe(
      "1234567.89",
    );
    expect(parseNumber("12,34,567.89", { locale: "en-IN" }).value).toBe(
      "1234567.89",
    );
  });

  it("normalizes supported non-Latin digits before parsing", () => {
    expect(parseNumber("١٢٣٤.٥٦", { locale: "en-US" }).value).toBe("1234.56");
    expect(parseNumber("१२,३४,५६७.८९", { locale: "en-IN" }).value).toBe(
      "1234567.89",
    );
    expect(parseNumber("١٬٢٣٤٬٥٦٧٫٨٩", { locale: "ar-EG" }).value).toBe(
      "1234567.89",
    );
    expect(parseNumber("۱٬۲۳۴٬۵۶۷٫۸۹", { locale: "fa-IR" }).value).toBe(
      "1234567.89",
    );
  });

  it("rejects invalid grouping in strict mode", () => {
    expect(() => parseNumber("12,34,567.89", { locale: "en-US" })).toThrowError(
      expect.objectContaining({
        code: "INVALID_GROUPING",
      }) as NumeratorError,
    );
  });

  it("allows loose copy-paste separators without changing precision through number", () => {
    expect(
      parseNumber("  999.999.999.999.999,125  ", {
        locale: "en-US",
        mode: "loose",
      }).value,
    ).toBe("999999999999999.125");
  });

  it("accepts space-like group separators, minus variants and bidi marks", () => {
    const strict = (text: string, locale: string) =>
      parseNumber(text, { locale }).value;

    expect(strict("1 234,5", "fr-FR")).toBe("1234.5");
    expect(strict("1\u00a0234,5", "fr-FR")).toBe("1234.5");
    expect(strict("1\u202f234,5", "fr-FR")).toBe("1234.5");
    expect(strict("1 234,5", "ru-RU")).toBe("1234.5");
    expect(strict("-5", "fa-IR")).toBe("-5");
    expect(strict("\u22125", "en-US")).toBe("-5");
    expect(
      strict(new Intl.NumberFormat("ar-EG").format(-1234.5), "ar-EG"),
    ).toBe("-1234.5");
    expect(
      strict(new Intl.NumberFormat("fa-IR").format(-1234.5), "fa-IR"),
    ).toBe("-1234.5");
    // A full three-digit leading group after a sign that differs from the
    // locale minus (fa-IR uses U+2212).
    expect(strict("-۱۲۳٬۴۵۰", "fa-IR")).toBe("-123450");
    expect(strict("\u2212۱۲۳٬۴۵۰٫۵", "fa-IR")).toBe("-123450.5");
    expect(strict("\u2212123,450", "en-US")).toBe("-123450");
    expect(parseNumber("١٬٢٣٤", { locale: "ar-EG", mode: "loose" }).value).toBe(
      "1234",
    );
    expect(() => strict("1 234.5", "en-US")).toThrow(NumeratorError);
  });

  it("treats a repeated loose separator as grouping, never as the decimal", () => {
    const loose = (text: string, locale = "en-US") =>
      parseNumber(text, { locale, mode: "loose" }).value;

    expect(loose("1.234.567")).toBe("1234567");
    expect(loose("1,234,567", "de-DE")).toBe("1234567");
    expect(loose("1,00,000", "en-IN")).toBe("100000");
    expect(loose("1,5")).toBe("1.5");
    expect(() => loose("1.2.3,4")).toThrow(NumeratorError);
    expect(() => loose("1.234,5.6")).toThrow(NumeratorError);
  });
});

describe("parseMoney", () => {
  it("round-trips formatMoney output for every locale, display and sign", () => {
    const failures: string[] = [];
    const currencies = ["USD", "EUR", "TRY", "JPY", "INR", "BRL", "ZAR", "KWD"];
    const displays = ["symbol", "code", "name", "narrowSymbol"] as const;

    for (const locale of getRegisteredLocaleCodes()) {
      for (const currency of currencies) {
        const scale = getCurrencyMeta(currency).minorUnit;

        for (const currencyDisplay of displays) {
          for (const amount of ["1234.5", "-1234.5", "0", "-0.5"]) {
            for (const currencySign of ["standard", "accounting"] as const) {
              const text = formatMoney(money(amount, currency), {
                currencyDisplay,
                currencySign,
                locale,
              });
              const expected = roundDecimal(amount, { scale }).value;
              const result = safeParseMoney(text, { currency, locale });

              if (
                !result.ok ||
                compareDecimal(result.value.amount, expected) !== 0
              ) {
                failures.push(
                  `${locale} ${currencyDisplay} ${JSON.stringify(text)}`,
                );
              }
            }
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("only accepts one target currency marker as a prefix or suffix", () => {
    for (const text of ["$1$2", "1USD000", "1$000.50", "$$5", "5usdusd"]) {
      expect(safeParseMoney(text, { currency: "USD" }).ok).toBe(false);
    }

    expect(parseMoney("$-5", { currency: "USD" }).amount).toBe("-5");
    expect(parseMoney("-USD 1,234.50", { currency: "USD" }).amount).toBe(
      "-1234.50",
    );
  });

  it("does not detect ZAR's R inside other currency codes or names", () => {
    expect(parseMoney("EUR 5", { currency: "EUR" }).amount).toBe("5");
    expect(parseMoney("5 TRY", { currency: "TRY" }).amount).toBe("5");
    expect(parseMoney("Indian Rupee 5", { currency: "INR" }).amount).toBe("5");
    expect(parseMoney("R 5", { currency: "ZAR" }).amount).toBe("5");
    expect(() => parseMoney("R 5", { currency: "USD" })).toThrow(
      NumeratorError,
    );
    expect(() => parseMoney("€5", { currency: "USD" })).toThrow(NumeratorError);
  });

  it("parses localized money with symbol or code", () => {
    expect(
      parseMoney("₺1.234,56", { locale: "tr-TR", currency: "TRY" }).amount,
    ).toBe("1234.56");
    expect(
      parseMoney("USD 1,234.56", { locale: "en-US", currency: "USD" }).amount,
    ).toBe("1234.56");
  });

  it("parses accounting negatives", () => {
    expect(
      parseMoney("($1,234.56)", { locale: "en-US", currency: "USD" }).amount,
    ).toBe("-1234.56");
  });

  it("rejects mismatched currency markers", () => {
    expect(() =>
      parseMoney("€1,234.56", { locale: "en-US", currency: "USD" }),
    ).toThrowError(
      expect.objectContaining({
        code: "INVALID_CURRENCY",
      }) as NumeratorError,
    );
  });

  it("uses longest currency symbol markers before mismatch detection", () => {
    expect(
      parseMoney("A$1,234.56", { locale: "en-US", currency: "AUD" }).amount,
    ).toBe("1234.56");

    expect(() =>
      parseMoney("¥1,234", { locale: "en-US", currency: "CNY" }),
    ).toThrowError(
      expect.objectContaining({
        code: "INVALID_CURRENCY",
      }) as NumeratorError,
    );
  });
});

describe("parsePercent", () => {
  it("parses locale percent placement into ratio values", () => {
    expect(parsePercent("%12,5", { locale: "tr-TR" }).value).toBe("0.125");
    expect(parsePercent("12.5%", { locale: "en-US" }).value).toBe("0.125");
    expect(parsePercent("%12.5", { locale: "en-US" }).value).toBe("0.125");
    expect(parsePercent("12,5 %", { locale: "de-DE" }).value).toBe("0.125");
    expect(parsePercent(`12,5\u00a0%`, { locale: "de-DE" }).value).toBe(
      "0.125",
    );
    expect(parsePercent("١٢٫٥٪؜", { locale: "ar-EG" }).value).toBe("0.125");
  });

  it("rejects misplaced or duplicate percent markers", () => {
    expect(() => parsePercent("12%5", { locale: "en-US" })).toThrowError(
      expect.objectContaining({
        code: "INVALID_PERCENT",
      }) as NumeratorError,
    );
    expect(() => parsePercent("12%%", { locale: "en-US" })).toThrowError(
      expect.objectContaining({
        code: "INVALID_PERCENT",
      }) as NumeratorError,
    );
    expect(() => parsePercent("%12%", { locale: "tr-TR" })).toThrowError(
      expect.objectContaining({
        code: "INVALID_PERCENT",
      }) as NumeratorError,
    );
  });
});

describe("parseUnit", () => {
  it("parses canonical units, aliases, and area symbols", () => {
    expect(parseUnit("12.5 km").unit).toBe("kilometer");
    expect(parseUnit("1,5 m²", { locale: "tr-TR" }).value).toBe("1.5");
    expect(parseUnit("1500", { unit: "square-meter" }).dimension).toBe("area");
  });

  it("validates explicit unit fallback against the expected dimension", () => {
    expect(() =>
      parseUnit("1500", { dimension: "length", unit: "kilogram" }),
    ).toThrowError(
      expect.objectContaining({
        code: "INVALID_UNIT",
      }) as NumeratorError,
    );
  });
});

describe("unified parse", () => {
  it("routes parse requests by kind", () => {
    expect(parse("1,234.5", { locale: "en-US" }).value).toBe("1234.5");
    expect(
      parse("$1,234.50", {
        kind: "money",
        locale: "en-US",
        currency: "USD",
      }).kind,
    ).toBe("money");
    expect(parse("50%", { kind: "percent", locale: "en-US" }).kind).toBe(
      "percent",
    );
    expect(parse("12.5 km", { kind: "unit", locale: "en-US" }).kind).toBe(
      "unit",
    );
  });
});

describe("format/parse roundtrip", () => {
  it("roundtrips formatted number, money, and percent strings", () => {
    const formattedNumber = formatNumber("1234567.89", { locale: "tr-TR" });
    const formattedMoney = formatMoney(money("1234.56", "TRY"), {
      locale: "tr-TR",
    });
    const formattedPercent = formatPercent(percent("0.125"), {
      locale: "tr-TR",
      maximumFractionDigits: 1,
    });

    expect(parseNumber(formattedNumber, { locale: "tr-TR" }).value).toBe(
      "1234567.89",
    );
    expect(
      parseMoney(formattedMoney, { locale: "tr-TR", currency: "TRY" }).amount,
    ).toBe("1234.56");
    expect(parsePercent(formattedPercent, { locale: "tr-TR" }).value).toBe(
      "0.125",
    );
  });

  it.each([
    "de-DE",
    "fr-FR",
    "es-ES",
    "it-IT",
    "pt-BR",
    "nl-NL",
    "ru-RU",
    "ar-EG",
    "fa-IR",
    "hi-IN",
    "ja-JP",
    "ko-KR",
    "zh-CN",
    "id-ID",
  ])("roundtrips CLDR-lite number and percent locale %s", (locale) => {
    const formattedNumber = formatNumber("1234567.89", { locale });
    const formattedPercent = formatPercent(percent("0.125"), {
      locale,
      maximumFractionDigits: 1,
    });

    expect(parseNumber(formattedNumber, { locale }).value).toBe("1234567.89");
    expect(parsePercent(formattedPercent, { locale }).value).toBe("0.125");
  });
});
