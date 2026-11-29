import React from "react";

import {
  getTextInput,
  interact,
  render,
  resetTextInputs,
} from "./nativeComponentHarness";
import {
  PaymentCardInput,
  type PaymentCardInputHandle,
  type PaymentCardInputPublicState,
} from "../../payment-card";

jest.mock(
  "react-native",
  () => require("./nativeComponentHarness").fakeReactNative,
);

const TEST_PAN = "4242 4242 4242 4242";

describe("PaymentCardInput native boundary", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("strips raw text callbacks passed through field props at runtime", () => {
    const leaked: string[] = [];
    const rawCallbacks = {
      onChange: () => leaked.push("onChange"),
      onEndEditing: () => leaked.push("onEndEditing"),
      onKeyPress: () => leaked.push("onKeyPress"),
      onSubmitEditing: () => leaked.push("onSubmitEditing"),
      value: "attacker-controlled",
      secureTextEntry: false,
      testID: "allowed-prop",
    };

    render(
      React.createElement(PaymentCardInput, {
        // Simulate JavaScript callers or `as any` spreads of form props.
        numberInputProps: rawCallbacks as never,
        expiryInputProps: rawCallbacks as never,
        securityCodeInputProps: rawCallbacks as never,
      }),
    );

    for (const label of ["Card number", "Expiration date", "Security code"]) {
      const input = getTextInput(label);

      expect(input.props.onChange).toBeUndefined();
      expect(input.props.onEndEditing).toBeUndefined();
      expect(input.props.onKeyPress).toBeUndefined();
      expect(input.props.onSubmitEditing).toBeUndefined();
      expect(input.props.value).not.toBe("attacker-controlled");
      expect(input.props.testID).toBe("allowed-prop");
    }

    expect(getTextInput("Security code").props.secureTextEntry).toBe(true);
    expect(leaked).toEqual([]);
  });

  it("blurs native fields before validate() masks a focused number field", () => {
    const ref = React.createRef<PaymentCardInputHandle>();
    const states: PaymentCardInputPublicState[] = [];

    render(
      React.createElement(PaymentCardInput, {
        ref,
        onInputStateChange: (state) => states.push(state),
      }),
    );

    const number = getTextInput("Card number");

    interact(() => {
      (number.props.onFocus as () => void)();
    });
    interact(() => {
      (number.props.onChangeText as (text: string) => void)(TEST_PAN);
    });

    expect(number.blurCount).toBe(0);

    interact(() => {
      ref.current!.validate();
    });

    expect(getTextInput("Card number").blurCount).toBe(1);
    expect(getTextInput("Expiration date").blurCount).toBe(1);
    expect(getTextInput("Security code").blurCount).toBe(1);
    expect(JSON.stringify(states)).not.toContain("4242424242424242");
  });
});
