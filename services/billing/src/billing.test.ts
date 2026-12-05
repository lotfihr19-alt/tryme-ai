import { describe, expect, it } from "vitest";
import { InsufficientCreditsError, adjust, available, canGenerate, consume, release, reserve } from "./index";

describe("credit wallet", () => {
  it("reserves then consumes on success", () => {
    let w = { balance: 10, reserved: 0 };
    w = reserve(w, 1);
    expect(available(w)).toBe(9);
    w = consume(w, 1);
    expect(w).toEqual({ balance: 9, reserved: 0 });
  });

  it("never charges when a generation fails", () => {
    let w = { balance: 10, reserved: 0 };
    w = release(reserve(w, 1), 1);
    expect(w).toEqual({ balance: 10, reserved: 0 });
  });

  it("refuses to reserve more than available", () => {
    expect(() => reserve({ balance: 1, reserved: 1 }, 1)).toThrow(InsufficientCreditsError);
  });

  it("cannot consume or release unreserved credits", () => {
    expect(() => consume({ balance: 5, reserved: 0 })).toThrow();
    expect(() => release({ balance: 5, reserved: 0 })).toThrow();
  });

  it("admin adjustments cannot go below reserved", () => {
    expect(adjust({ balance: 5, reserved: 0 }, 10).balance).toBe(15);
    expect(() => adjust({ balance: 5, reserved: 3 }, -3)).toThrow();
  });

  it("gates generation on subscription and balance", () => {
    expect(canGenerate("active", { balance: 1, reserved: 0 }).ok).toBe(true);
    expect(canGenerate("past_due", { balance: 50, reserved: 0 }).ok).toBe(false);
    expect(canGenerate("active", { balance: 0, reserved: 0 }).reason).toBe("Out of credits");
    expect(canGenerate(null, { balance: 50, reserved: 0 }).ok).toBe(false);
  });
});
