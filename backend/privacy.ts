import type { MaskedSource, SourceInput } from "./types.ts";

export const EMAIL_PLACEHOLDER = "[EMAIL_REDACTED]";
export const PHONE_PLACEHOLDER = "[PHONE_REDACTED]";

// Standard email pattern without matching surrounding punctuation.
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches common phone number formats (international +CC..., (xxx) xxx-xxxx, 3-3-4,
// 5+5 spaced/hyphenated/dotted, or 10–15 consecutive digits) while leaving dates
// (2026-12-31, 15/01/2027), years (2027), and Indian comma amounts (1,00,000) untouched.
// Bare 5-5 pairs like "98765-43210" vs "budget 20000-30000" are disambiguated by context.
const PHONE_REGEX =
  /(?<![A-Za-z0-9+])(?:\+\d{1,3}[\s.-]?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3,5}[\s.-]\d{3,5}[\s.-]\d{3,5}|\d{5}[\s.-]\d{5}|\d{10,12})|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3}[\s.-]\d{3}[\s.-]\d{4}|\d{5}[\s.-]\d{5}|\d{10,15})(?![A-Za-z0-9])/g;

const BARE_FIVE_FIVE = /^(\d{5})([\s.-])(\d{5})$/;
const MONEY_CONTEXT_BEFORE =
  /(?:\bbudget|\bcost|\bprice|\bpricing|\bamount|\bspend|\bfees?|\bsalary|\bestimate|\brange|\bbetween|\bapprox(?:imately)?|\brs\.?|\binr|\busd|\baed|₹|\$|€|£)\s*[:=-]?\s*$/i;
const MONEY_CONTEXT_AFTER =
  /^\s*(?:inr|usd|aed|rs\.?|rupees|dollars|dirhams|\/mo|\/month|per month|per year)\b/i;
const PHONE_CONTEXT_BEFORE =
  /(?:\bcall|\bphone|\bph\.?|\btel\.?|\bmob\.?|\bmobile|\bwhatsapp|\bwa|\bcontact|\breach|\bdial|\bcell|\bsms|\btext|\bnumber|\bno\.?|\bnum\.?)\s*(?:me\s+|us\s+|at\s+|on\s+)?[:=-]?\s*$/i;

function shouldMaskPhoneMatch(match: string, fullText: string, offset: number): boolean {
  const digitsOnly = match.replace(/\D/g, "");
  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    return false;
  }

  // Country-code prefixed (+91...), parenthesized, 3-3-4, or 10–15 solid digits: always mask
  const bareFiveFive = BARE_FIVE_FIVE.exec(match);
  if (!bareFiveFive) {
    return true;
  }

  const [, left = "", separator = "", right = ""] = bareFiveFive;
  const before = fullText.slice(Math.max(0, offset - 32), offset);
  const after = fullText.slice(offset + match.length, offset + match.length + 24);

  // Explicit money/budget/range context keeps amounts untouched (even with phone-like digits).
  if (MONEY_CONTEXT_BEFORE.test(before) || MONEY_CONTEXT_AFTER.test(after)) {
    return false;
  }

  // Explicit phone context masks even unusual numbers.
  if (PHONE_CONTEXT_BEFORE.test(before)) {
    return true;
  }

  // Spaced 5+5 ("98765 43210") without money context is treated as a phone number.
  if (separator === " ") {
    return true;
  }

  // Hyphen/dot 5-5 with no context: round thousands on both sides look like a range (e.g., 60000-70000).
  if (left.endsWith("000") && right.endsWith("000")) {
    return false;
  }

  // Otherwise (e.g., "98765-43210"), mask as a phone number.
  return true;
}

export type MaskResult = {
  maskedText: string;
  emailCount: number;
  phoneCount: number;
  maskedCount: number;
  warnings: string[];
};

export function maskPersonalData(text: string): MaskResult {
  let emailCount = 0;
  let phoneCount = 0;

  const afterEmails = text.replace(EMAIL_REGEX, () => {
    emailCount += 1;
    return EMAIL_PLACEHOLDER;
  });

  const maskedText = afterEmails.replace(PHONE_REGEX, (match, offset: number, source: string) => {
    if (!shouldMaskPhoneMatch(match, source, offset)) {
      return match;
    }
    phoneCount += 1;
    return PHONE_PLACEHOLDER;
  });

  const warnings: string[] = [];
  if (emailCount > 0) {
    warnings.push(
      emailCount === 1
        ? "1 email address was masked before analysis."
        : `${emailCount} email addresses were masked before analysis.`,
    );
  }
  if (phoneCount > 0) {
    warnings.push(
      phoneCount === 1
        ? "1 phone number was masked before analysis."
        : `${phoneCount} phone numbers were masked before analysis.`,
    );
  }

  return {
    maskedText,
    emailCount,
    phoneCount,
    maskedCount: emailCount + phoneCount,
    warnings,
  };
}

export function maskSources(sources: SourceInput[]): {
  maskedSources: MaskedSource[];
  warnings: string[];
} {
  let totalEmails = 0;
  let totalPhones = 0;

  const maskedSources: MaskedSource[] = sources.map((source) => {
    const result = maskPersonalData(source.text);
    totalEmails += result.emailCount;
    totalPhones += result.phoneCount;
    return {
      id: source.id,
      name: source.name,
      text: result.maskedText,
      maskedCount: result.maskedCount,
    };
  });

  const warnings: string[] = [];
  if (totalEmails > 0) {
    warnings.push(
      totalEmails === 1
        ? "1 email address was masked before analysis."
        : `${totalEmails} email addresses were masked before analysis.`,
    );
  }
  if (totalPhones > 0) {
    warnings.push(
      totalPhones === 1
        ? "1 phone number was masked before analysis."
        : `${totalPhones} phone numbers were masked before analysis.`,
    );
  }

  return { maskedSources, warnings };
}
