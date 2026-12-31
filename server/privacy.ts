import type { MaskedSource, SourceInput } from "./types.ts";

export const EMAIL_PLACEHOLDER = "[EMAIL_REDACTED]";
export const PHONE_PLACEHOLDER = "[PHONE_REDACTED]";

// Standard email pattern without matching surrounding punctuation.
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches common phone number formats (international +CC..., spaced 5+5 Indian numbers,
// 3-3-4 / 3-4-4 / (xxx) xxx-xxxx, or 10–15 consecutive digits) while avoiding years (2026),
// dates (2026-12-31, 15/01/2027), Indian amounts (1,00,000), and ranges (20000-30000).
const PHONE_REGEX =
  /(?<![A-Za-z0-9+])(?:\+\d{1,3}[\s.-]?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3,5}[\s.-]\d{3,5}[\s.-]\d{3,5}|\d{5}[\s.-]\d{5}|\d{10,12})|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3}[\s.-]\d{3}[\s.-]\d{4}|\d{5}\s\d{5}|\d{10,15})(?![A-Za-z0-9])/g;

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

  const maskedText = afterEmails.replace(PHONE_REGEX, (match) => {
    const digitsOnly = match.replace(/\D/g, "");
    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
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
