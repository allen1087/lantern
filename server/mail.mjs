import nodemailer from 'nodemailer';
import { config } from './config.mjs';

let transport = null;

function getTransport() {
  if (!config.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transport;
}

function shell(title, body) {
  return `<!doctype html>
<html lang="en"><body style="margin:0;background:#0B1B3A;color:#F7F5F0;font-family:Inter,Arial,sans-serif;padding:32px">
  <div style="max-width:560px;margin:0 auto;background:#12284F;border:1px solid #2A4270;border-radius:16px;padding:32px">
    <p style="margin:0 0 4px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#C9A227">LANTERN</p>
    <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:24px;font-weight:500">${title}</h1>
    <div style="font-size:14px;line-height:1.7;color:#D8DEEA">${body}</div>
    <p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #2A4270;font-size:11px;line-height:1.6;color:#93A2BD">
      Philosophy Department, MSU-IIT. If you did not request this message, you can ignore it.
    </p>
  </div>
</body></html>`;
}

async function deliver({ to, subject, text, html, link }) {
  if (!config.isProduction) {
    console.log(`[mail:development] ${subject} → ${to}\n${link}`);
  }
  const sender = getTransport();
  if (!sender) {
    if (config.isProduction) {
      throw new Error('SMTP is not configured; unable to send account email.');
    }
    return { delivered: false, developmentLink: link };
  }
  await sender.sendMail({ from: config.smtp.from, to, subject, text, html });
  return { delivered: true };
}

export async function sendVerificationEmail(user, token) {
  const link = `${config.origins[0]}/verify-email?token=${encodeURIComponent(token)}`;
  return deliver({
    to: user.email,
    subject: 'Verify your LANTERN email',
    link,
    text: `Hello ${user.name},\n\nVerify your LANTERN account within 24 hours:\n${link}\n\nIf you did not create this account, ignore this email.`,
    html: shell(
      'Verify your email',
      `<p>Hello ${escapeHtml(user.name)},</p>
       <p>Confirm your school email to finish opening your LANTERN account. This link expires in 24 hours.</p>
       <p style="margin:24px 0"><a href="${link}" style="background:#E08A1E;color:#1c1305;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">Verify email</a></p>
       <p style="font-size:12px;color:#93A2BD;word-break:break-all">${link}</p>`,
    ),
  });
}

export async function sendPasswordResetEmail(user, token) {
  const link = `${config.origins[0]}/reset-password?token=${encodeURIComponent(token)}`;
  return deliver({
    to: user.email,
    subject: 'Reset your LANTERN password',
    link,
    text: `Hello ${user.name},\n\nReset your LANTERN password within 30 minutes:\n${link}\n\nIf you did not request this, ignore this email; your password stays unchanged.`,
    html: shell(
      'Reset your password',
      `<p>Hello ${escapeHtml(user.name)},</p>
       <p>Use the button below to choose a new password. The link expires in 30 minutes and works once.</p>
       <p style="margin:24px 0"><a href="${link}" style="background:#E08A1E;color:#1c1305;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">Choose a new password</a></p>
       <p style="font-size:12px;color:#93A2BD;word-break:break-all">${link}</p>
       <p>If you did not ask for this, no action is needed.</p>`,
    ),
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[char];
  });
}
