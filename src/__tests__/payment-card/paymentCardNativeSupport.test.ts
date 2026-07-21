import { supportsPaymentCardKeyboardShortcutControl } from "../../payment-card/paymentCardNativeSupport";

describe("payment-card React Native support", () => {
  it.each([
    [{ major: 0, minor: 72 }, false],
    [{ major: 0, minor: 77 }, false],
    [{ major: 0, minor: 78 }, true],
    [{ major: 0, minor: 86 }, true],
    [{ major: 1, minor: 0 }, true],
    [undefined, false],
    [{ major: "0", minor: 86 }, false],
  ] as const)("guards disableKeyboardShortcuts for %j", (version, expected) => {
    expect(supportsPaymentCardKeyboardShortcutControl(version)).toBe(expected);
  });
});
