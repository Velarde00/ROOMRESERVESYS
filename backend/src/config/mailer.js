const nodemailer = require("nodemailer");
require("dotenv").config();

const smtpTransporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD,
  },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
});

function parseSender(from) {
  const fallbackEmail = process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER || "noreply@roomreserve.edu";
  if (!from || typeof from !== "string") {
    return { name: "RoomReserve", email: fallbackEmail };
  }
  const match = from.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return {
      name: (match[1] || "RoomReserve").trim() || "RoomReserve",
      email: match[2].trim(),
    };
  }
  return { name: "RoomReserve", email: from.trim() || fallbackEmail };
}

async function sendViaBrevo({ from, to, subject, text, html }) {
  const sender = parseSender(from);
  const recipients = (Array.isArray(to) ? to : [to]).map((email) => ({ email: String(email).trim() }));

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender,
      to: recipients,
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10000),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Brevo API error (${response.status}): ${payload.message || JSON.stringify(payload)}`);
  }

  return {
    accepted: recipients.map((r) => r.email),
    rejected: [],
    messageId: payload.messageId || "brevo-api",
    response: `250 Brevo API accepted (${response.status})`,
  };
}

async function sendViaWebhook({ to, subject, text, html }) {
  const recipients = (Array.isArray(to) ? to : [to]).map((email) => String(email).trim());

  const response = await fetch(process.env.EMAIL_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "follow",
    body: JSON.stringify({
      secret: process.env.EMAIL_WEBHOOK_SECRET || "",
      to: recipients.join(","),
      subject,
      text,
      html,
    }),
    signal: AbortSignal.timeout(12000),
  });

  const rawText = await response.text().catch(() => "");
  if (!response.ok) {
    throw new Error(`Email webhook error (${response.status}): ${rawText.slice(0, 200)}`);
  }

  return {
    accepted: recipients,
    rejected: [],
    messageId: "webhook-email",
    response: `250 Email webhook accepted (${response.status})`,
  };
}

const transporter = {
  async sendMail(mailOptions) {
    if (process.env.EMAIL_WEBHOOK_URL) {
      return sendViaWebhook(mailOptions);
    }
    if (process.env.BREVO_API_KEY) {
      return sendViaBrevo(mailOptions);
    }
    return smtpTransporter.sendMail(mailOptions);
  },
};

module.exports = transporter;
