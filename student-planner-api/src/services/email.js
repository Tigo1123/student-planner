import { env } from "../config/env.js";

// Provider transport is injected in tests; reset tokens are never logged or written to disk.
export async function sendEmail(message, { config = env, fetchImpl = fetch } = {}) {
  if (config.EMAIL_PROVIDER !== "resend") throw new Error("Email delivery is not configured.");
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(4000),
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `Student Planner <${config.EMAIL_FROM}>`, ...message }),
  });
  // Never propagate provider responses: they may contain addresses or message content.
  if (!response.ok) throw new Error("Email provider rejected delivery.");
}

const escapeHtml = (value) => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function layout({ heading, paragraphs, button, footer }) {
  return `<div style="background:#f4f5f1;padding:32px 16px;font-family:Arial,sans-serif;color:#16363d;line-height:1.55"><div style="max-width:520px;margin:0 auto;padding:32px;border-radius:20px;background:#ffffff"><p style="margin:0 0 20px;color:#174f5c;font-weight:bold">Student Planner</p><h1 style="margin:0 0 14px;font-size:24px">${escapeHtml(heading)}</h1>${paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`).join("")}<p style="margin:26px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#174f5c;color:#ffffff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:bold">${escapeHtml(button.label)}</a></p><p style="color:#5a6a6d;font-size:13px">${escapeHtml(footer)}</p></div></div>`;
}
function message(email, subject, content) {
  const { heading, paragraphs, button, footer } = content;
  return {
    to: [email], subject,
    text: `${heading}\n\n${paragraphs.join("\n\n")}\n\n${button.label}: ${button.url}\n\n${footer}`,
    html: layout(content),
  };
}

// Anyone can register another person's address, so a name must not carry a link or a message to them.
export function greetingName(name) {
  return name.replace(/[^\p{L}\p{M}' -]/gu, " ").trim().split(/\s+/)[0]?.slice(0, 30) || "there";
}

export function welcomeMessage({ name, email }, frontendOrigin = env.FRONTEND_ORIGIN) {
  return message(email, "Welcome to Student Planner", {
    heading: `Welcome, ${greetingName(name)}!`,
    paragraphs: [
      "Your account is ready. Start by adding your courses, then your assignments and exams.",
      "To get reminders on your phone or computer, open your account settings and turn on notifications.",
    ],
    button: { label: "Open Student Planner", url: new URL("/app", frontendOrigin).href },
    footer: "Someone used this email address to create an account. If it wasn’t you, you can reset the password from the sign-in page to lock them out.",
  });
}

export function signInMessage({ name, email }, { device, time }, frontendOrigin = env.FRONTEND_ORIGIN) {
  return message(email, "New sign-in to your Student Planner account", {
    heading: `Hi ${greetingName(name)}, you signed in on a new device`,
    paragraphs: [`Device: ${device}`, `Time: ${time}`, "If this was you, there is nothing to do."],
    button: { label: "Not you? Reset your password", url: new URL("/forgot-password", frontendOrigin).href },
    footer: "Resetting your password signs out every device. We send this message only for a device or browser you have not used before.",
  });
}

export function passwordResetMessage(email, token, frontendOrigin = env.FRONTEND_ORIGIN) {
  const resetUrl = new URL("/reset-password", frontendOrigin);
  resetUrl.searchParams.set("token", token);
  const url = resetUrl.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  return {
    to: [email], subject: "Reset your Student Planner password",
    text: `Student Planner\n\nReset your password: ${resetUrl.href}\n\nThis link expires in 20 minutes and works once. If you did not request this reset, ignore this email. Your password has not changed.`,
    html: `<div style="background:#fff5e8;padding:32px;font-family:Arial,sans-serif;color:#16363d"><h1 style="color:#174f5c">Student Planner</h1><h2>A fresh start for your password</h2><p>Use the button below to choose a new password.</p><p><a href="${url}" style="display:inline-block;background:#174f5c;color:white;padding:14px 24px;border-radius:12px;text-decoration:none">Reset Password</a></p><p>This link expires in 20 minutes and can be used only once.</p><p>If you did not request this reset, ignore this email. Your password has not changed.</p></div>`,
  };
}
