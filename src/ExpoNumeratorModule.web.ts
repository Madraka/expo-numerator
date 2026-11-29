import { NativeModule, registerWebModule } from "expo";

import type {
  NumberSeparators,
  PlatformInfo,
} from "./ExpoNumeratorModule.types";

class ExpoNumeratorModule extends NativeModule {
  getPlatformInfo(): PlatformInfo {
    return {
      platform: "web",
      moduleName: "ExpoNumeratorModule",
      native: false,
    };
  }

  getPreferredLocale(): string | null {
    if (typeof navigator === "undefined") {
      return null;
    }

    return navigator.languages?.[0] ?? navigator.language ?? null;
  }

  getNumberSeparators(locale?: string): NumberSeparators {
    // A 7-digit sample with forced grouping: locales such as es-ES and pl-PL
    // do not group 4-digit numbers, which hid their group separator.
    const parts = new Intl.NumberFormat(locale, {
      useGrouping: true,
    }).formatToParts(1234567.5);

    return {
      decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
      grouping: parts.find((part) => part.type === "group")?.value ?? ",",
    };
  }
}

export default registerWebModule(ExpoNumeratorModule, "ExpoNumeratorModule");
