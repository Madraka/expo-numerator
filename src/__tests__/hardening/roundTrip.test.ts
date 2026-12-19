import {
  compareDecimal,
  formatMoney,
  formatNumber,
  formatPercent,
  getCurrencyMeta,
  getRegisteredCurrencyCodes,
  getRegisteredLocaleCodes,
  money,
  parseMoney,
  parseNumber,
  parsePercent,
  percent,
  roundDecimal,
} from "../../index";

const SAMPLES = [
  "0",
  "1",
  "-1",
  "0.5",
  "-0.05",
  "12.34",
  "-1234.5",
  "1000000",
  "987654321.987",
  "-0.0001",
] as const;

const CURRENCY_DISPLAYS = ["symbol", "narrowSymbol", "code", "name"] as const;
const SIGN_DISPLAYS = ["auto", "always", "exceptZero"] as const;

type Failure = {
  readonly input: string;
  readonly text: string;
  readonly error: string;
};

describe("format -> parse round trips", () => {
  it("parses every formatted money value back to the rounded amount", () => {
    const failures: Failure[] = [];
    let checked = 0;

    for (const locale of getRegisteredLocaleCodes()) {
      for (const currency of getRegisteredCurrencyCodes()) {
        for (const currencyDisplay of CURRENCY_DISPLAYS) {
          for (const amount of SAMPLES) {
            const value = money(amount, currency);
            const text = formatMoney(value, { currencyDisplay, locale });
            checked += 1;

            try {
              const parsed = parseMoney(text, { currency, locale });
              const expected = roundDecimal(value.amount, {
                scale: getCurrencyMeta(currency).minorUnit,
              });

              if (compareDecimal(parsed.amount, expected) !== 0) {
                failures.push({
                  error: `parsed ${parsed.amount}, expected ${expected.value}`,
                  input: `${locale} ${currency} ${currencyDisplay} ${amount}`,
                  text,
                });
              }
            } catch (error) {
              failures.push({
                error: String(error),
                input: `${locale} ${currency} ${currencyDisplay} ${amount}`,
                text,
              });
            }
          }
        }
      }
    }

    expect(checked).toBeGreaterThan(5000);
    expect(failures.slice(0, 20)).toEqual([]);
  });

  it("parses money with explicit signs and accounting negatives", () => {
    const failures: Failure[] = [];

    for (const locale of getRegisteredLocaleCodes()) {
      for (const currency of ["USD", "EUR", "TRY", "JPY", "KWD"]) {
        for (const signDisplay of SIGN_DISPLAYS) {
          for (const currencySign of ["standard", "accounting"] as const) {
            for (const amount of SAMPLES) {
              const value = money(amount, currency);
              const text = formatMoney(value, {
                currencySign,
                locale,
                signDisplay,
              });
              const input = `${locale} ${currency} ${signDisplay} ${currencySign} ${amount}`;

              try {
                const parsed = parseMoney(text, { currency, locale });
                const expected = roundDecimal(value.amount, {
                  scale: getCurrencyMeta(currency).minorUnit,
                });

                if (compareDecimal(parsed.amount, expected) !== 0) {
                  failures.push({
                    error: `parsed ${parsed.amount}, expected ${expected.value}`,
                    input,
                    text,
                  });
                }
              } catch (error) {
                failures.push({ error: String(error), input, text });
              }
            }
          }
        }
      }
    }

    expect(failures.slice(0, 20)).toEqual([]);
  });

  it("parses every formatted number and percent back to the rounded value", () => {
    const failures: Failure[] = [];

    for (const locale of getRegisteredLocaleCodes()) {
      for (const signDisplay of SIGN_DISPLAYS) {
        for (const sample of SAMPLES) {
          const numberText = formatNumber(sample, {
            locale,
            maximumFractionDigits: 3,
            signDisplay,
          });

          try {
            const parsed = parseNumber(numberText, { locale });
            const expected = roundDecimal(sample, { scale: 3 });

            if (compareDecimal(parsed, expected) !== 0) {
              failures.push({
                error: `parsed ${parsed.value}, expected ${expected.value}`,
                input: `number ${locale} ${signDisplay} ${sample}`,
                text: numberText,
              });
            }
          } catch (error) {
            failures.push({
              error: String(error),
              input: `number ${locale} ${signDisplay} ${sample}`,
              text: numberText,
            });
          }

          const percentText = formatPercent(percent(sample), {
            locale,
            maximumFractionDigits: 2,
            signDisplay,
          });

          try {
            const parsed = parsePercent(percentText, { locale });
            // Percent values are ratios: 2 display fraction digits keep 4
            // ratio fraction digits.
            const expected = roundDecimal(sample, { scale: 4 });

            if (compareDecimal(parsed.value, expected) !== 0) {
              failures.push({
                error: `parsed ${parsed.value}, expected ${expected.value}`,
                input: `percent ${locale} ${signDisplay} ${sample}`,
                text: percentText,
              });
            }
          } catch (error) {
            failures.push({
              error: String(error),
              input: `percent ${locale} ${signDisplay} ${sample}`,
              text: percentText,
            });
          }
        }
      }
    }

    expect(failures.slice(0, 20)).toEqual([]);
  });
});
