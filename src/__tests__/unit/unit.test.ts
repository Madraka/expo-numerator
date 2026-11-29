import {
  canConvertUnit,
  convertUnit,
  convertUnitForLocale,
  convertUnitToBestFit,
  createUnitInputOptions,
  formatUnit,
  formatUnitBestFit,
  formatUnitForLocale,
  getUnitBestFitCandidates,
  getUnitAliases,
  getPreferredUnitForDimension,
  getPreferredUnitForValue,
  getRegisteredUnitCodes,
  getRegisteredUnits,
  getUnitMeta,
  registerUnit,
  getUnitSystemForLocale,
  getUnitsByDimension,
  isUnitCode,
  parseUnit,
  safeParseUnit,
  safeUnit,
  sanitizeNumberInputText,
  unit,
} from "../../index";

describe("unit registry and measurement domain", () => {
  it("normalizes unit aliases into canonical unit values", () => {
    expect(unit("12.5", "km")).toEqual({
      dimension: "length",
      kind: "unit",
      unit: "kilometer",
      value: "12.5",
    });

    expect(unit("1500", "m²")).toMatchObject({
      dimension: "area",
      unit: "square-meter",
    });
  });

  it("exposes dimension and registry helpers", () => {
    expect(isUnitCode("sqm")).toBe(true);
    expect(getUnitMeta("kilometer").dimension).toBe("length");
    expect(getUnitsByDimension("area").map((meta) => meta.code)).toContain(
      "square-meter",
    );
    expect(getRegisteredUnitCodes()).toContain("kilogram");
    expect(getRegisteredUnitCodes()).toContain("kilowatt-hour");
    expect(getRegisteredUnitCodes()).toContain("psi");
    expect(getRegisteredUnitCodes()).toContain("degree");
    expect(getRegisteredUnitCodes()).toContain("newton-meter");
    expect(getRegisteredUnitCodes()).toContain("kilogram-per-cubic-meter");
  });

  it("keeps registry aliases canonical and collision-free", () => {
    const aliasOwners = new Map<string, string>();

    for (const meta of getRegisteredUnits()) {
      expect(getUnitMeta(meta.code).code).toBe(meta.code);
      expect(isUnitCode(meta.code)).toBe(true);
      expect(unit("1", meta.code).unit).toBe(meta.code);

      for (const alias of getUnitAliases(meta.code)) {
        const normalizedAlias = alias
          .normalize("NFKC")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");

        if (normalizedAlias.length === 0) {
          continue;
        }

        const existingOwner = aliasOwners.get(normalizedAlias);

        expect(existingOwner === undefined || existingOwner === meta.code).toBe(
          true,
        );
        aliasOwners.set(normalizedAlias, meta.code);
      }
    }

    expect(unit("1", "g").unit).toBe("gram");
    expect(unit("1", "g0").unit).toBe("g-force");
    expect(unit("1", "nm").unit).toBe("nanometer");
    expect(unit("1", "N m").unit).toBe("newton-meter");
  });

  it("formats unit values with short, long, code, and locale labels", () => {
    const distance = unit("12.5", "kilometer");
    const area = unit("1500", "square-meter");

    expect(formatUnit(distance, { locale: "en-US" })).toBe("12.5 km");
    expect(formatUnit(distance, { locale: "en-US", unitDisplay: "long" })).toBe(
      "12.5 kilometers",
    );
    expect(formatUnit(distance, { unitDisplay: "code" })).toBe(
      "12.5 kilometer",
    );
    expect(formatUnit(area, { locale: "tr-TR", unitDisplay: "long" })).toBe(
      "1.500 metrekare",
    );
  });

  it("parses unit suffixes and validates expected unit or dimension", () => {
    expect(parseUnit("12.5 km").unit).toBe("kilometer");
    expect(parseUnit("1,5 m²", { locale: "tr-TR" })).toEqual({
      dimension: "area",
      kind: "unit",
      unit: "square-meter",
      value: "1.5",
    });
    expect(parseUnit("1500", { unit: "square-meter" }).unit).toBe(
      "square-meter",
    );
    expect(() => parseUnit("12.5 kg", { dimension: "length" })).toThrow(
      "INVALID_UNIT",
    );
    expect(() =>
      parseUnit("1500", { dimension: "length", unit: "kilogram" }),
    ).toThrow("INVALID_UNIT");
  });

  it("converts linear units without JavaScript number conversion", () => {
    expect(
      convertUnit(unit("1.5", "kilometer"), "meter", { scale: 2 }),
    ).toEqual({
      dimension: "length",
      kind: "unit",
      unit: "meter",
      value: "1500.00",
    });
    expect(
      convertUnit(unit("10000", "square-meter"), "hectare", {
        scale: 4,
      }).value,
    ).toBe("1.0000");
    expect(convertUnit(unit("2.5", "hour"), "minute", { scale: 2 }).value).toBe(
      "150.00",
    );
    expect(
      convertUnit(unit("1", "gigabyte"), "megabyte", { scale: 0 }).value,
    ).toBe("1000");
    expect(
      convertUnit(unit("1", "kilowatt-hour"), "joule", { scale: 0 }).value,
    ).toBe("3600000");
    expect(
      convertUnit(unit("1", "bar"), "kilopascal", { scale: 2 }).value,
    ).toBe("100.00");
    expect(
      convertUnit(unit("2", "megahertz"), "hertz", { scale: 0 }).value,
    ).toBe("2000000");
    expect(convertUnit(unit("1", "gallon"), "cup", { scale: 2 }).value).toBe(
      "16.00",
    );
    expect(convertUnit(unit("1", "kibibyte"), "byte", { scale: 0 }).value).toBe(
      "1024",
    );
    expect(
      convertUnit(unit("1", "knot"), "kilometer-per-hour", { scale: 4 }).value,
    ).toBe("1.8520");
    expect(
      convertUnit(unit("90", "degree"), "radian", { scale: 6 }).value,
    ).toBe("1.570796");
    expect(
      convertUnit(unit("1", "g-force"), "meter-per-second-squared", {
        scale: 5,
      }).value,
    ).toBe("9.80665");
    expect(
      convertUnit(unit("1000", "newton"), "kilonewton", { scale: 2 }).value,
    ).toBe("1.00");
    expect(
      convertUnit(unit("10", "newton-meter"), "pound-foot", { scale: 4 }).value,
    ).toBe("7.3756");
    expect(
      convertUnit(
        unit("1", "gram-per-cubic-centimeter"),
        "kilogram-per-cubic-meter",
        { scale: 0 },
      ).value,
    ).toBe("1000");
  });

  it("converts offset temperature units with rational formulas", () => {
    expect(
      convertUnit(unit("0", "celsius"), "fahrenheit", { scale: 2 }).value,
    ).toBe("32.00");
    expect(
      convertUnit(unit("32", "fahrenheit"), "celsius", { scale: 2 }).value,
    ).toBe("0.00");
    expect(
      convertUnit(unit("273.15", "kelvin"), "celsius", { scale: 2 }).value,
    ).toBe("0.00");
  });

  it("rejects incompatible conversion requests", () => {
    expect(canConvertUnit("kilometer", "meter")).toBe(true);
    expect(canConvertUnit("kilometer", "kilogram")).toBe(false);
    expect(canConvertUnit("celsius", "fahrenheit")).toBe(true);
    expect(() => convertUnit(unit("1", "kilometer"), "kilogram")).toThrow(
      "INVALID_UNIT",
    );
  });

  it("rejects unit values whose dimension does not match the registry", () => {
    const mismatchedUnit = {
      dimension: "mass",
      kind: "unit",
      unit: "kilometer",
      value: "1",
    } as const;

    expect(() => formatUnit(mismatchedUnit)).toThrow("INVALID_UNIT");
    expect(() => convertUnit(mismatchedUnit, "meter")).toThrow("INVALID_UNIT");
    expect(() =>
      getPreferredUnitForValue(mismatchedUnit, { locale: "en-US" }),
    ).toThrow("INVALID_UNIT");
    expect(() =>
      convertUnitForLocale(mismatchedUnit, { locale: "en-US" }),
    ).toThrow("INVALID_UNIT");
    expect(() => convertUnitToBestFit(mismatchedUnit)).toThrow("INVALID_UNIT");
  });

  it("resolves locale-aware preferred unit systems and target units", () => {
    expect(getUnitSystemForLocale()).toBe("metric");
    expect(getUnitSystemForLocale("tr-TR")).toBe("metric");
    expect(getUnitSystemForLocale("en-US")).toBe("us");
    expect(getUnitSystemForLocale("en_GB")).toBe("uk");
    expect(getPreferredUnitForDimension("pressure", { locale: "en-US" })).toBe(
      "psi",
    );
    expect(getPreferredUnitForDimension("pressure", { locale: "tr-TR" })).toBe(
      "bar",
    );
    expect(
      getPreferredUnitForValue(unit("10", "kilometer"), {
        locale: "en-US",
      }),
    ).toBe("mile");
    expect(getPreferredUnitForDimension("force", { locale: "en-US" })).toBe(
      "pound-force",
    );
    expect(getPreferredUnitForDimension("torque", { locale: "tr-TR" })).toBe(
      "newton-meter",
    );
  });

  it("keeps locale preferences and best-fit candidates dimension-safe", () => {
    const dimensions = new Set(
      getRegisteredUnits().map((registeredUnit) => registeredUnit.dimension),
    );

    for (const dimension of dimensions) {
      for (const unitSystem of ["metric", "uk", "us"] as const) {
        const preferredUnit = getPreferredUnitForDimension(dimension, {
          unitSystem,
        });

        expect(getUnitMeta(preferredUnit).dimension).toBe(dimension);
      }

      for (const unitSystem of ["metric", "uk", "us"] as const) {
        for (const candidate of getUnitBestFitCandidates(dimension, {
          unitSystem,
        })) {
          expect(getUnitMeta(candidate).dimension).toBe(dimension);
          expect(
            canConvertUnit(
              candidate,
              getPreferredUnitForDimension(dimension, {
                unitSystem,
              }),
            ),
          ).toBe(true);
        }
      }
    }
  });

  it("converts unit values into locale preference profiles", () => {
    expect(
      convertUnitForLocale(unit("1", "kilometer"), {
        locale: "en-US",
        scale: 4,
      }),
    ).toEqual({
      dimension: "length",
      kind: "unit",
      unit: "mile",
      value: "0.6214",
    });
    expect(
      convertUnitForLocale(unit("1", "bar"), {
        locale: "en-US",
        scale: 4,
      }),
    ).toEqual({
      dimension: "pressure",
      kind: "unit",
      unit: "psi",
      value: "14.5038",
    });
    const metricDistance = unit("10", "kilometer");
    expect(
      convertUnitForLocale(metricDistance, { locale: "tr-TR", scale: 2 }),
    ).toBe(metricDistance);
  });

  it("formats unit values through locale preference profiles", () => {
    expect(
      formatUnitForLocale(unit("1", "bar"), { locale: "en-US", scale: 4 }),
    ).toBe("14.5038 psi");
    expect(
      formatUnitForLocale(unit("1", "bar"), {
        locale: "tr-TR",
        scale: 2,
        unitDisplay: "long",
      }),
    ).toBe("1 bar");
    expect(
      formatUnitForLocale(unit("10", "kilometer"), {
        locale: "en-US",
        scale: 2,
        unitDisplay: "long",
      }),
    ).toBe("6.21 miles");
  });

  it("selects best-fit units by magnitude and unit system", () => {
    expect(getUnitBestFitCandidates("length")).toContain("kilometer");
    expect(
      convertUnitToBestFit(unit("1500", "meter"), { scale: 2 }),
    ).toMatchObject({
      unit: "kilometer",
      value: "1.50",
    });
    expect(
      convertUnitToBestFit(unit("0.005", "meter"), { scale: 0 }),
    ).toMatchObject({
      unit: "millimeter",
      value: "5",
    });
    expect(
      convertUnitToBestFit(unit("1536", "byte"), { scale: 2 }),
    ).toMatchObject({
      unit: "kilobyte",
      value: "1.54",
    });
    expect(
      convertUnitToBestFit(unit("1609.344", "meter"), {
        scale: 2,
        unitSystem: "us",
      }),
    ).toMatchObject({
      unit: "mile",
      value: "1.00",
    });
    expect(
      convertUnitToBestFit(unit("7200", "second"), { scale: 2 }),
    ).toMatchObject({
      unit: "hour",
      value: "2.00",
    });
    expect(formatUnitBestFit(unit("1500", "meter"), { scale: 1 })).toBe(
      "1.5 km",
    );
    expect(
      convertUnitToBestFit(unit("-1500", "meter"), { scale: 2 }),
    ).toMatchObject({
      unit: "kilometer",
      value: "-1.50",
    });
    const zeroMeters = unit("0", "meter");
    expect(convertUnitToBestFit(zeroMeters)).toBe(zeroMeters);
    expect(() =>
      convertUnitToBestFit(unit("1", "meter"), {
        candidates: ["gram"],
      }),
    ).toThrow("INVALID_UNIT");
  });

  it("rolls best-fit units up when rounding reaches the next unit", () => {
    const cases: [string, string, string, string, string][] = [
      ["999.996", "meter", "1.00", "kilometer", "1,0 km"],
      ["999999", "byte", "1.00", "megabyte", "1,0 MB"],
      ["59.999", "second", "1.00", "minute", "1,0 min"],
      ["3599.99", "second", "1.00", "hour", "1,0 h"],
      ["-999.996", "meter", "-1.00", "kilometer", "-1,0 km"],
    ];

    for (const [value, unitCode, expectedValue, expectedUnit] of cases) {
      expect(
        convertUnitToBestFit(unit(value, unitCode), { scale: 2 }),
      ).toMatchObject({ unit: expectedUnit, value: expectedValue });
    }

    for (const [value, unitCode, , , expectedText] of cases) {
      expect(
        formatUnitBestFit(unit(value, unitCode), {
          locale: "tr-TR",
          maximumFractionDigits: 1,
        }),
      ).toBe(expectedText);
    }

    expect(
      convertUnitToBestFit(unit("3575", "second"), { scale: 0 }),
    ).toMatchObject({ unit: "hour", value: "1" });
    expect(formatUnitBestFit(unit("3575", "second"), { scale: 0 })).toBe("1 h");
  });

  it("keeps the smaller best-fit unit when rounding stays below the next unit", () => {
    expect(
      convertUnitToBestFit(unit("500", "meter"), { scale: 0 }),
    ).toMatchObject({ unit: "meter", value: "500" });
    expect(
      convertUnitToBestFit(unit("999.994", "meter"), { scale: 2 }),
    ).toMatchObject({ unit: "meter", value: "999.99" });
    expect(
      convertUnitToBestFit(unit("999.996", "meter"), {
        roundingMode: "trunc",
        scale: 2,
      }),
    ).toMatchObject({ unit: "meter", value: "999.99" });
    expect(
      formatUnitBestFit(unit("999.94", "meter"), { maximumFractionDigits: 1 }),
    ).toBe("999.9 m");
    expect(
      convertUnitToBestFit(unit("999.996", "kilometer"), { scale: 2 }),
    ).toMatchObject({ unit: "kilometer", value: "1000.00" });
  });

  it("chooses long unit plurals from the displayed number", () => {
    const long = (value: string, unitCode: string, options = {}) =>
      formatUnit(unit(value, unitCode), { unitDisplay: "long", ...options });

    expect(long("0.999", "kilogram", { maximumFractionDigits: 0 })).toBe(
      "1 kilogram",
    );
    expect(long("1", "kilogram", { minimumFractionDigits: 2 })).toBe(
      "1.00 kilograms",
    );
    expect(long("1", "kilogram")).toBe("1 kilogram");
    expect(long("2", "kilogram")).toBe("2 kilograms");
    expect(
      formatUnitBestFit(unit("999.5", "meter"), {
        maximumFractionDigits: 0,
        unitDisplay: "long",
      }),
    ).toBe("1 kilometer");
  });

  it("converts exactly without an explicit scale and keeps rational factors exact", () => {
    const convert = (value: string, from: string, to: string, options = {}) =>
      convertUnit(unit(value, from), to, options).value;

    expect(convert("1", "nanometer", "meter")).toBe("0.000000001");
    expect(convert("1", "milligram", "tonne")).toBe("0.000000001");
    expect(convert("1", "kilometer", "meter")).toBe("1000");
    expect(convert("100", "fahrenheit", "celsius")).toBe("37.777778");
    expect(
      convert("1.8", "kilometer-per-hour", "meter-per-second", {
        roundingMode: "halfEven",
        scale: 0,
      }),
    ).toBe("0");
    expect(
      convert("180", "degree", "turn", { roundingMode: "halfEven", scale: 0 }),
    ).toBe("0");
    expect(
      convert("36", "kilometer-per-hour", "meter-per-second", { scale: 25 }),
    ).toBe(`10.${"0".repeat(25)}`);
    expect(formatUnitBestFit(unit("999.6", "meter"))).toBe("999.6 m");
  });

  it("reads the region and -u-ms- keyword from locale extensions", () => {
    expect(getUnitSystemForLocale("en-US-u-nu-latn")).toBe("us");
    expect(getUnitSystemForLocale("en-GB-u-ca-gregory")).toBe("uk");
    expect(getUnitSystemForLocale("de-DE-u-ms-ussystem")).toBe("us");
    expect(getUnitSystemForLocale("en-US-u-ms-metric")).toBe("metric");
  });

  it("matches short unit symbols case-sensitively", () => {
    expect(parseUnit("5 MHz").unit).toBe("megahertz");
    expect(() => parseUnit("5 mHz")).toThrow("INVALID_UNIT");
    expect(parseUnit("5 mA").unit).toBe("milliampere");
    expect(() => parseUnit("5 MA")).toThrow("INVALID_UNIT");
    expect(parseUnit("5 GB").unit).toBe("gigabyte");
    expect(() => parseUnit("5 Gb")).toThrow("INVALID_UNIT");
    expect(parseUnit("5 kB").unit).toBe("kilobyte");
    expect(() => parseUnit("5 b")).toThrow("INVALID_UNIT");
    expect(parseUnit("5 Meters").unit).toBe("meter");
    expect(unit("1", "METER").unit).toBe("meter");
  });

  it("protects built-in units and aliases from silent overwrite", () => {
    const labels = {
      short: "MB",
      narrow: "MB",
      long: { one: "MB", other: "MB" },
    };

    expect(() =>
      registerUnit({ code: "meter", dimension: "mass", labels }),
    ).toThrow("INVALID_UNIT");
    expect(() =>
      registerUnit({ code: "custom-byte", dimension: "data", labels }),
    ).toThrow("INVALID_UNIT");
    expect(getUnitMeta("meter").dimension).toBe("length");

    const custom = {
      code: "test-smoot",
      dimension: "length",
      conversionFactorToBase: "1.7018",
      labels: {
        short: "smt",
        narrow: "smt",
        long: { one: "test smoot", other: "test smoots" },
      },
    };

    // Re-registering a custom unit (for example after Fast Refresh) is allowed.
    expect(registerUnit(custom).code).toBe("test-smoot");
    expect(registerUnit(custom).code).toBe("test-smoot");
  });

  it("returns typed safe failures for unknown units", () => {
    const constructorResult = safeUnit("1", "unknown-unit");
    const parseResult = safeParseUnit("12.5 unknown-unit");

    expect(constructorResult.ok).toBe(false);
    expect(parseResult.ok).toBe(false);

    if (!constructorResult.ok) {
      expect(constructorResult.error.code).toBe("INVALID_UNIT");
    }

    if (!parseResult.ok) {
      expect(parseResult.error.code).toBe("INVALID_UNIT");
    }
  });

  it("creates reusable unit input option profiles", () => {
    expect(createUnitInputOptions("m²", { locale: "tr-TR" })).toEqual(
      expect.objectContaining({
        locale: "tr-TR",
        maximumFractionDigits: 2,
        mode: "unit",
        unit: "square-meter",
      }),
    );
    expect(createUnitInputOptions("kilowatt-hour")).toEqual(
      expect.objectContaining({
        allowDecimal: true,
        maximumFractionDigits: 2,
        mode: "unit",
        trailingZeroDisplay: "stripIfInteger",
        unit: "kilowatt-hour",
      }),
    );

    const byteOptions = createUnitInputOptions("byte");

    expect(byteOptions).toEqual(
      expect.objectContaining({
        allowDecimal: false,
        maximumFractionDigits: 0,
        mode: "unit",
        trailingZeroDisplay: "stripIfInteger",
        unit: "byte",
      }),
    );
    expect(sanitizeNumberInputText("1.5", byteOptions)).toBe("1");
  });
});
