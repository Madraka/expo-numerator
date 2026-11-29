import React, { StrictMode, useState } from "react";

import {
  FakeTextInput,
  getTextInputs,
  interact,
  render,
  resetTextInputs,
} from "./nativeComponentHarness";
import type { NumericValue } from "../../core/value/types";
import { NumeratorProvider, useNumerator } from "../../expo";
import { MoneyInput, NumberInput } from "../../input";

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

function fire(name: "onFocus" | "onBlur") {
  interact(() => {
    (latestInput().props[name] as (event?: unknown) => void)({});
  });
}

describe("NumberInput components", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("renders defaultValue and initialValue for uncontrolled inputs", () => {
    render(
      React.createElement(NumberInput, {
        defaultValue: "12.5",
        textInputComponent: FakeTextInput,
      }),
    );
    expect(latestInput().props.value).toBe("12.5");

    render(
      React.createElement(NumberInput, {
        initialValue: "7",
        textInputComponent: FakeTextInput,
      }),
    );
    expect(latestInput().props.value).toBe("7");

    render(
      React.createElement(MoneyInput, {
        currency: "USD",
        defaultValue: "12.5",
        textInputComponent: FakeTextInput,
      }),
    );
    expect(latestInput().props.value).toBe("12.50");
  });

  it("keeps uncontrolled text when unrelated props change", () => {
    function Host(props: { readonly locale: string }) {
      return React.createElement(NumberInput, {
        locale: props.locale,
        textInputComponent: FakeTextInput,
      });
    }

    const renderer = render(React.createElement(Host, { locale: "en-US" }));
    typeNative("42");
    interact(() => {
      renderer.update(React.createElement(Host, { locale: "tr-TR" }));
    });

    expect(latestInput().props.value).toBe("42");
  });

  it("does not loop when a controlled parent stores the emitted value object", () => {
    let valueChanges = 0;

    function Host() {
      const [value, setValue] = useState<NumericValue | null>(null);

      return React.createElement(NumberInput, {
        value,
        onValueChange: (next) => {
          valueChanges += 1;
          setValue(next);
        },
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(StrictMode, null, React.createElement(Host)));
    typeNative("1");
    typeNative("1.");
    typeNative("1.0");

    expect(latestInput().props.value).toBe("1.0");
    expect(valueChanges).toBeLessThan(20);
  });

  it("lets a controlled MoneyInput delete cents and type a lone minus", () => {
    function MoneyHost() {
      const [amount, setAmount] = useState<string | null>("10");

      return React.createElement(MoneyInput, {
        currency: "USD",
        value: amount,
        onValueChange: (next) =>
          setAmount(next?.kind === "money" ? next.amount : null),
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(MoneyHost));
    expect(latestInput().props.value).toBe("10.00");

    typeNative("10.0");
    expect(latestInput().props.value).toBe("10.0");
    typeNative("10.");
    expect(latestInput().props.value).toBe("10.");

    resetTextInputs();

    function StringHost() {
      const [text, setText] = useState("");

      return React.createElement(NumberInput, {
        value: text,
        onChangeText: setText,
        textInputComponent: FakeTextInput,
      });
    }

    render(React.createElement(StringHost));
    typeNative("-");
    expect(latestInput().props.value).toBe("-");
  });

  it("does not reinterpret blur grouping as a decimal after editing resumes", () => {
    const values: (NumericValue | null)[] = [];

    render(
      React.createElement(MoneyInput, {
        currency: "USD",
        locale: "en-US",
        onValueChange: (value) => values.push(value),
        textInputComponent: FakeTextInput,
      }),
    );

    fire("onFocus");
    typeNative("1234");
    fire("onBlur");
    expect(latestInput().props.value).toBe("1,234.00");

    fire("onFocus");
    expect(latestInput().props.value).toBe("1234.00");
    typeNative("1234.0");
    typeNative("1234.");
    typeNative("1234");

    const last = values[values.length - 1];
    expect(last?.kind === "money" ? last.amount : null).toMatch(
      /^1234(\.0*)?$/,
    );
  });
});

describe("NumeratorProvider with input components", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("keeps one numerator across re-renders with inline options", () => {
    const seen = new Set<unknown>();

    function Probe() {
      seen.add(useNumerator());
      return null;
    }

    function Host(props: { readonly tick: number }) {
      return React.createElement(
        NumeratorProvider,
        { options: { locale: "tr-TR" }, key: "provider" },
        React.createElement(Probe, { key: props.tick }),
      );
    }

    const renderer = render(React.createElement(Host, { tick: 0 }));

    for (let tick = 1; tick <= 5; tick += 1) {
      interact(() => {
        renderer.update(React.createElement(Host, { tick }));
      });
    }

    expect(seen.size).toBe(1);
  });

  it("formats inputs with the provider locale when no locale prop is set", () => {
    render(
      React.createElement(
        NumeratorProvider,
        { options: { locale: "tr-TR" } },
        React.createElement(MoneyInput, {
          currency: "TRY",
          textInputComponent: FakeTextInput,
        }),
      ),
    );

    fire("onFocus");
    typeNative("1234,5");
    fire("onBlur");

    expect(latestInput().props.value).toBe("1.234,50");
  });
});

describe("NumberInput callbacks and edge input", () => {
  beforeEach(() => {
    resetTextInputs();
  });

  it("fires onValueChange only when the value changes", () => {
    const values: (NumericValue | null)[] = [];

    render(
      React.createElement(
        StrictMode,
        null,
        React.createElement(NumberInput, {
          onValueChange: (value) => values.push(value),
          textInputComponent: FakeTextInput,
        }),
      ),
    );

    expect(values).toEqual([]);

    fire("onFocus");
    typeNative("12");
    interact(() => {
      (latestInput().props.onSelectionChange as (event: unknown) => void)({
        nativeEvent: { selection: { end: 0, start: 0 } },
      });
    });

    expect(values).toHaveLength(1);
  });

  it("keeps the previous text when an edit would exceed maxInputLength", () => {
    render(
      React.createElement(NumberInput, {
        defaultValue: "12345",
        maxInputLength: 5,
        textInputComponent: FakeTextInput,
      }),
    );

    typeNative("912345");

    expect(latestInput().props.value).toBe("12345");
  });

  it("accepts Arabic and full-width decimal separators", () => {
    render(
      React.createElement(NumberInput, { textInputComponent: FakeTextInput }),
    );
    typeNative("12٫5");
    expect(latestInput().props.value).toBe("12.5");

    resetTextInputs();
    render(
      React.createElement(NumberInput, { textInputComponent: FakeTextInput }),
    );
    typeNative("１２３．４５");
    expect(latestInput().props.value).toBe("123.45");
  });
});
