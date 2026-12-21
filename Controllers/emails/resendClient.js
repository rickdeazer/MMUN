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

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveEmailBaseUrl() {
  const raw = String(process.env.PRODUCTION_URL || process.env.APP_URL || "").trim();
  if (!raw) return "https://moispace.onrender.com";
  const cleaned = raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!cleaned || /^localhost\b|^127\./i.test(cleaned)) {
    return "https://moispace.onrender.com";
  }
  return `https://${cleaned}`;
}

export function buildBrandedEmailHtml({
  eyebrow = "MMUN · Campus Network",
  mainHeadline,
  mainSummary,
  code = "",
  ctaLabel = "",
  ctaUrl = "",
  expiryNote = "",
  securityNote = "If you didn't request this email, you can safely ignore it.",
}) {
  const baseUrl = resolveEmailBaseUrl();
  const logoUrl = `${baseUrl}/Assets/media/MMUNlogo_production.png`;
  const safeEyebrow = escapeHtml(eyebrow);
  const safeHeadline = escapeHtml(mainHeadline);
  const safeSummary = escapeHtml(mainSummary);
  const safeCode = escapeHtml(code);
  const safeExpiry = escapeHtml(expiryNote);
  const safeSecurity = escapeHtml(securityNote);
  const safeCtaUrl = /^https?:\/\//i.test(String(ctaUrl || "")) ? String(ctaUrl) : baseUrl;

  const features = [
    ["Topics", "Publish and discuss magazine-style campus stories section by section."],
    ["TMT &amp; SIT", "Find classmates to walk, dine, or study with right on campus."],
    ["Study Files", "Share and download notes, slides, and past papers by unit."],
    ["Arenas, Jobs &amp; Chats", "Join live campus conversations, opportunities, and private messaging."],
  ];

  const codeBlock = safeCode
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 14px;">
        <tr>
          <td align="center" style="background:#0f172a;border:1.5px solid #38bdf8;border-radius:12px;padding:18px 16px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:#94a3b8;margin-bottom:8px;">
              Your 6-Digit Code
            </div>
            <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:9px;color:#4ade80;line-height:1.2;">
              ${safeCode}
            </div>
          </td>
        </tr>
      </table>
    `
    : "";

  const ctaBlock = ctaLabel
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 8px;">
        <tr>
          <td align="center" style="border-radius:10px;background:#38bdf8;">
            <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:700;color:#06111f;text-decoration:none;border-radius:10px;">
              ${escapeHtml(ctaLabel)}
            </a>
          </td>
        </tr>
      </table>
    `
    : "";

  const featureRows = features
    .map(
      ([title, desc]) => `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #1e293b;vertical-align:top;">
            <div style="font-size:13px;font-weight:700;color:#e2e8f0;margin-bottom:2px;">${title}</div>
            <div style="font-size:12px;line-height:1.45;color:#94a3b8;">${desc}</div>
          </td>
        </tr>
      `,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeHeadline}</title>
</head>
<body style="margin:0;padding:0;background:#060b16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060b16;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;background:#0b1224;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
          <!-- Brand Header -->
          <tr>
            <td style="padding:20px 24px;background:linear-gradient(135deg,#0f172a 0%,#171333 100%);border-bottom:1px solid #1e293b;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="width:44px;vertical-align:middle;">
                    <img src="${escapeHtml(logoUrl)}" width="38" height="38" alt="MMUN Logo" style="display:block;border-radius:10px;border:1px solid rgba(56,189,248,0.35);" />
                  </td>
                  <td style="padding-left:12px;vertical-align:middle;">
                    <div style="font-size:17px;font-weight:800;letter-spacing:0.6px;color:#ffffff;line-height:1.1;">MMUN</div>
                    <div style="font-size:11px;color:#94a3b8;line-height:1.3;">${safeEyebrow}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- PRIMARY AIM (boldest & first) -->
          <tr>
            <td style="padding:28px 24px 20px;">
              <h1 style="margin:0 0 10px;font-size:24px;font-weight:800;line-height:1.25;color:#ffffff;letter-spacing:-0.3px;">
                ${safeHeadline}
              </h1>
              <p style="margin:0;font-size:15px;font-weight:600;line-height:1.55;color:#e2e8f0;">
                ${safeSummary}
              </p>
              ${codeBlock}
              ${ctaBlock}
              ${
                safeExpiry
                  ? `<p style="margin:8px 0 0;font-size:13px;color:#cbd5e1;line-height:1.45;"><strong>${safeExpiry}</strong></p>`
                  : ""
              }
              <p style="margin:12px 0 0;font-size:12px;color:#94a3b8;line-height:1.45;">
                ${safeSecurity}
              </p>
            </td>
          </tr>

          <!-- Brief MMUN Features Overview -->
          <tr>
            <td style="padding:0 24px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#080f1e;border:1px solid #1e293b;border-radius:12px;padding:16px 18px;">
                <tr>
                  <td style="padding-bottom:6px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#38bdf8;">
                      Inside MMUN
                    </div>
                  </td>
                </tr>
                ${featureRows}
                <tr>
                  <td style="padding-top:12px;">
                    <a href="${escapeHtml(baseUrl)}" style="font-size:12px;font-weight:700;color:#38bdf8;text-decoration:none;">
                      Open MMUN &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:14px 24px 20px;border-top:1px solid #1e293b;text-align:center;">
              <p style="margin:0;font-size:11px;color:#64748b;line-height:1.5;">
                Modern Minds Unifying Network (MMUN) &middot; Automated campus account message
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerificationEmailContent(code, purpose) {
  const isReset = purpose === "reset";
  const isSignup = purpose === "signup";
  const subject = isReset
    ? "Reset your MMUN password — 6-digit code inside"
    : isSignup
      ? "Verify your MMUN account email"
      : "Your MMUN verification code";

  const mainHeadline = isReset
    ? "Reset your MMUN password"
    : isSignup
      ? "Verify your email to join MMUN"
      : "Confirm your MMUN email address";

  const mainSummary = isReset
    ? "Enter the 6-digit code below right away to reset your password and get back into your account."
    : isSignup
      ? "Enter the 6-digit code below to finish creating your MMUN campus account."
      : "Enter the 6-digit code below to verify this email address on your MMUN account.";

  const baseUrl = resolveEmailBaseUrl();
  const text = [
    `${mainHeadline.toUpperCase()}`,
    `${mainSummary}`,
    "",
    `Your 6-digit code: ${code}`,
    "Expires in 10 minutes. If you didn't request this, you can safely ignore this email.",
    "",
    "---",
    "Inside MMUN:",
    "- Topics: Magazine-style campus stories & section discussions",
    "- TMT & SIT: Walk, dine, or study companions on campus",
    "- Study Files: Shared notes, slides & past papers",
    "- Arenas, Jobs & Chats: Campus conversations & opportunities",
    `Open MMUN: ${baseUrl}`,
  ].join("\n");

  const html = buildBrandedEmailHtml({
    eyebrow: "Modern Minds Unifying Network",
    mainHeadline,
    mainSummary,
    code,
    expiryNote: "This code expires in 10 minutes.",
    securityNote: isReset
      ? "Didn't request a password reset? Ignore this email — your current password stays safe."
      : "Didn't request this verification code? You can safely ignore this email.",
  });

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
