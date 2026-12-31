import { test } from "node:test";
import assert from "node:assert/strict";
import { EMAIL_PLACEHOLDER, PHONE_PLACEHOLDER, maskPersonalData, maskSources } from "../server/privacy.ts";

test("masks emails and phone numbers with clear warnings", () => {
  const input = "Reach me at shubhangi@example.com or +91 98765 43210 (alt: 9123456789).";
  const res = maskPersonalData(input);
  assert.equal(res.emailCount, 1);
  assert.equal(res.phoneCount, 2);
  assert.equal(res.maskedCount, 3);
  assert.equal(res.maskedText.includes("shubhangi@example.com"), false);
  assert.equal(res.maskedText.includes("98765"), false);
  assert.equal(res.maskedText.includes("9123456789"), false);
  assert.ok(res.maskedText.includes(EMAIL_PLACEHOLDER));
  assert.ok(res.maskedText.includes(PHONE_PLACEHOLDER));
  assert.equal(res.warnings.length, 2);
});

test("masks US/international spaced and parenthesized phone formats", () => {
  const input = "Office: (415) 555-0199, Mobile: +1-415-555-0142";
  const res = maskPersonalData(input);
  assert.equal(res.phoneCount, 2);
  assert.equal(res.maskedText.includes("555-0199"), false);
  assert.equal(res.maskedText.includes("555-0142"), false);
});

test("does not mask budgets, years, dates, or durations", () => {
  const input =
    "Budget is 20000 INR for 2027 launch, finish within 3 weeks for 150 users. Dates: 2026-12-31 and 15/01/2027. Amount: 1,00,000, budget 20000-30000.";
  const res = maskPersonalData(input);
  assert.equal(res.maskedCount, 0);
  assert.equal(res.maskedText, input);
  assert.equal(res.warnings.length, 0);
});

test("re-masking already masked text is idempotent", () => {
  const first = maskSources([
    { id: "s1", name: "Pasted text", text: "Email test@bakery.com or call 9876543210" },
  ]);
  const second = maskSources(first.maskedSources);
  assert.equal(second.maskedSources[0]!.text, first.maskedSources[0]!.text);
  assert.equal(second.maskedSources[0]!.maskedCount, 0);
  assert.equal(second.warnings.length, 0);
});
