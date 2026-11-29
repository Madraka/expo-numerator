import type { ExpoNumeratorNativeModule } from "./ExpoNumeratorModule.types";

declare const require: (moduleName: string) => unknown;

type ExpoModulesApi = {
  readonly requireOptionalNativeModule?: <T>(moduleName: string) => T | null;
};

/**
 * `expo` is an optional peer, so it is loaded lazily inside a try/catch:
 * Metro treats such requires as optional, and apps without Expo fall back to
 * the JavaScript locale/separator paths instead of failing to resolve `expo`.
 */
function loadExpoNumeratorModule(): ExpoNumeratorNativeModule | null {
  try {
    const expo = require("expo") as ExpoModulesApi;

    return (
      expo.requireOptionalNativeModule?.<ExpoNumeratorNativeModule>(
        "ExpoNumeratorModule",
      ) ?? null
    );
  } catch {
    return null;
  }
}

export default loadExpoNumeratorModule();
