import { Resend } from "resend";

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getResendClient() {
  const apiKey =
    typeof process.env.RESEND_API_KEY === "string"
      ? process.env.RESEND_API_KEY.trim()
      : "";
  if (!apiKey) return null;
  return new Resend(apiKey);
}

export function resolveFromAddress() {
  const raw =
    typeof process.env.RESEND_FROM_EMAIL === "string"
      ? process.env.RESEND_FROM_EMAIL.trim()
      : "";

  if (!raw) return "MMUN <onboarding@resend.dev>";

  // Valid formats: "email@domain.com" or "Display Name <email@domain.com>"
  const angleMatch = raw.match(/^(.*)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  if (angleMatch) {
    const displayName = angleMatch[1].trim() || "MMUN";
    const addr = angleMatch[2].trim();
    return `${displayName} <${addr}>`;
  }

  if (SIMPLE_EMAIL_RE.test(raw)) {
    return `MMUN <${raw}>`;
  }

  // User entered only a label like "MMUN" without an email address
  return `${raw} <onboarding@resend.dev>`;
}

export function buildVerificationEmailContent(code, purpose) {
  const isReset = purpose === "reset";
  const subject = isReset
    ? "MMUN Password Reset Code"
    : "MMUN Email Verification Code";
  const actionText = isReset
    ? "resetting your MMUN password"
    : "verifying your MMUN email";

  const text = `Your MMUN 6-digit code is: ${code}\n\nUse this code for ${actionText}. It expires in 10 minutes.`;

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; background:#0b1120; color:#f8fafc; padding:24px; border-radius:12px; max-width:480px; margin:0 auto;">
      <h2 style="margin:0 0 12px; color:#38bdf8;">MMUN Verification Code</h2>
      <p style="margin:0 0 16px; color:#cbd5e1; font-size:14px; line-height:1.5;">
        Enter this 6-digit code for ${actionText}:
      </p>
      <div style="background:#111827; border:1px solid #38bdf8; border-radius:10px; padding:16px; text-align:center; margin:16px 0;">
        <span style="font-size:32px; font-weight:bold; letter-spacing:8px; color:#4ade80;">${code}</span>
      </div>
      <p style="margin:0; color:#94a3b8; font-size:12px;">
        Expires in <strong>10 minutes</strong>.
      </p>
    </div>
  `;

  return { subject, text, html };
}

export async function sendVerificationCodeEmail({ to, code, purpose }) {
  const resend = getResendClient();
  if (!resend) {
    return {
      ok: false,
      status: 503,
      message: "Email not sent. Email service is not configured (missing RESEND_API_KEY).",
    };
  }

  const fromAddress = resolveFromAddress();
  const { subject, text, html } = buildVerificationEmailContent(code, purpose);

  try {
    const { error } = await resend.emails.send({
      from: fromAddress,
      to: [to],
      subject,
      html,
      text,
    });

    if (error) {
      console.error("Resend API error:", error.message || error);
      return {
        ok: false,
        status: 502,
        message: `Email not sent: ${error.message || "delivery failed."}`,
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("Resend send exception:", err?.message || err);
    return {
      ok: false,
      status: 502,
      message: `Email not sent: ${err?.message || "unexpected email error."}`,
    };
  }
}
