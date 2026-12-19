import {
  allocateMinorUnits,
  divideDecimal,
  roundDecimal,
  type RoundingMode,
} from "../../index";

/**
 * Reference-model checks: the string engine is compared with an independent
 * BigInt rational oracle on seeded random inputs, so every rounding mode,
 * sign and tie is exercised without hand-written fixtures.
 */

const ROUNDING_MODES: readonly RoundingMode[] = [
  "ceil",
  "floor",
  "expand",
  "trunc",
  "halfCeil",
  "halfFloor",
  "halfExpand",
  "halfTrunc",
  "halfEven",
];

type Fraction = { readonly numerator: bigint; readonly denominator: bigint };

describe("reference model", () => {
  it("roundDecimal matches the BigInt oracle for every rounding mode", () => {
    const random = createRandom(0xdec1);
    const mismatches: string[] = [];

    for (let index = 0; index < 4000; index += 1) {
      const value = randomDecimal(random, { tieBias: true });
      const scale = Math.floor(random() * 6);

      for (const roundingMode of ROUNDING_MODES) {
        const actual = roundDecimal(value, { roundingMode, scale }).value;
        const expected = oracleRound(toFraction(value), scale, roundingMode);

        if (actual !== expected) {
          mismatches.push(
            `${value} @${scale} ${roundingMode}: ${actual} != ${expected}`,
          );
        }
      }
    }

    expect(mismatches.slice(0, 10)).toEqual([]);
  });

  it("divideDecimal matches the BigInt oracle for every rounding mode", () => {
    const random = createRandom(0xd1f1);
    const mismatches: string[] = [];

    for (let index = 0; index < 3000; index += 1) {
      const left = randomDecimal(random, { tieBias: false });
      let right = randomDecimal(random, { tieBias: false });

      if (toFraction(right).numerator === 0n) {
        right = "3";
      }

      const scale = Math.floor(random() * 8);

      for (const roundingMode of ROUNDING_MODES) {
        const actual = divideDecimal(left, right, {
          roundingMode,
          scale,
        }).value;
        const l = toFraction(left);
        const r = toFraction(right);
        const expected = oracleRound(
          {
            denominator: l.denominator * absBigInt(r.numerator),
            numerator:
              l.numerator * r.denominator * (r.numerator < 0n ? -1n : 1n),
          },
          scale,
          roundingMode,
        );

        if (actual !== expected) {
          mismatches.push(
            `${left} / ${right} @${scale} ${roundingMode}: ${actual} != ${expected}`,
          );
        }
      }
    }

    expect(mismatches.slice(0, 10)).toEqual([]);
  });

  it("allocateMinorUnits keeps the largest-remainder invariants", () => {
    const random = createRandom(0xa110c);

    for (let index = 0; index < 3000; index += 1) {
      const magnitude = BigInt(Math.floor(random() * 1_000_000));
      const total = random() < 0.25 ? -magnitude : magnitude;
      const ratioCount = 1 + Math.floor(random() * 6);
      const ratios = Array.from({ length: ratioCount }, () =>
        BigInt(Math.floor(random() * 10)),
      );

      if (ratios.every((ratio) => ratio === 0n)) {
        ratios[0] = 1n;
      }

      const shares = allocateMinorUnits(total, ratios);
      const weight = ratios.reduce((sum, ratio) => sum + ratio, 0n);
      const sign = total < 0n ? -1n : 1n;

      // The shares add up to the total exactly.
      expect(shares.reduce((sum, share) => sum + share, 0n)).toBe(total);

      shares.forEach((share, shareIndex) => {
        const exactNumerator = absBigInt(total) * ratios[shareIndex]!;
        const floor = exactNumerator / weight;
        const magnitudeShare = share * sign;

        // Each share is the floor or ceiling of its exact proportional value,
        // and zero-weight shares stay zero.
        expect(magnitudeShare >= floor).toBe(true);
        expect(magnitudeShare <= floor + 1n).toBe(true);

        if (exactNumerator % weight === 0n) {
          expect(magnitudeShare).toBe(floor);
        }
      });

      // Remainder units go to larger remainders first, then lower indexes.
      const remainders = ratios.map(
        (ratio) => (absBigInt(total) * ratio) % weight,
      );
      shares.forEach((share, left) => {
        shares.forEach((other, right) => {
          const leftBumped =
            share * sign > (absBigInt(total) * ratios[left]!) / weight;
          const rightBumped =
            other * sign > (absBigInt(total) * ratios[right]!) / weight;

          if (rightBumped && !leftBumped && remainders[left]! > 0n) {
            const rightWins =
              remainders[right]! > remainders[left]! ||
              (remainders[right] === remainders[left] && right < left);

            expect(rightWins).toBe(true);
          }
        });
      });
    }
  });
});

function oracleRound(
  value: Fraction,
  scale: number,
  roundingMode: RoundingMode,
): string {
  const sign = value.numerator < 0n ? -1n : value.numerator > 0n ? 1n : 0n;
  const scaled = absBigInt(value.numerator) * 10n ** BigInt(scale);
  const quotient = scaled / value.denominator;
  const remainder = scaled % value.denominator;
  const twice = remainder * 2n;
  const isNegative = sign < 0n;
  let increment = false;

  if (remainder !== 0n) {
    const half =
      twice > value.denominator ? 1 : twice < value.denominator ? -1 : 0;

    switch (roundingMode) {
      case "ceil":
        increment = !isNegative;
        break;
      case "floor":
        increment = isNegative;
        break;
      case "expand":
        increment = true;
        break;
      case "trunc":
        increment = false;
        break;
      default:
        if (half !== 0) {
          increment = half > 0;
        } else if (roundingMode === "halfCeil") {
          increment = !isNegative;
        } else if (roundingMode === "halfFloor") {
          increment = isNegative;
        } else if (roundingMode === "halfExpand") {
          increment = true;
        } else if (roundingMode === "halfTrunc") {
          increment = false;
        } else {
          increment = quotient % 2n === 1n;
        }
    }
  }

  const magnitude = increment ? quotient + 1n : quotient;
  const digits = magnitude.toString().padStart(scale + 1, "0");
  const text =
    scale === 0 ? digits : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;

  return magnitude === 0n || sign >= 0n ? text : `-${text}`;
}

function toFraction(value: string): Fraction {
  const negative = value.startsWith("-");
  const [integer = "0", fraction = ""] = (
    negative ? value.slice(1) : value
  ).split(".");
  const numerator = BigInt(`${integer}${fraction}` || "0");

  return {
    denominator: 10n ** BigInt(fraction.length),
    numerator: negative ? -numerator : numerator,
  };
}

function randomDecimal(
  random: () => number,
  options: { readonly tieBias: boolean },
): string {
  const sign = random() < 0.4 ? "-" : "";
  const integer = randomDigits(random, 1 + Math.floor(random() * 20));
  let fraction = randomDigits(random, Math.floor(random() * 10));

  // Bias toward exact ties (…5, …50) so every half-mode branch is reached.
  if (options.tieBias && fraction.length > 0 && random() < 0.4) {
    const cut = Math.floor(random() * fraction.length);
    fraction = `${fraction.slice(0, cut)}5${"0".repeat(Math.floor(random() * 3))}`;
  }

  return fraction.length > 0
    ? `${sign}${integer}.${fraction}`
    : `${sign}${integer}`;
}

function randomDigits(random: () => number, length: number): string {
  let digits = "";

  for (let index = 0; index < length; index += 1) {
    digits += String(Math.floor(random() * 10));
  }

  return digits;
}

function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next ^= next + Math.imul(next ^ (next >>> 7), 61 | next);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}
