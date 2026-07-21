import type { NumeratorError } from "../core/errors/NumeratorError";

export type PaymentCardFunding = "credit" | "debit" | "prepaid" | "unknown";

export type PaymentCardWallet = "apple-pay" | "google-pay" | "other";

export type PaymentCardSummaryInput = {
  readonly brand?: string;
  readonly last4: string;
  readonly expiryMonth?: number;
  readonly expiryYear?: number;
  readonly funding?: PaymentCardFunding;
  readonly wallet?: PaymentCardWallet;
};

export type PaymentCardSummary = Readonly<
  PaymentCardSummaryInput & {
    readonly kind: "payment-card-summary";
  }
>;

export type PaymentCardMaskStyle = "compact" | "grouped";

export type PaymentCardMaskOptions = {
  readonly grouping?: readonly number[];
  readonly maskCharacter?: string;
  readonly style?: PaymentCardMaskStyle;
  readonly visibleEnd?: number;
};

export type PaymentCardNumberFormatOptions = {
  readonly grouping?: readonly number[];
};

export type PaymentCardSummaryFormatOptions = {
  readonly bidiIsolation?: boolean;
  readonly fallbackBrand?: string;
  readonly maskCharacter?: string;
};

export type PaymentCardAccessibilityLabelOptions = {
  readonly endingInLabel?: string;
  readonly fallbackBrand?: string;
  readonly separateDigits?: boolean;
};

export type PaymentCardExpiry = {
  readonly expiryMonth: number;
  readonly expiryYear: number;
};

export type PaymentCardExpiryFormatOptions = {
  readonly yearFormat?: "2-digit" | "4-digit";
};

export type PaymentCardExpiryCheckOptions = {
  readonly asOf: Date;
};

export type PaymentCardFieldStatus =
  "empty" | "incomplete" | "potentiallyValid" | "complete" | "invalid";

export type PaymentCardInputField = "number" | "expiry" | "securityCode";

export type PaymentCardBrandMatch = {
  readonly brand: string;
  readonly numberLengths?: readonly number[];
  readonly grouping?: readonly number[];
  readonly securityCodeLengths?: readonly number[];
};

export type PaymentCardBrandResolver = (
  prefixDigits: string,
) => PaymentCardBrandMatch | null;

export type PaymentCardInputOptions = {
  readonly acceptedNumberLengths?: readonly number[];
  readonly acceptedSecurityCodeLengths?: readonly number[];
  readonly brandResolver?: PaymentCardBrandResolver;
  readonly maskCharacter?: string;
  readonly maskOnBlur?: boolean;
  readonly now?: Date;
};

export type PaymentCardInputPublicState = {
  readonly number: {
    readonly status: PaymentCardFieldStatus;
    readonly digitCount: number;
    readonly last4: string | null;
    readonly passesChecksum: boolean | null;
    readonly brand?: string;
  };
  readonly expiry: {
    readonly status: PaymentCardFieldStatus;
    readonly month: number | null;
    readonly year: number | null;
    readonly expired: boolean | null;
  };
  readonly securityCode: {
    readonly status: PaymentCardFieldStatus;
    readonly digitCount: number;
  };
  readonly isComplete: boolean;
  readonly isStructurallyValid: boolean;
  readonly focusedField: PaymentCardInputField | null;
  readonly error: NumeratorError | null;
};

export type PaymentCardSensitiveDetails = {
  readonly number: string;
  readonly expiryMonth: number;
  readonly expiryYear: number;
  readonly securityCode: string;
};

export type PaymentCardTextSelection = {
  readonly start: number;
  readonly end: number;
};

export type PaymentCardInputFieldState = {
  readonly numberDigits: string;
  readonly expiryDigits: string;
  readonly securityCodeDigits: string;
  readonly numberText: string;
  readonly expiryText: string;
  readonly numberSelection: PaymentCardTextSelection;
  readonly expirySelection: PaymentCardTextSelection;
  readonly securityCodeSelection: PaymentCardTextSelection;
  readonly selectionSyncField: PaymentCardInputField | null;
  readonly focusedField: PaymentCardInputField | null;
  readonly touchedFields: Readonly<Record<PaymentCardInputField, boolean>>;
};
