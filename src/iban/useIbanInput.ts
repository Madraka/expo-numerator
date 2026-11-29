import { useCallback, useEffect, useRef, useState } from "react";

import {
  applyIbanInputNativeTextChange,
  applyIbanInputText,
  blurIbanInputState,
  commitIbanInputState,
  createIbanInputState,
  focusIbanInputState,
  resetIbanInputState,
  setIbanInputSelection,
  syncControlledIbanInputState,
} from "./ibanInputState";
import type {
  IbanInputOptions,
  IbanInputSelectionEvent,
  IbanInputState,
  IbanTextSelection,
  IbanValue,
  UseIbanInputResult,
} from "./ibanTypes";

export function useIbanInput(
  options: IbanInputOptions = {},
): UseIbanInputResult {
  const [state, setState] = useState(() => createIbanInputState(options));
  const stateRef = useRef(state);
  const isControlled = options.value !== undefined;

  const updateState = useCallback(
    (update: (current: IbanInputState) => IbanInputState) => {
      const next = update(stateRef.current);
      stateRef.current = next;
      setState(next);
      return next;
    },
    [],
  );

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!isControlled) {
      return;
    }

    const next = syncControlledIbanInputState(stateRef.current, options);

    if (next === stateRef.current) {
      return;
    }

    stateRef.current = next;
    // Synchronize the explicitly controlled external value.

    setState(next);
  }, [isControlled, options.value]);

  const setText = useCallback(
    (text: string, selection?: IbanTextSelection) => {
      updateState((current) =>
        selection === undefined
          ? applyIbanInputNativeTextChange(current, text, options)
          : applyIbanInputText(current, text, selection, options),
      );
    },
    [options, updateState],
  );

  const setSelection = useCallback(
    (selection: IbanTextSelection) => {
      updateState((current) => setIbanInputSelection(current, selection));
    },
    [updateState],
  );

  const onSelectionChange = useCallback(
    (event: IbanInputSelectionEvent) => {
      setSelection(event.nativeEvent.selection);
    },
    [setSelection],
  );

  const focus = useCallback(() => {
    updateState((current) => focusIbanInputState(current, options));
  }, [options, updateState]);

  const blur = useCallback(() => {
    updateState((current) => blurIbanInputState(current, options));
  }, [options, updateState]);

  const commit = useCallback(
    () => updateState((current) => commitIbanInputState(current, options)),
    [options, updateState],
  );

  const reset = useCallback(
    (value?: string | IbanValue | null) => {
      updateState((current) =>
        value !== undefined
          ? resetIbanInputState(current, options, value)
          : resetIbanInputState(current, options),
      );
    },
    [options, updateState],
  );

  return {
    ...state,
    inputProps: {
      value: state.text,
      selection: state.selectionSync ? state.selection : undefined,
      onChangeText: setText,
      onSelectionChange,
      onFocus: focus,
      onBlur: blur,
    },
    setText,
    setSelection,
    focus,
    blur,
    commit,
    reset,
  };
}
