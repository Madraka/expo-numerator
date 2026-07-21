import {
  applyIbanInputNativeTextChange,
  applyIbanInputText,
  blurIbanInputState,
  commitIbanInputState,
  createIbanInputState,
  focusIbanInputState,
  resetIbanInputState,
  setIbanInputSelection,
} from "../../iban/ibanInputState";

const TURKISH_IBAN = "TR330006100519786457841326";

describe("IBAN input state", () => {
  it("formats pasted Unicode digits and preserves the logical caret", () => {
    const state = applyIbanInputText(createIbanInputState(), "tr٣٣-٠٠٠٦ ١٠٠٥", {
      start: 9,
      end: 9,
    });

    expect(state.normalized).toBe("TR3300061005");
    expect(state.text).toBe("TR33 0006 1005");
    expect(state.selection).toEqual({ start: 9, end: 9 });
    expect(state.status).toBe("incomplete");
    expect(state.isPotentiallyValid).toBe(true);
  });

  it("preserves caret intent for native append, insert, and deletion", () => {
    const initial = applyIbanInputText(createIbanInputState(), "TR330006");
    const appended = applyIbanInputNativeTextChange(initial, "TR33 00069");
    const inserted = applyIbanInputNativeTextChange(initial, "TR33X 0006");
    const deleted = applyIbanInputNativeTextChange(initial, "TR33 006");

    expect(appended.text).toBe("TR33 0006 9");
    expect(appended.selection).toEqual({ start: 11, end: 11 });
    expect(inserted.text).toBe("TR33 X000 6");
    expect(inserted.selection).toEqual({ start: 6, end: 6 });
    expect(deleted.selection).toEqual({ start: 7, end: 7 });
  });

  it("controls selection only until a formatter separator is acknowledged", () => {
    const formatted = applyIbanInputNativeTextChange(
      createIbanInputState(),
      "TR330",
    );
    const stale = setIbanInputSelection(formatted, { start: 5, end: 5 });
    const acknowledged = setIbanInputSelection(formatted, formatted.selection);

    expect(formatted.text).toBe("TR33 0");
    expect(formatted.selection).toEqual({ start: 6, end: 6 });
    expect(formatted.selectionSync).toBe(true);
    expect(stale).toBe(formatted);
    expect(acknowledged.selectionSync).toBe(false);
  });

  it("keeps complete canonical value available and masks only by opt-in", () => {
    let state = applyIbanInputText(createIbanInputState(), TURKISH_IBAN);
    const defaultBlur = blurIbanInputState(state);
    const maskedBlur = blurIbanInputState(state, { maskOnBlur: true });
    state = focusIbanInputState(maskedBlur, { maskOnBlur: true });

    expect(defaultBlur.text).toBe("TR33 0006 1005 1978 6457 8413 26");
    expect(maskedBlur.text).toBe("TR33 •••• •••• •••• •••• ••13 26");
    expect(maskedBlur.value?.iban).toBe(TURKISH_IBAN);
    expect(state.text).toBe("TR33 0006 1005 1978 6457 8413 26");
  });

  it("keeps partial editing tolerant and reports terminal blur failure", () => {
    const partial = applyIbanInputText(createIbanInputState(), "TR330006");
    const blurred = blurIbanInputState(partial);

    expect(partial.status).toBe("incomplete");
    expect(partial.error).toBeNull();
    expect(blurred.status).toBe("invalid-length");
    expect(blurred.error?.code).toBe("INVALID_IBAN");
  });

  it("commits and resets a valid string value", () => {
    const entered = applyIbanInputText(createIbanInputState(), TURKISH_IBAN);
    const committed = commitIbanInputState(entered);
    const changed = applyIbanInputText(committed, "TR33");
    const reset = resetIbanInputState(changed);

    expect(committed.committedValue?.iban).toBe(TURKISH_IBAN);
    expect(committed.isDirty).toBe(false);
    expect(changed.isDirty).toBe(true);
    expect(reset.value?.iban).toBe(TURKISH_IBAN);
    expect(reset.isDirty).toBe(false);
  });
});
