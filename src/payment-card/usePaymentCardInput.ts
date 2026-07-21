import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  applyPaymentCardExpiryText,
  applyPaymentCardExpiryNativeTextChange,
  applyPaymentCardNumberNativeTextChange,
  applyPaymentCardNumberText,
  applyPaymentCardSecurityCodeNativeTextChange,
  applyPaymentCardSecurityCodeText,
  blurPaymentCardInputField,
  clearPaymentCardInputState,
  commitPaymentCardInputState,
  createPaymentCardInputState,
  focusPaymentCardInputField,
  getPaymentCardInputPublicState,
  readPaymentCardSensitiveDetails,
  setPaymentCardInputSelection,
} from "./paymentCardInputState";
import type {
  PaymentCardInputField,
  PaymentCardInputFieldState,
  PaymentCardInputOptions,
  PaymentCardInputPublicState,
  PaymentCardSensitiveDetails,
  PaymentCardTextSelection,
} from "./paymentCardTypes";

type SelectionEvent = {
  readonly nativeEvent: {
    readonly selection: PaymentCardTextSelection;
  };
};

export type UsePaymentCardInputResult = {
  readonly state: PaymentCardInputFieldState;
  readonly publicState: PaymentCardInputPublicState;
  readonly setText: (
    field: PaymentCardInputField,
    text: string,
    selection?: PaymentCardTextSelection,
  ) => void;
  readonly setSelection: (
    field: PaymentCardInputField,
    selection: PaymentCardTextSelection,
  ) => void;
  readonly onSelectionChange: (
    field: PaymentCardInputField,
    event: SelectionEvent,
  ) => void;
  readonly focus: (field: PaymentCardInputField) => void;
  readonly blur: (field: PaymentCardInputField) => void;
  readonly clear: () => void;
  readonly validate: () => PaymentCardInputPublicState;
  readonly readSensitiveDetails: () => PaymentCardSensitiveDetails | null;
};

export function usePaymentCardInput(
  options: PaymentCardInputOptions,
): UsePaymentCardInputResult {
  const [state, setState] = useState(createPaymentCardInputState);
  const stateRef = useRef(state);
  const updateState = useCallback(
    (
      update: (
        current: PaymentCardInputFieldState,
      ) => PaymentCardInputFieldState,
    ) => {
      const next = update(stateRef.current);
      stateRef.current = next;
      setState(next);
    },
    [],
  );

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(
    () => () => {
      stateRef.current = clearPaymentCardInputState();
    },
    [],
  );

  const setText = useCallback(
    (
      field: PaymentCardInputField,
      text: string,
      selection?: PaymentCardTextSelection,
    ) => {
      updateState((current) => {
        let next: PaymentCardInputFieldState;

        if (field === "number") {
          next = selection
            ? applyPaymentCardNumberText(current, text, selection, options)
            : applyPaymentCardNumberNativeTextChange(current, text, options);
        } else if (field === "expiry") {
          next = selection
            ? applyPaymentCardExpiryText(current, text, selection)
            : applyPaymentCardExpiryNativeTextChange(current, text);
        } else {
          next = selection
            ? applyPaymentCardSecurityCodeText(
                current,
                text,
                selection,
                options,
              )
            : applyPaymentCardSecurityCodeNativeTextChange(
                current,
                text,
                options,
              );
        }

        return next;
      });
    },
    [options, updateState],
  );

  const setSelection = useCallback(
    (field: PaymentCardInputField, selection: PaymentCardTextSelection) => {
      updateState((current) =>
        setPaymentCardInputSelection(current, field, selection),
      );
    },
    [updateState],
  );

  const onSelectionChange = useCallback(
    (field: PaymentCardInputField, event: SelectionEvent) => {
      setSelection(field, event.nativeEvent.selection);
    },
    [setSelection],
  );

  const focus = useCallback(
    (field: PaymentCardInputField) => {
      updateState((current) =>
        focusPaymentCardInputField(current, field, options),
      );
    },
    [options, updateState],
  );

  const blur = useCallback(
    (field: PaymentCardInputField) => {
      updateState((current) =>
        blurPaymentCardInputField(current, field, options),
      );
    },
    [options, updateState],
  );

  const clear = useCallback(() => {
    const next = clearPaymentCardInputState();
    stateRef.current = next;
    setState(next);
  }, []);

  const validate = useCallback(() => {
    const next = commitPaymentCardInputState(stateRef.current, options);
    stateRef.current = next;
    setState(next);
    return getPaymentCardInputPublicState(next, options);
  }, [options]);

  const readSensitiveDetails = useCallback(
    () => readPaymentCardSensitiveDetails(stateRef.current, options),
    [options],
  );

  const publicState = useMemo(
    () => getPaymentCardInputPublicState(state, options),
    [options, state],
  );

  return {
    state,
    publicState,
    setText,
    setSelection,
    onSelectionChange,
    focus,
    blur,
    clear,
    validate,
    readSensitiveDetails,
  };
}
