// Письма: Mailjet по HTTPS (Render, порт 443) или SMTP Gmail (локальный Docker).
// Если заданы ключи Mailjet, используется только Mailjet. Иначе — SMTP.
// Без обоих вариантов ссылка пишется в лог сервера.
const dns = require('dns').promises;
const nodemailer = require('nodemailer');

const FROM_NAME = process.env.MAIL_FROM_NAME || 'MedConnect API';
const APP_URL = (process.env.PUBLIC_APP_URL || 'http://localhost').replace(/\/+$/, '');
const MAILJET_SEND_URL = 'https://api.mailjet.com/v3.1/send';

let transport = null;

function mailjetConfigured() {
  return Boolean(process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY && process.env.MAILJET_SENDER_EMAIL);
}

function mailjetAuthHeader() {
  const token = Buffer.from(`${process.env.MAILJET_API_KEY}:${process.env.MAILJET_SECRET_KEY}`).toString('base64');
  return `Basic ${token}`;
}

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isConfigured() {
  return mailjetConfigured() || smtpConfigured();
}

// Nodemailer резолвит хост через dns.resolve, который обходит системный резолвер
// (VPN, локальный DNS-прокси) и может зависнуть. Адрес берётся через dns.lookup,
// а имя хоста остаётся для проверки TLS-сертификата.
async function getTransport() {
  if (!transport) {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT) || 587;
    const { address } = await dns.lookup(host, { family: 4 }).catch(() => ({ address: host }));
    transport = nodemailer.createTransport({
      host: address,
      port,
      secure: port === 465,
      tls: { servername: host },
      auth: { user: process.env.SMTP_USER, pass: String(process.env.SMTP_PASS).replace(/\s+/g, '') },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transport;
}

const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function layout({ title, intro, actionText, actionUrl, outro }) {
  return `<!doctype html><html lang="ru"><body style="margin:0;background:#f2f4f7;font-family:Segoe UI,Arial,sans-serif;color:#14213d">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3e7ee">
    <tr><td style="background:#0f2a3d;padding:22px 28px;color:#ffffff;font-size:18px;font-weight:600;letter-spacing:.3px">MedConnect</td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 12px;font-size:20px">${escapeHtml(title)}</h1>
      <p style="margin:0 0 22px;line-height:1.55;color:#3d4a5c">${escapeHtml(intro)}</p>
      <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#0e7c6b;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">${escapeHtml(actionText)}</a>
      <p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#6b7686">${escapeHtml(outro)}</p>
      <p style="margin:14px 0 0;font-size:12px;color:#8a94a3;word-break:break-all">${escapeHtml(actionUrl)}</p>
    </td></tr>
  </table></td></tr></table></body></html>`;
}

async function sendViaMailjet({ to, subject, text, html }) {
  const response = await fetch(MAILJET_SEND_URL, {
    method: 'POST',
    headers: {
      authorization: mailjetAuthHeader(),
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      Messages: [
        {
          From: { Email: process.env.MAILJET_SENDER_EMAIL, Name: FROM_NAME },
          To: [{ Email: to }],
          Subject: subject,
          TextPart: text,
          HTMLPart: html,
        },
      ],
    }),
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Mailjet ${response.status}: ${body.slice(0, 300)}`);
  }
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    payload = null;
  }
  const status = payload?.Messages?.[0]?.Status;
  if (status && status !== 'success') {
    throw new Error(`Mailjet ${status}: ${body.slice(0, 300)}`);
  }
}

async function send({ to, subject, text, html, link }) {
  if (!isConfigured()) {
    console.warn(`[mail] почта не настроена. Письмо «${subject}» для ${to}: ${link}`);
    return { sent: false };
  }
  try {
    if (mailjetConfigured()) {
      await sendViaMailjet({ to, subject, text, html });
    } else {
      await (await getTransport()).sendMail({
        from: { name: FROM_NAME, address: process.env.SMTP_USER },
        to,
        subject,
        text,
        html,
      });
    }
    return { sent: true };
  } catch (err) {
    console.error(`[mail] не удалось отправить «${subject}» для ${to}:`, err.message);
    return { sent: false };
  }
}

function sendVerification(user, token, hours) {
  const link = `${APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  return send({
    to: user.email,
    subject: 'Подтвердите почту для MedConnect',
    link,
    text: `${user.fullName}, подтвердите почту для входа в MedConnect: ${link}\nСсылка действует ${hours} ч.`,
    html: layout({
      title: 'Подтверждение почты',
      intro: `${user.fullName}, вы зарегистрировались в MedConnect. Подтвердите почту, чтобы войти и записываться на консультации.`,
      actionText: 'Подтвердить почту',
      actionUrl: link,
      outro: `Ссылка действует ${hours} ч. Если вы не регистрировались, просто проигнорируйте письмо.`,
    }),
  });
}

function sendPasswordReset(user, token, minutes) {
  const link = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  return send({
    to: user.email,
    subject: 'Сброс пароля MedConnect',
    link,
    text: `Ссылка для нового пароля MedConnect: ${link}\nСсылка действует ${minutes} мин.`,
    html: layout({
      title: 'Сброс пароля',
      intro: 'Кто-то запросил смену пароля для вашей учётной записи MedConnect. Если это были вы, задайте новый пароль по кнопке.',
      actionText: 'Задать новый пароль',
      actionUrl: link,
      outro: `Ссылка действует ${minutes} мин. После смены пароля все открытые сеансы завершатся.`,
    }),
  });
}

async function verifyConnection() {
  if (mailjetConfigured()) {
    try {
      const response = await fetch('https://api.mailjet.com/v3/REST/user', {
        headers: { authorization: mailjetAuthHeader() },
      });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Mailjet ${response.status}: ${body.slice(0, 300)}`);
      }
      console.log(`[mail] Mailjet готов как «${FROM_NAME}» <${process.env.MAILJET_SENDER_EMAIL}>`);
      return true;
    } catch (err) {
      console.error('[mail] Mailjet недоступен:', err.message);
      return false;
    }
  }
  if (!smtpConfigured()) {
    console.warn('[mail] нет ключей Mailjet и SMTP — ссылки из писем будут в логе сервера');
    return false;
  }
  try {
    await (await getTransport()).verify();
    console.log(`[mail] SMTP готов: ${process.env.SMTP_HOST} как «${FROM_NAME}» <${process.env.SMTP_USER}>`);
    return true;
  } catch (err) {
    console.error('[mail] SMTP недоступен:', err.message);
    return false;
  }
}

module.exports = { sendVerification, sendPasswordReset, verifyConnection, isConfigured, APP_URL };
