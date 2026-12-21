import { describe, expect, it } from "vitest";
import { looksLikePhone, maskSensitiveText } from "../masking";
import { SAMPLE_MASKING_MESSAGE } from "../samples";

describe("maskSensitiveText", () => {
  it("masks every email, phone number and URL in the built-in sample", () => {
    const { maskedText, replacements } = maskSensitiveText(SAMPLE_MASKING_MESSAGE);
    expect(maskedText).not.toContain("priya@beanandleaf.example");
    expect(maskedText).not.toContain("98765 43210");
    expect(maskedText).not.toContain("https://beanandleaf.example/menu");
    expect(replacements.map((r) => r.kind).sort()).toEqual(["email", "phone", "url"]);
    expect(maskedText).toContain("[EMAIL_1]");
    expect(maskedText).toContain("[PHONE_1]");
    expect(maskedText).toContain("[URL_1]");
  });

  it.each([
    "+91 98765 43210",
    "9876543210",
    "+919876543210",
    "(555) 123-4567",
    "+44 20 7946 0958",
    "020 7946 0958",
    "555-123-4567",
  ])("masks phone number %s", (phone) => {
    const { maskedText } = maskSensitiveText(`Call me on ${phone} today.`);
    expect(maskedText).toBe("Call me on [PHONE_1] today.");
  });

  it.each([
    "Launch by 20 January 2027.",
    "Our budget is $1500000 for this.",
    "We need it by 2027-01-20.",
    "About 1500000 visitors a year.",
    "Plans for 2025 2026 2027 are ready.",
    "Order ABC1234567 is late.",
  ])("leaves non-phone numbers alone: %s", (text) => {
    expect(maskSensitiveText(text).maskedText).toBe(text);
  });

  it("reuses the same placeholder for a repeated value", () => {
    const { maskedText, replacements } = maskSensitiveText(
      "Email a@b.com or A@B.com. Call 9876543210 or 98765-43210."
    );
    expect(replacements).toHaveLength(2);
    expect(maskedText).toBe("Email [EMAIL_1] or [EMAIL_1]. Call [PHONE_1] or [PHONE_1].");
  });

  it("keeps trailing punctuation outside a masked URL", () => {
    const { maskedText } = maskSensitiveText("See www.example.com/menu.");
    expect(maskedText).toBe("See [URL_1].");
  });

  it("does not treat placeholders as phone numbers", () => {
    const once = maskSensitiveText("Mail x@y.io and visit https://a.io").maskedText;
    expect(maskSensitiveText(once).maskedText).toBe(once);
  });
});

describe("looksLikePhone", () => {
  it("rejects short or over-long digit runs", () => {
    expect(looksLikePhone("12345")).toBe(false);
    expect(looksLikePhone("1234567890123456")).toBe(false);
  });
});
