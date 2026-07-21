type ReactNativeVersion = {
  readonly major?: unknown;
  readonly minor?: unknown;
};

export function supportsPaymentCardKeyboardShortcutControl(
  version: ReactNativeVersion | null | undefined,
): boolean {
  if (
    version === null ||
    version === undefined ||
    !Number.isInteger(version.major) ||
    !Number.isInteger(version.minor)
  ) {
    return false;
  }

  const major = version.major as number;
  const minor = version.minor as number;

  return major > 0 || minor >= 78;
}
