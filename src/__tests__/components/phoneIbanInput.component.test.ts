import React, { useState } from "react";

import {
  FakeTextInput,
  getTextInputs,
  interact,
  render,
  resetTextInputs,
} from "./nativeComponentHarness";
import { IbanInput, type IbanValue } from "../../iban";
import {
  PhoneInput,
  PhoneOtpInput,
  createPhoneVerificationState,
  type PhoneValue,
} from "../../phone";

jest.mock(
  "react-native",
  () => require("./nativeComponentHarness").fakeReactNative,
);

function latestInput() {
  const inputs = getTextInputs();
  return inputs[inputs.length - 1]!;
}

function typeNative(text: string) {
  interact(() => {
    (latestInput().props.onChangeText as (value: string) => void)(text);
  });
}

describe("PhoneInput and IbanInput components", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("renders PhoneInput defaultValue when uncontrolled", () => {
    render(
      React.createElement(PhoneInput, {
        defaultRegion: "TR",
        defaultValue: "+905012345678",
        textInputComponent: FakeTextInput,
      }),
    );

    expect(latestInput().props.value).toBe("0501 234 56 78");
  });

  it("re-parses the current text when the controlled country prop changes", () => {
    const values: (PhoneValue | null)[] = [];

    function Host(props: { readonly country: "TR" | "GB" }) {
      return React.createElement(PhoneInput, {
        country: props.country,
        onValueChange: (value) => values.push(value),
        textInputComponent: FakeTextInput,
      });
    }

    const renderer = render(React.createElement(Host, { country: "TR" }));
    interact(() => {
      renderer.update(React.createElement(Host, { country: "GB" }));
    });
    typeNative("2079460018");

    expect(values[values.length - 1]?.e164).toBe("+442079460018");
  });

  it("keeps a controlled PhoneInput stable when the parent echoes the value", () => {
    let changes = 0;

    function Host() {
      const [value, setValue] = useState<PhoneValue | null>(null);

      return React.createElement(PhoneInput, {
        defaultRegion: "TR",
        value,
        onValueChange: (next) => {
          changes += 1;
          setValue(next);
        },
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(Host));
    typeNative("05012345678");

    expect(latestInput().props.value).toBe("0501 234 56 78");
    expect(changes).toBeLessThan(10);
  });

  it("does not loop when a controlled IbanInput stores the emitted value", () => {
    let changes = 0;

    function Host() {
      const [value, setValue] = useState<IbanValue | null>(null);

      return React.createElement(IbanInput, {
        value,
        onValueChange: (next) => {
          changes += 1;
          setValue(next);
        },
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(Host));
    typeNative("GB82 WEST 1234 5698 7654 32");

    expect(latestInput().props.value).toBe("GB82 WEST 1234 5698 7654 32");
    expect(changes).toBeLessThan(10);
  });

  it("keeps focus and touched state for a string-controlled IbanInput", () => {
    const states: { isFocused: boolean; status: string }[] = [];

    function Host() {
      const [text, setText] = useState("");

      return React.createElement(IbanInput, {
        value: text,
        onChangeText: setText,
        onInputStateChange: (state) =>
          states.push({ isFocused: state.isFocused, status: state.status }),
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(Host));
    interact(() => {
      (latestInput().props.onFocus as (event: unknown) => void)({});
    });
    typeNative("GB82 W");

    expect(states[states.length - 1]?.isFocused).toBe(true);
  });
});

describe("PhoneOtpInput", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("keeps only digits and allows pasted separators past codeLength", () => {
    const codes: string[] = [];

    render(
      React.createElement(PhoneOtpInput, {
        onCodeChange: (code: string) => codes.push(code),
        textInputComponent: FakeTextInput,
      }),
    );

    expect(latestInput().props.maxLength as number).toBeGreaterThan(6);
    typeNative("+123456");
    expect(latestInput().props.value).toBe("123456");

    typeNative("123 456");
    expect(latestInput().props.value).toBe("123456");
  });

  it("fires onVerificationStateChange once per keystroke when controlled", () => {
    let calls = 0;

    function Host() {
      const [state, setState] = useState(() =>
        createPhoneVerificationState({ phone: "+905012345678" }),
      );

      return React.createElement(PhoneOtpInput, {
        verificationState: state,
        onVerificationStateChange: (next: typeof state) => {
          calls += 1;
          setState(next);
        },
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(Host));
    const before = calls;
    typeNative("1");

    expect(calls - before).toBe(1);
  });
});
