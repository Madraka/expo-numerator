/* eslint-disable react-hooks/refs -- test fake records the latest native props during render */
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

type TextInputProps = Record<string, unknown> & {
  readonly accessibilityLabel?: string;
  readonly testID?: string;
};

export type RenderedTextInput = {
  readonly props: TextInputProps;
  readonly blurCount: number;
  readonly focusCount: number;
};

const textInputs: {
  props: TextInputProps;
  blurCount: number;
  focusCount: number;
}[] = [];

/**
 * Minimal React Native stand-in for Node tests. It records the props each
 * native `TextInput` receives and exposes `focus`/`blur` through refs.
 */
export const FakeTextInput = React.forwardRef<
  { focus(): void; blur(): void },
  TextInputProps
>(function FakeTextInput(props, ref) {
  const slot = React.useRef<(typeof textInputs)[number] | null>(null);

  if (slot.current === null) {
    slot.current = { props, blurCount: 0, focusCount: 0 };
    textInputs.push(slot.current);
  }

  slot.current.props = props;

  React.useImperativeHandle(ref, () => ({
    blur() {
      slot.current!.blurCount += 1;
    },
    focus() {
      slot.current!.focusCount += 1;
    },
  }));

  return null;
});

export function FakeView(props: { readonly children?: React.ReactNode }) {
  return React.createElement(React.Fragment, null, props.children);
}

export const fakeReactNative = {
  Platform: {
    OS: "ios",
    constants: { reactNativeVersion: { major: 0, minor: 88 } },
  },
  TextInput: FakeTextInput,
  View: FakeView,
};

export function resetTextInputs(): void {
  textInputs.length = 0;
}

export function getTextInputs(): readonly RenderedTextInput[] {
  return textInputs;
}

export function getTextInput(label: string): RenderedTextInput {
  const match = textInputs.find(
    (input) =>
      input.props.accessibilityLabel === label || input.props.testID === label,
  );

  if (!match) {
    throw new Error(`No TextInput rendered with label or testID "${label}".`);
  }

  return match;
}

export function render(
  element: React.ReactElement,
): TestRenderer.ReactTestRenderer {
  let renderer: TestRenderer.ReactTestRenderer | undefined;

  act(() => {
    renderer = TestRenderer.create(element);
  });

  return renderer!;
}

export function interact(callback: () => void): void {
  act(callback);
}

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
