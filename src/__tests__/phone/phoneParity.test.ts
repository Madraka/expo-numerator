import {
  formatPhone,
  getPhoneExampleNumber,
  isMobileEligiblePhoneNumber,
  parsePhone,
  safeParsePhone,
} from "../../index";
import type { PhoneNumberType, PhoneRegionCode } from "../../phone";

declare const require: (moduleName: string) => any;

const google = require("google-libphonenumber");
const libPhoneNumberMax = require("libphonenumber-js/max");
const googlePhoneUtil = google.PhoneNumberUtil.getInstance();
const googleFormat = google.PhoneNumberFormat;
const googleType = google.PhoneNumberType;

const GOOGLE_TYPE_TO_PHONE_TYPE = new Map<number, PhoneNumberType>([
  [googleType.FIXED_LINE, "FIXED_LINE"],
  [googleType.MOBILE, "MOBILE"],
  [googleType.FIXED_LINE_OR_MOBILE, "FIXED_LINE_OR_MOBILE"],
  [googleType.TOLL_FREE, "TOLL_FREE"],
  [googleType.PREMIUM_RATE, "PREMIUM_RATE"],
  [googleType.SHARED_COST, "SHARED_COST"],
  [googleType.VOIP, "VOIP"],
  [googleType.PERSONAL_NUMBER, "PERSONAL_NUMBER"],
  [googleType.PAGER, "PAGER"],
  [googleType.UAN, "UAN"],
  [googleType.VOICEMAIL, "VOICEMAIL"],
  [googleType.UNKNOWN, "UNKNOWN"],
]);

const PARITY_REGIONS: readonly PhoneRegionCode[] = [
  "TR",
  "US",
  "CA",
  "GB",
  "DE",
  "FR",
  "IN",
  "JP",
  "BR",
  "AU",
  "MX",
  "ZA",
  "CN",
  "KR",
  "AE",
  "AF",
  "AD",
];

describe("phone libphonenumber parity", () => {
  it.each(PARITY_REGIONS)(
    "matches Google mobile example parse/format/type for %s",
    (region) => {
      const e164 = getPhoneExampleNumber(region, { type: "mobile" });
      const ours = parsePhone(e164, {
        includeNonGeographic: true,
        metadataProfile: "max",
        validationMode: "strict",
      });
      const oracle = googlePhoneUtil.parse(e164);
      const expectedType = GOOGLE_TYPE_TO_PHONE_TYPE.get(
        googlePhoneUtil.getNumberType(oracle),
      );

      expect(ours.e164).toBe(googlePhoneUtil.format(oracle, googleFormat.E164));
      expect(ours.isPossible).toBe(googlePhoneUtil.isPossibleNumber(oracle));
      expect(ours.isValid).toBe(googlePhoneUtil.isValidNumber(oracle));
      expect(ours.type).toBe(expectedType);
      expect(formatPhone(ours, { format: "international", region })).toBe(
        googlePhoneUtil.format(oracle, googleFormat.INTERNATIONAL),
      );
      expect(formatPhone(ours, { format: "national", region })).toBe(
        googlePhoneUtil.format(oracle, googleFormat.NATIONAL),
      );
    },
  );

  it("keeps shared calling-code candidates aligned with Google validity", () => {
    const cases = [
      ["+12015550123", "US"],
      ["+14165550123", "CA"],
      ["+77012345678", "KZ"],
      ["+74951234567", "RU"],
      ["+590690001234", "GP"],
    ] as const;

    for (const [e164, region] of cases) {
      const ours = parsePhone(e164, {
        defaultRegion: region,
        includeNonGeographic: true,
        metadataProfile: "max",
        validationMode: "strict",
      });
      const oracle = googlePhoneUtil.parse(e164, region);

      expect(ours.e164).toBe(googlePhoneUtil.format(oracle, googleFormat.E164));
      expect(ours.isValid).toBe(googlePhoneUtil.isValidNumber(oracle));
      expect(ours.possibleRegions).toContain(region);
    }
  });

  it("supports required non-geographic global service codes", () => {
    const cases = [
      "+80012345678",
      "+80812345678",
      "+870301234567",
      "+878101234567890",
      "+881612345678",
      "+8823421234",
      "+883510012345",
      "+88812345678901",
      "+979123456789",
    ];

    for (const e164 of cases) {
      const ours = safeParsePhone(e164, {
        includeNonGeographic: true,
        metadataProfile: "max",
        validationMode: "strict",
      });
      const oracle = googlePhoneUtil.parse(e164);

      expect(ours.ok).toBe(true);
      expect(ours.ok ? ours.value.isValid : false).toBe(
        googlePhoneUtil.isValidNumber(oracle),
      );
    }
  });

  it("matches libphonenumber-js max smoke behavior for selected examples", () => {
    for (const region of ["TR", "GB", "DE", "FR", "JP"] as const) {
      const e164 = getPhoneExampleNumber(region, { type: "mobile" });
      const ours = parsePhone(e164, {
        metadataProfile: "max",
        validationMode: "strict",
      });
      const secondary = libPhoneNumberMax.parsePhoneNumberFromString(e164);

      expect(secondary?.number).toBe(ours.e164);
      expect(secondary?.isValid()).toBe(ours.isValid);
      expect(secondary?.formatInternational()).toContain(
        ours.countryCallingCode,
      );
    }
  });
});

describe("phone region and type parity with google-libphonenumber", () => {
  // Known differences caused by the pinned metadata snapshot being newer than
  // the google-libphonenumber oracle (Western Sahara shares +212 with Morocco).
  const SNAPSHOT_REGION_DIFFERENCES = new Set(["+212528812345"]);

  it("resolves region, validity and type for every example number", () => {
    const mismatches: string[] = [];
    let checked = 0;

    for (const region of googlePhoneUtil.getSupportedRegions() as string[]) {
      for (const typeValue of Object.values(googleType) as number[]) {
        const example = googlePhoneUtil.getExampleNumberForType(
          region,
          typeValue,
        );

        if (!example) {
          continue;
        }

        const e164 = googlePhoneUtil.format(example, googleFormat.E164);
        const value = parsePhone(e164, { validationMode: "possible" });
        const expectedRegion = googlePhoneUtil.getRegionCodeForNumber(example);
        const expectedValid = googlePhoneUtil.isValidNumber(example);
        const expectedType = GOOGLE_TYPE_TO_PHONE_TYPE.get(
          googlePhoneUtil.getNumberType(example),
        );

        checked += 1;

        if (
          value.region !== expectedRegion &&
          !SNAPSHOT_REGION_DIFFERENCES.has(e164)
        ) {
          mismatches.push(
            `${e164} region ${value.region} != ${expectedRegion}`,
          );
        }

        if (value.isValid !== expectedValid) {
          mismatches.push(`${e164} valid ${value.isValid} != ${expectedValid}`);
        } else if (
          expectedValid &&
          (value.type ?? "UNKNOWN") !== expectedType
        ) {
          mismatches.push(`${e164} type ${value.type} != ${expectedType}`);
        }
      }
    }

    expect(checked).toBeGreaterThan(1000);
    expect(mismatches).toEqual([]);
  });

  it("keeps national input that starts with the calling-code digits national", () => {
    const cases = [
      ["IN", "9123456789", "+919123456789"],
      ["IT", "3912345678", "+393912345678"],
      ["DE", "4912345678", "+494912345678"],
      ["BR", "55961234567", "+5555961234567"],
      ["TR", "905012345678", "+905012345678"],
    ] as const;

    for (const [region, input, expected] of cases) {
      expect(
        parsePhone(input, { defaultRegion: region, validationMode: "possible" })
          .e164,
      ).toBe(expected);
    }
  });

  it("does not treat NANP toll-free or premium-rate numbers as mobile", () => {
    expect(isMobileEligiblePhoneNumber("+19002123456")).toBe(false);
    expect(isMobileEligiblePhoneNumber("+18002123456")).toBe(false);
    expect(isMobileEligiblePhoneNumber("+12015550123")).toBe(true);
    expect(parsePhone("+12015550123").region).toBe("US");
    expect(parsePhone("+447781123456").region).toBe("GG");
  });
});

describe("phone formatting parity with google-libphonenumber", () => {
  // Formatting rules that differ between the pinned metadata snapshot and the
  // google-libphonenumber oracle version.
  const SNAPSHOT_FORMAT_DIFFERENCES = new Set([
    "+911800123456",
    "+441534456789",
    "+77123456789",
    "+421221234567",
  ]);

  it("formats every valid example number like libphonenumber", () => {
    const mismatches: string[] = [];
    const seen = new Set<string>();

    for (const region of googlePhoneUtil.getSupportedRegions() as string[]) {
      for (const typeValue of Object.values(googleType) as number[]) {
        const example = googlePhoneUtil.getExampleNumberForType(
          region,
          typeValue,
        );

        if (!example || !googlePhoneUtil.isValidNumber(example)) {
          continue;
        }

        const e164 = googlePhoneUtil.format(example, googleFormat.E164);

        if (seen.has(e164) || SNAPSHOT_FORMAT_DIFFERENCES.has(e164)) {
          continue;
        }

        seen.add(e164);

        const national = formatPhone(e164, { format: "national" });
        const international = formatPhone(e164, { format: "international" });
        const expectedNational = googlePhoneUtil.format(
          example,
          googleFormat.NATIONAL,
        );
        const expectedInternational = googlePhoneUtil.format(
          example,
          googleFormat.INTERNATIONAL,
        );

        if (national !== expectedNational) {
          mismatches.push(
            `${e164} national ${national} != ${expectedNational}`,
          );
        }

        if (international !== expectedInternational) {
          mismatches.push(
            `${e164} international ${international} != ${expectedInternational}`,
          );
        }
      }
    }

    expect(seen.size).toBeGreaterThan(900);
    expect(mismatches).toEqual([]);
  });

  it("applies the national prefix rule to the format template (Argentina)", () => {
    expect(formatPhone("+5491123456789", { format: "national" })).toBe(
      "011 15-2345-6789",
    );
  });
});
