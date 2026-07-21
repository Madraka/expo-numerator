import {
  PaymentCardInput,
  type PaymentCardBrandResolver,
  type PaymentCardInputHandle,
  type PaymentCardInputPublicState,
  formatPaymentCardAccessibilityLabel,
  formatPaymentCardSummary,
  maskPaymentCardNumber,
  paymentCardSummary,
} from "expo-numerator/payment-card";
import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  isAvailableAsync,
  preventScreenCaptureAsync,
} from "expo-screen-capture";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import {
  DataLine,
  DataTable,
  InlineActions,
  PageScaffold,
  Section,
  showcaseStyles,
} from "../components";

const SCREEN_CAPTURE_KEY = "expo-numerator-payment-card";
const VISA_TEST_NUMBER = "4242424242424242";

const resolveTestCardBrand: PaymentCardBrandResolver = (digits) => {
  if (digits.startsWith("37")) {
    return {
      brand: "American Express",
      grouping: [4, 6, 5],
      numberLengths: [15],
      securityCodeLengths: [4],
    };
  }

  if (digits.startsWith("4")) {
    return {
      brand: "Visa",
      grouping: [4, 4, 4, 4],
      numberLengths: [16],
      securityCodeLengths: [3],
    };
  }

  return null;
};

const exampleSummary = paymentCardSummary({
  brand: "Visa",
  last4: "4242",
  expiryMonth: 12,
  expiryYear: 2030,
});

export function PaymentCardPage() {
  const inputRef = useRef<PaymentCardInputHandle>(null);
  const protectionQueueRef = useRef(Promise.resolve());
  const protectionAvailableRef = useRef(false);
  const [inputState, setInputState] =
    useState<PaymentCardInputPublicState | null>(null);
  const [screenProtectionEnabled, setScreenProtectionEnabled] = useState(true);
  const [screenProtectionStatus, setScreenProtectionStatus] = useState(
    "Checking device support"
  );
  const [submissionStatus, setSubmissionStatus] = useState(
    "Enter a published PSP test card to exercise the explicit handoff."
  );

  const applyScreenProtection = useCallback((enabled: boolean) => {
    const task = protectionQueueRef.current.then(async () => {
      const available = await isAvailableAsync();
      protectionAvailableRef.current = available;

      if (!available) {
        return "Unavailable on this platform";
      }

      if (enabled) {
        await preventScreenCaptureAsync(SCREEN_CAPTURE_KEY);

        if (Platform.OS === "ios") {
          await enableAppSwitcherProtectionAsync(0.75);
        }

        return "Enabled for this route";
      }

      await allowScreenCaptureAsync(SCREEN_CAPTURE_KEY);

      if (Platform.OS === "ios") {
        await disableAppSwitcherProtectionAsync();
      }

      return "Disabled for manual comparison";
    });

    protectionQueueRef.current = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }, []);

  useEffect(() => {
    let active = true;

    applyScreenProtection(screenProtectionEnabled).then(
      (status) => {
        if (active) {
          setScreenProtectionStatus(status);
        }
      },
      () => {
        if (active) {
          setScreenProtectionStatus("Native protection request failed");
        }
      }
    );

    return () => {
      active = false;
    };
  }, [applyScreenProtection, screenProtectionEnabled]);

  useEffect(
    () => () => {
      const cleanup = protectionQueueRef.current.then(async () => {
        if (!protectionAvailableRef.current) {
          return;
        }

        await allowScreenCaptureAsync(SCREEN_CAPTURE_KEY);

        if (Platform.OS === "ios") {
          await disableAppSwitcherProtectionAsync();
        }
      });
      protectionQueueRef.current = cleanup.then(
        () => undefined,
        () => undefined
      );
    },
    []
  );

  const handleProviderHandoff = useCallback(() => {
    const validation = inputRef.current?.validate();

    if (validation === undefined || !validation.isStructurallyValid) {
      setSubmissionStatus("Complete all fields before provider handoff.");
      return;
    }

    const details = inputRef.current?.readSensitiveDetails();

    if (details === undefined || details === null) {
      setSubmissionStatus("Complete all fields before provider handoff.");
      return;
    }

    setSubmissionStatus(
      `Provider handoff simulated for ${details.number.length}-digit PAN; sensitive values were not rendered or logged and are now cleared.`
    );
    inputRef.current?.clear();
  }, []);

  return (
    <PageScaffold
      pageId="payment-card"
      title="Payment Card Lab"
      caption="Native card entry, last-four display, redacted state, and app-owned screen protection."
    >
      <Section title="Production boundary">
        <Text style={styles.warning}>
          Prefer your payment provider&apos;s native field or Drop-in component
          in production. This custom field does not tokenize, charge, store, or
          make an application PCI compliant.
        </Text>
        <DataTable
          rows={[
            ["package role", "native entry and redacted display"],
            ["provider role", "tokenization, 3DS, authorization, vaulting"],
            ["storage", "never persist PAN or CVC"],
            ["normal callbacks", "last4, lengths, status, checksum only"],
          ]}
        />
      </Section>

      <Section title="Native input">
        <PaymentCardInput
          ref={inputRef}
          brandResolver={resolveTestCardBrand}
          containerStyle={styles.inputGroup}
          expiryInputProps={{
            placeholder: "MM/YY",
            style: [showcaseStyles.input, styles.splitInput],
            testID: "expo-numerator-card-expiry-input",
          }}
          numberInputProps={{
            placeholder: "4242 4242 4242 4242",
            style: [showcaseStyles.input, styles.numberInput],
            testID: "expo-numerator-card-number-input",
          }}
          onInputStateChange={setInputState}
          securityCodeInputProps={{
            placeholder: "CVC",
            style: [showcaseStyles.input, styles.splitInput],
            testID: "expo-numerator-card-cvc-input",
          }}
          testID="expo-numerator-card-input"
        />
        <InlineActions>
          <LabButton
            label="Simulate provider handoff"
            onPress={handleProviderHandoff}
            testID="expo-numerator-card-handoff"
          />
          <LabButton
            label="Clear"
            onPress={() => {
              inputRef.current?.clear();
              setSubmissionStatus("Sensitive input cleared.");
            }}
            testID="expo-numerator-card-clear"
          />
        </InlineActions>
        <DataLine>{submissionStatus}</DataLine>
        <DataLine testID="expo-numerator-card-redacted-state">
          {describeRedactedState(inputState)}
        </DataLine>
      </Section>

      <Section title="Safe card-on-file display">
        <DataTable
          rows={[
            ["compact", formatPaymentCardSummary(exampleSummary)],
            [
              "grouped",
              maskPaymentCardNumber(VISA_TEST_NUMBER, { style: "grouped" }),
            ],
            [
              "accessibility",
              formatPaymentCardAccessibilityLabel(exampleSummary),
            ],
          ]}
        />
        <Text
          testID="expo-numerator-card-mask-compact"
          style={styles.safeValue}
        >
          {formatPaymentCardSummary(exampleSummary)}
        </Text>
        <Text
          testID="expo-numerator-card-mask-grouped"
          style={styles.safeValue}
        >
          {maskPaymentCardNumber(VISA_TEST_NUMBER, { style: "grouped" })}
        </Text>
      </Section>

      <Section title="Screen protection">
        <Text style={styles.note}>
          This route owns screenshot, recording, and iOS app-switcher defense in
          depth. The reusable package input intentionally does not change global
          screen policy.
        </Text>
        <LabButton
          label={
            screenProtectionEnabled
              ? "Disable protection for comparison"
              : "Enable screen protection"
          }
          onPress={() => setScreenProtectionEnabled((enabled) => !enabled)}
          testID="expo-numerator-card-screen-protection"
        />
        <DataLine>{screenProtectionStatus}</DataLine>
      </Section>
    </PageScaffold>
  );
}

function LabButton(props: {
  readonly label: string;
  readonly onPress: () => void;
  readonly testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={styles.button}
      testID={props.testID}
    >
      <Text style={styles.buttonText}>{props.label}</Text>
    </Pressable>
  );
}

function describeRedactedState(
  state: PaymentCardInputPublicState | null
): string {
  if (state === null) {
    return "number=empty expiry=empty cvc=empty complete=false";
  }

  return [
    `brand=${state.number.brand ?? "unknown"}`,
    `digits=${state.number.digitCount}`,
    `last4=${state.number.last4 ?? "none"}`,
    `checksum=${state.number.passesChecksum ?? "none"}`,
    `number=${state.number.status}`,
    `expiry=${state.expiry.status}`,
    `cvc=${state.securityCode.status}`,
    `complete=${state.isComplete}`,
    `error=${state.error?.code ?? "none"}`,
  ].join(" ");
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: "#102A43",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  inputGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  note: {
    color: "#435066",
    fontSize: 14,
    lineHeight: 21,
  },
  numberInput: {
    flexBasis: "100%",
    flexGrow: 0,
    flexShrink: 0,
    maxWidth: "100%",
    minWidth: "100%",
    width: "100%",
  },
  safeValue: {
    color: "#111827",
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  splitInput: {
    flexBasis: 130,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  warning: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FDBA74",
    borderRadius: 8,
    borderWidth: 1,
    color: "#7C2D12",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 21,
    padding: 14,
  },
});
