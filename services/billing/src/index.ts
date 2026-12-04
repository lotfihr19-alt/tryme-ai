import { CREDITS_PER_TRYON, getPlan } from "@tryme/config";
import type { PlanId, SubscriptionStatus } from "@tryme/types";

/**
 * Credit wallet rules. The database enforces the same rules atomically in
 * SQL functions (reserve_credits / settle_credits, migration 0004); this module is
 * the readable reference implementation and is what unit tests pin down.
 *
 *   available = balance - reserved
 *   start job  -> reserve(n)    reserved += n          (fails if available < n)
 *   success    -> consume(n)    balance -= n, reserved -= n
 *   failure    -> release(n)    reserved -= n          (never charged)
 */
export interface Wallet { balance: number; reserved: number }

export class InsufficientCreditsError extends Error {
  constructor(public readonly needed: number, public readonly available: number) {
    super(`Not enough credits: need ${needed}, have ${available}`);
    this.name = "InsufficientCreditsError";
  }
}

export const available = (w: Wallet) => w.balance - w.reserved;

function assertAmount(n: number) {
  if (!Number.isInteger(n) || n <= 0) throw new RangeError("Credit amount must be a positive integer");
}

export function reserve(w: Wallet, n = CREDITS_PER_TRYON): Wallet {
  assertAmount(n);
  if (available(w) < n) throw new InsufficientCreditsError(n, available(w));
  return { balance: w.balance, reserved: w.reserved + n };
}

export function consume(w: Wallet, n = CREDITS_PER_TRYON): Wallet {
  assertAmount(n);
  if (w.reserved < n) throw new Error("Cannot consume credits that were not reserved");
  return { balance: w.balance - n, reserved: w.reserved - n };
}

export function release(w: Wallet, n = CREDITS_PER_TRYON): Wallet {
  assertAmount(n);
  if (w.reserved < n) throw new Error("Cannot release credits that were not reserved");
  return { balance: w.balance, reserved: w.reserved - n };
}

export function adjust(w: Wallet, delta: number): Wallet {
  if (!Number.isInteger(delta) || delta === 0) throw new RangeError("Adjustment must be a non-zero integer");
  if (w.balance + delta < w.reserved) throw new Error("Adjustment would drop balance below reserved credits");
  return { balance: w.balance + delta, reserved: w.reserved };
}

/** Whether a subscription allows new try-ons. */
export function canGenerate(status: SubscriptionStatus | null, w: Wallet): { ok: boolean; reason?: string } {
  if (!status || status === "canceled" || status === "incomplete") return { ok: false, reason: "No active subscription" };
  if (status === "past_due") return { ok: false, reason: "Payment is past due" };
  if (available(w) < CREDITS_PER_TRYON) return { ok: false, reason: "Out of credits" };
  return { ok: true };
}

export function monthlyGrant(plan: PlanId) {
  return getPlan(plan).monthlyCredits;
}

export function formatPrice(cents: number, currency = "EUR", locale = "en-IE") {
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}
