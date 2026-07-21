import type { IbanCountryMeta, IbanRegistryInfo } from "./ibanTypes";
import { NumeratorError } from "../core/errors/NumeratorError";

type IbanCountrySpec = {
  readonly ibanLength: number;
  readonly bbanPattern: string;
};

export const IBAN_REGISTRY_RELEASE = 102;
export const IBAN_REGISTRY_PUBLISHED = "2026-06";
export const IBAN_REGISTRY_SOURCE_URL =
  "https://www.swift.com/swift-resource/9606/download";

// SWIFT ISO 13616 IBAN Registry, Release 102 (June 2026).
// The registry grants third parties a non-exclusive, royalty-free licence to
// use the published information. Patterns describe the BBAN after the first
// four IBAN characters (country code and check digits).
const IBAN_COUNTRY_SPECS: Readonly<Record<string, IbanCountrySpec>> =
  Object.freeze({
    AD: spec(24, "[0-9]{8}[A-Z0-9]{12}"),
    AE: spec(23, "[0-9]{19}"),
    AL: spec(28, "[0-9]{8}[A-Z0-9]{16}"),
    AT: spec(20, "[0-9]{16}"),
    AZ: spec(28, "[A-Z]{4}[A-Z0-9]{20}"),
    BA: spec(20, "[0-9]{16}"),
    BE: spec(16, "[0-9]{12}"),
    BG: spec(22, "[A-Z]{4}[0-9]{6}[A-Z0-9]{8}"),
    BH: spec(22, "[A-Z]{4}[A-Z0-9]{14}"),
    BI: spec(27, "[0-9]{23}"),
    BR: spec(29, "[0-9]{23}[A-Z][A-Z0-9]"),
    BY: spec(28, "[A-Z0-9]{4}[0-9]{4}[A-Z0-9]{16}"),
    CH: spec(21, "[0-9]{5}[A-Z0-9]{12}"),
    CR: spec(22, "[0-9]{18}"),
    CY: spec(28, "[0-9]{8}[A-Z0-9]{16}"),
    CZ: spec(24, "[0-9]{20}"),
    DE: spec(22, "[0-9]{18}"),
    DJ: spec(27, "[0-9]{23}"),
    DK: spec(18, "[0-9]{14}"),
    DO: spec(28, "[A-Z]{4}[0-9]{20}"),
    EE: spec(20, "[0-9]{16}"),
    EG: spec(29, "[0-9]{25}"),
    ES: spec(24, "[0-9]{20}"),
    FI: spec(18, "[0-9]{14}"),
    FK: spec(18, "[A-Z]{2}[0-9]{12}"),
    FO: spec(18, "[0-9]{14}"),
    FR: spec(27, "[0-9]{10}[A-Z0-9]{11}[0-9]{2}"),
    GB: spec(22, "[A-Z]{4}[0-9]{14}"),
    GE: spec(22, "[A-Z]{2}[0-9]{16}"),
    GI: spec(23, "[A-Z]{4}[A-Z0-9]{15}"),
    GL: spec(18, "[0-9]{14}"),
    GR: spec(27, "[0-9]{7}[A-Z0-9]{16}"),
    GT: spec(28, "[A-Z0-9]{24}"),
    HN: spec(28, "[A-Z]{4}[0-9]{20}"),
    HR: spec(21, "[0-9]{17}"),
    HU: spec(28, "[0-9]{24}"),
    IE: spec(22, "[A-Z]{4}[0-9]{14}"),
    IL: spec(23, "[0-9]{19}"),
    IQ: spec(23, "[A-Z]{4}[0-9]{15}"),
    IS: spec(26, "[0-9]{22}"),
    IT: spec(27, "[A-Z][0-9]{10}[A-Z0-9]{12}"),
    JO: spec(30, "[A-Z]{4}[0-9]{4}[A-Z0-9]{18}"),
    KW: spec(30, "[A-Z]{4}[A-Z0-9]{22}"),
    KZ: spec(20, "[0-9]{3}[A-Z0-9]{13}"),
    LB: spec(28, "[0-9]{4}[A-Z0-9]{20}"),
    LC: spec(32, "[A-Z]{4}[A-Z0-9]{24}"),
    LI: spec(21, "[0-9]{5}[A-Z0-9]{12}"),
    LT: spec(20, "[0-9]{16}"),
    LU: spec(20, "[0-9]{3}[A-Z0-9]{13}"),
    LV: spec(21, "[A-Z]{4}[A-Z0-9]{13}"),
    LY: spec(25, "[0-9]{21}"),
    MC: spec(27, "[0-9]{10}[A-Z0-9]{11}[0-9]{2}"),
    MD: spec(24, "[A-Z0-9]{20}"),
    ME: spec(22, "[0-9]{18}"),
    MK: spec(19, "[0-9]{3}[A-Z0-9]{10}[0-9]{2}"),
    MN: spec(20, "[0-9]{16}"),
    MR: spec(27, "[0-9]{23}"),
    MT: spec(31, "[A-Z]{4}[0-9]{5}[A-Z0-9]{18}"),
    MU: spec(30, "[A-Z]{4}[0-9]{19}[A-Z]{3}"),
    NI: spec(28, "[A-Z]{4}[0-9]{20}"),
    NL: spec(18, "[A-Z]{4}[0-9]{10}"),
    NO: spec(15, "[0-9]{11}"),
    OM: spec(23, "[0-9]{3}[A-Z0-9]{16}"),
    PK: spec(24, "[A-Z]{4}[A-Z0-9]{16}"),
    PL: spec(28, "[0-9]{24}"),
    PS: spec(29, "[A-Z]{4}[A-Z0-9]{21}"),
    PT: spec(25, "[0-9]{21}"),
    QA: spec(29, "[A-Z]{4}[A-Z0-9]{21}"),
    RO: spec(24, "[A-Z]{4}[A-Z0-9]{16}"),
    RS: spec(22, "[0-9]{18}"),
    RU: spec(33, "[0-9]{14}[A-Z0-9]{15}"),
    SA: spec(24, "[0-9]{2}[A-Z0-9]{18}"),
    SC: spec(31, "[A-Z]{4}[0-9]{20}[A-Z]{3}"),
    SD: spec(18, "[0-9]{14}"),
    SE: spec(24, "[0-9]{20}"),
    SI: spec(19, "[0-9]{15}"),
    SK: spec(24, "[0-9]{20}"),
    SM: spec(27, "[A-Z][0-9]{10}[A-Z0-9]{12}"),
    SO: spec(23, "[0-9]{19}"),
    ST: spec(25, "[0-9]{21}"),
    SV: spec(28, "[A-Z]{4}[0-9]{20}"),
    TL: spec(23, "[0-9]{19}"),
    TN: spec(24, "[0-9]{20}"),
    TR: spec(26, "[0-9]{6}[A-Z0-9]{16}"),
    UA: spec(29, "[0-9]{6}[A-Z0-9]{19}"),
    VA: spec(22, "[0-9]{18}"),
    VG: spec(24, "[A-Z]{4}[0-9]{16}"),
    XK: spec(20, "[0-9]{16}"),
    YE: spec(30, "[A-Z]{4}[0-9]{4}[A-Z0-9]{18}"),
  });

const IBAN_COUNTRIES = Object.freeze(
  Object.entries(IBAN_COUNTRY_SPECS).map(([countryCode, countrySpec]) =>
    Object.freeze({
      countryCode,
      ibanLength: countrySpec.ibanLength,
      bbanLength: countrySpec.ibanLength - 4,
    }),
  ),
);

const IBAN_REGISTRY_INFO: IbanRegistryInfo = Object.freeze({
  release: IBAN_REGISTRY_RELEASE,
  published: IBAN_REGISTRY_PUBLISHED,
  countryCount: IBAN_COUNTRIES.length,
  source: "SWIFT ISO 13616 IBAN Registry",
  sourceUrl: IBAN_REGISTRY_SOURCE_URL,
});

export function getIbanCountries(): readonly IbanCountryMeta[] {
  return IBAN_COUNTRIES;
}

export function getIbanCountryMeta(countryCode: string): IbanCountryMeta {
  const normalized = normalizeCountryCode(countryCode);
  const country = IBAN_COUNTRIES.find(
    (candidate) => candidate.countryCode === normalized,
  );

  if (country === undefined) {
    throw new NumeratorError("INVALID_IBAN_COUNTRY", {
      countryCode: normalized,
    });
  }

  return country;
}

export function getIbanRegistryInfo(): IbanRegistryInfo {
  return IBAN_REGISTRY_INFO;
}

export function getIbanCountrySpec(
  countryCode: string,
): IbanCountrySpec | null {
  return IBAN_COUNTRY_SPECS[countryCode] ?? null;
}

function spec(ibanLength: number, bbanPattern: string): IbanCountrySpec {
  return Object.freeze({ ibanLength, bbanPattern });
}

function normalizeCountryCode(countryCode: string): string {
  if (typeof countryCode !== "string" || !/^[A-Za-z]{2}$/.test(countryCode)) {
    throw new NumeratorError("INVALID_IBAN_COUNTRY", {
      reason: "countryCode",
    });
  }

  return countryCode.toUpperCase();
}
