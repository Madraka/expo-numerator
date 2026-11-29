import {
  IBAN_REGISTRY_RELEASE,
  formatIban,
  formatIbanAccessibilityLabel,
  getIbanCountries,
  getIbanCountryMeta,
  getIbanLast4,
  getIbanRegistryInfo,
  isIbanValue,
  isValidIban,
  maskIban,
  normalizeIban,
  parseIban,
  passesIbanChecksum,
  safeParseIban,
  sanitizeIbanInputText,
  validateIban,
} from "../../iban";

const VALID_IBANS = [
  "TR330006100519786457841326",
  "DE89370400440532013000",
  "GB82WEST12345698765432",
  "NL91ABNA0417164300",
  "SA0380000000608010167519",
  "BR1500000000000010932840814P2",
  "BY13NBRB3600900000002Z00AB00",
  "GE29NB0000000101904917",
  "IE29AIBK93115212345678",
  "PK36SCBL0000001123456702",
  "PS92PALS000000000400123456702",
  "VG96VPVG0000012345678901",
] as const;

describe("IBAN domain", () => {
  it("accepts the printed IBAN label before the number", () => {
    expect(validateIban("IBAN GB82 WEST 1234 5698 7654 32").status).toBe(
      "valid",
    );
    expect(validateIban("IBAN: GB82WEST12345698765432").status).toBe("valid");
    expect(sanitizeIbanInputText("IBAN GB82 WEST")).toBe("GB82WEST");
    expect(sanitizeIbanInputText("IBA")).toBe("IBA");
  });

  it("normalizes Unicode digits and formats print groups", () => {
    expect(normalizeIban("tr٣٣ ٠٠٠٦-١٠٠٥ ١٩٧٨ ٦٤٥٧ ٨٤١٣ ٢٦")).toBe(
      "TR330006100519786457841326",
    );
    expect(formatIban(VALID_IBANS[0])).toBe("TR33 0006 1005 1978 6457 8413 26");
    expect(formatIban(VALID_IBANS[3], { separator: "-" })).toBe(
      "NL91-ABNA-0417-1643-00",
    );
  });

  it.each(VALID_IBANS)("validates official-format example %s", (value) => {
    expect(passesIbanChecksum(value)).toBe(true);
    expect(isValidIban(value)).toBe(true);
    expect(validateIban(value)).toEqual(
      expect.objectContaining({
        status: "valid",
        isValidFormat: true,
        passesChecksum: true,
      }),
    );
  });

  it("returns precise non-verification validation states", () => {
    expect(validateIban("").status).toBe("empty");
    expect(validateIban("T").status).toBe("incomplete");
    expect(validateIban("ZZ12").status).toBe("invalid-country");
    expect(validateIban("TR33").status).toBe("incomplete");
    expect(validateIban("TRAA0006100519786457841326").status).toBe(
      "invalid-structure",
    );
    expect(validateIban("TR33000610051978645784132").status).toBe("incomplete");
    expect(validateIban("TR3300061005197864578413260").status).toBe(
      "invalid-length",
    );
    expect(validateIban("TR340006100519786457841326").status).toBe(
      "invalid-checksum",
    );
    expect(validateIban("TR33/0006100519786457841326").status).toBe(
      "invalid-characters",
    );
  });

  it("parses a frozen canonical value without claiming account existence", () => {
    const value = parseIban("TR33 0006 1005 1978 6457 8413 26");

    expect(value).toEqual({
      kind: "iban",
      iban: VALID_IBANS[0],
      countryCode: "TR",
      checkDigits: "33",
      bban: "0006100519786457841326",
    });
    expect(Object.isFrozen(value)).toBe(true);
    expect(isIbanValue(value)).toBe(true);
    expect(isIbanValue({ ...value, countryCode: "DE" })).toBe(false);
  });

  it("provides masked display and accessible last-four output", () => {
    expect(maskIban(VALID_IBANS[0])).toBe("TR33 •••• •••• •••• •••• ••13 26");
    expect(getIbanLast4(VALID_IBANS[0])).toBe("1326");
    expect(formatIbanAccessibilityLabel(VALID_IBANS[0])).toBe(
      "IBAN, TR, ending in 1 3 2 6",
    );
    expect(
      formatIbanAccessibilityLabel(VALID_IBANS[0], {
        endingInLabel: "sonu",
        separateCharacters: false,
      }),
    ).toBe("IBAN, TR, sonu 1326");
  });

  it("keeps invalid failures typed and excludes the full identifier", () => {
    const invalid = "TR340006100519786457841326";
    const result = safeParseIban(invalid);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_IBAN");
      expect(JSON.stringify(result.error)).not.toContain(invalid);
    }
  });

  it("exposes the versioned SWIFT registry metadata", () => {
    expect(IBAN_REGISTRY_RELEASE).toBe(102);
    expect(getIbanCountries()).toHaveLength(89);
    expect(getIbanCountryMeta("tr")).toEqual({
      countryCode: "TR",
      ibanLength: 26,
      bbanLength: 22,
    });
    expect(getIbanRegistryInfo()).toEqual(
      expect.objectContaining({
        release: 102,
        published: "2026-06",
        countryCount: 89,
      }),
    );
    expect(() => getIbanCountryMeta("ZZ")).toThrow("INVALID_IBAN_COUNTRY");
  });
});
