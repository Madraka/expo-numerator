import {
  IbanInput,
  IntegerInput,
  MoneyInput,
  PaymentCardInput,
  PercentInput,
  PhoneOtpInput,
  UnitInput,
} from "../../index";

describe("convenience input components", () => {
  it("exports ready-made input wrappers for common numeric domains", () => {
    expect(typeof IbanInput).toBe("object");
    expect(typeof MoneyInput).toBe("object");
    expect(typeof PaymentCardInput).toBe("object");
    expect(typeof PercentInput).toBe("object");
    expect(typeof PhoneOtpInput).toBe("object");
    expect(typeof IntegerInput).toBe("object");
    expect(typeof UnitInput).toBe("object");
  });
});
