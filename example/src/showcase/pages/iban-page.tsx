import {
  IbanInput,
  formatIbanAccessibilityLabel,
  getIbanRegistryInfo,
  maskIban,
  type IbanInputState,
} from "expo-numerator/iban";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import {
  DataLine,
  DataTable,
  PageScaffold,
  Section,
  showcaseStyles,
} from "../components";

const EXAMPLE_IBAN = "TR330006100519786457841326";

export function IbanPage() {
  const registry = getIbanRegistryInfo();
  const [state, setState] = useState<IbanInputState | null>(null);

  return (
    <PageScaffold
      pageId="iban"
      title="IBAN"
      caption="Registry-backed structure and checksum validation with native, caret-safe entry."
    >
      <Section title="Native input">
        <IbanInput
          defaultValue={EXAMPLE_IBAN}
          maskOnBlur
          onInputStateChange={setState}
          placeholder="TR00 0000 0000 0000 0000 0000 00"
          style={showcaseStyles.input}
          testID="expo-numerator-iban-input"
        />
        <DataLine testID="expo-numerator-iban-state">
          {describeState(state)}
        </DataLine>
      </Section>

      <Section title="Safe display">
        <Text style={styles.masked} testID="expo-numerator-iban-masked">
          {maskIban(EXAMPLE_IBAN)}
        </Text>
        <DataTable
          rows={[
            ["canonical", EXAMPLE_IBAN],
            ["accessible", formatIbanAccessibilityLabel(EXAMPLE_IBAN)],
            ["validation", "format + country structure + MOD 97-10"],
            ["account verification", "not performed"],
          ]}
        />
      </Section>

      <Section title="Registry snapshot">
        <DataTable
          rows={[
            ["source", registry.source],
            ["release", String(registry.release)],
            ["published", registry.published],
            ["countries", String(registry.countryCount)],
          ]}
        />
      </Section>
    </PageScaffold>
  );
}

function describeState(state: IbanInputState | null): string {
  if (state === null) {
    return "Waiting for input state";
  }

  return [
    `status=${state.status}`,
    `country=${state.countryCode ?? "—"}`,
    `length=${state.normalized.length}/${state.expectedLength ?? "—"}`,
    `checksum=${state.passesChecksum ?? "—"}`,
  ].join(" · ");
}

const styles = StyleSheet.create({
  masked: {
    color: "#102A43",
    fontSize: 17,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
