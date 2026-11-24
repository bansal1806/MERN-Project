import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transport = null;
if (env.SMTP_HOST) {
  transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
}

export const sentMail = [];

export async function sendMail({ to, subject, text }) {
  if (!to) return null;
  if (!transport) {
    if (env.NODE_ENV === 'development') console.log(`[mail to ${to}] ${subject}`);
    if (env.NODE_ENV === 'test') sentMail.push({ to, subject, text });
    return null;
  }
  try {
    return await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
  } catch (err) {
    console.error(`[mail] could not send "${subject}" to ${to}: ${err.message}`);
    return null;
  }
}
