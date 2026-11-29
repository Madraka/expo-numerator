import { parsePhone } from "./parsePhone";
import {
  getGeneratedPhoneCountriesByCallingCode,
  getGeneratedPhoneCountryMeta,
} from "./phoneRegistry";
import type {
  GeneratedPhoneCountryMeta,
  PhoneFormatOptions,
  PhoneValue,
} from "./phoneTypes";

export function formatPhone(
  value: string | PhoneValue,
  options: PhoneFormatOptions = {},
): string {
  const phoneValue =
    typeof value === "string"
      ? parsePhone(value, {
          defaultRegion: options.region,
          includeNonGeographic: true,
          metadataProfile: options.metadataProfile,
          validationMode: "possible",
        })
      : value;
  const format = options.format ?? "international";

  if (format === "e164") {
    return phoneValue.e164;
  }

  if (format === "rfc3966") {
    return `tel:${phoneValue.e164}${
      phoneValue.extension === undefined ? "" : `;ext=${phoneValue.extension}`
    }`;
  }

  const extensionSuffix =
    phoneValue.extension === undefined ? "" : ` ext. ${phoneValue.extension}`;

  const meta = getFormattingMeta(
    getGeneratedPhoneCountryMeta(
      options.region ??
        phoneValue.region ??
        phoneValue.possibleRegions[0] ??
        "US",
    ),
  );
  const national = formatNationalNumber(phoneValue.nationalNumber, meta);

  if (format === "national") {
    return `${national}${extensionSuffix}`;
  }

  return `+${phoneValue.countryCallingCode} ${formatNationalSignificantNumber(
    phoneValue.nationalNumber,
    meta,
    "international",
  )}${extensionSuffix}`;
}

/**
 * libphonenumber formats with the main country's metadata for a calling code.
 * Territories that share a calling code but define no formats of their own
 * (GG/JE/IM use GB's, CC/CX use AU's, BL uses GP's, …) inherit them.
 */
export function getFormattingMeta(
  meta: GeneratedPhoneCountryMeta,
): GeneratedPhoneCountryMeta {
  if (meta.availableFormats !== undefined && meta.availableFormats.length > 0) {
    return meta;
  }

  const mainMeta = getGeneratedPhoneCountriesByCallingCode(
    meta.countryCallingCode,
  ).find(
    (candidate) =>
      candidate.mainCountryForCode === true &&
      candidate.availableFormats !== undefined &&
      candidate.availableFormats.length > 0,
  );

  return mainMeta ?? meta;
}

export function formatNationalNumber(
  nationalNumber: string,
  meta: GeneratedPhoneCountryMeta,
): string {
  // Like libphonenumber, a number that matches none of the region's formats
  // is returned as its unformatted national significant number instead of
  // being grouped by a guessed pattern.
  return formatNationalSignificantNumber(nationalNumber, meta, "national");
}

export function formatNationalSignificantNumber(
  nationalNumber: string,
  meta: GeneratedPhoneCountryMeta,
  mode: "national" | "international" = "national",
): string {
  const formats = getFormatsForMode(meta, mode);
  const availableFormat = formats.find((format) =>
    matchesAvailableFormat(nationalNumber, format),
  );

  if (availableFormat !== undefined) {
    return applyAvailableFormat(nationalNumber, availableFormat, meta, mode);
  }

  return nationalNumber;
}

/**
 * libphonenumber builds a separate international format list when a region
 * declares any `intlFormat`; formats marked "NA" are excluded from it, so
 * such numbers stay unformatted internationally.
 */
function getFormatsForMode(
  meta: GeneratedPhoneCountryMeta,
  mode: "national" | "international",
): NonNullable<GeneratedPhoneCountryMeta["availableFormats"]> {
  const formats = meta.availableFormats ?? [];

  if (
    mode === "national" ||
    !formats.some((format) => format.internationalFormat !== undefined)
  ) {
    return formats;
  }

  return formats.filter((format) => format.internationalFormat !== "NA");
}

function matchesAvailableFormat(
  nationalNumber: string,
  availableFormat: NonNullable<
    GeneratedPhoneCountryMeta["availableFormats"]
  >[number],
): boolean {
  // libphonenumber checks only the last, most specific leadingDigits
  // pattern; matching any of them picks a broader format (IN 1800 numbers).
  const leadingDigits = availableFormat.leadingDigits;
  const specificLeadingDigits = leadingDigits?.[leadingDigits.length - 1];

  if (
    specificLeadingDigits !== undefined &&
    !new RegExp(`^(?:${specificLeadingDigits})`).test(nationalNumber)
  ) {
    return false;
  }

  return new RegExp(`^(?:${availableFormat.pattern})$`).test(nationalNumber);
}

function applyAvailableFormat(
  nationalNumber: string,
  availableFormat: NonNullable<
    GeneratedPhoneCountryMeta["availableFormats"]
  >[number],
  meta: GeneratedPhoneCountryMeta,
  mode: "national" | "international",
): string {
  const pattern = new RegExp(`^(?:${availableFormat.pattern})$`);
  const template =
    mode === "international" &&
    availableFormat.internationalFormat !== undefined &&
    availableFormat.internationalFormat !== "NA"
      ? availableFormat.internationalFormat
      : mode === "national" &&
          availableFormat.nationalPrefixFormattingRule !== undefined
        ? applyNationalPrefixFormattingRule(
            availableFormat.format,
            availableFormat.nationalPrefixFormattingRule,
            meta.nationalPrefix ?? "",
          )
        : availableFormat.format;

  return nationalNumber.replace(pattern, template);
}

/**
 * Mirrors libphonenumber's `formatNsnUsingPattern`: the national prefix rule
 * replaces the first group token *inside the format template* (for Argentina
 * mobile "$2 15-$3-$4" becomes "0$2 15-$3-$4"). Replacing the first group's
 * digits in the already formatted string corrupted numbers whose first
 * template token is not $1.
 */
function applyNationalPrefixFormattingRule(
  format: string,
  rule: string,
  nationalPrefix: string,
): string {
  return format.replace(/\$\d/, (firstGroupToken) =>
    rule
      .replace(/\$NP/g, () => nationalPrefix)
      .replace(/\$FG/g, () => firstGroupToken),
  );
}

export function formatGroupedDigits(
  digits: string,
  groups: readonly number[],
): string {
  if (digits.length === 0) {
    return "";
  }

  const parts: string[] = [];
  let offset = 0;

  for (const groupLength of groups) {
    if (offset >= digits.length) {
      break;
    }

    parts.push(digits.slice(offset, offset + groupLength));
    offset += groupLength;
  }

  if (offset < digits.length) {
    parts.push(digits.slice(offset));
  }

  return parts.filter((part) => part.length > 0).join(" ");
}
