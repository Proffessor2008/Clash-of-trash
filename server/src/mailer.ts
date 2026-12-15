import nodemailer from 'nodemailer';
import type { ServerConfig } from './config';

export interface VerificationMail {
  to: string;
  code: string;
  nick: string;
}

export interface Mailer {
  sendVerificationCode(mail: VerificationMail): Promise<void>;
}

export type MailProvider = 'notisend' | 'brevo' | 'yandex' | 'smtp' | 'off';

const MAIL_TIMEOUTS = {
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
};

export interface MailFailure {
  provider: string;
  code: string;
  at: number;
}

let lastMailFailure: MailFailure | null = null;

/** Last mail transport failure (no credentials or message bodies), for /api/health. */
export function getLastMailFailure(): MailFailure | null {
  return lastMailFailure;
}

function failureCode(error: unknown): string {
  const value = error as { code?: string; responseCode?: number } | null;
  if (value?.responseCode) return `SMTP_${value.responseCode}`;
  if (value?.code) return String(value.code);
  return 'MAIL_ERROR';
}

/** Picks the SMTP host for the configured mailbox (Gmail/Yandex/Mail.ru). */
export function smtpHostFor(email: string): string {
  const domain = (email.split('@')[1] ?? '').toLowerCase();
  if (domain === 'gmail.com' || domain === 'googlemail.com') return 'smtp.gmail.com';
  if (domain === 'yandex.ru' || domain === 'yandex.com' || domain === 'ya.ru' || domain === 'yandex.by' || domain === 'yandex.kz') {
    return 'smtp.yandex.ru';
  }
  if (domain === 'mail.ru' || domain === 'inbox.ru' || domain === 'list.ru' || domain === 'bk.ru') {
    return 'smtp.mail.ru';
  }
  return 'smtp.gmail.com';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildMessage(mail: VerificationMail): { subject: string; text: string; html: string } {
  const safeNick = escapeHtml(mail.nick || 'игрок');
  return {
    subject: 'Trash Manal — код подтверждения почты',
    text: [
      `Привет, ${mail.nick || 'игрок'}!`,
      '',
      `Код подтверждения Trash Manal: ${mail.code}`,
      'Код действует 15 минут. Если вы не регистрировались, просто проигнорируйте письмо.',
    ].join('\n'),
    html: `
      <div style="background:#070a0f;padding:32px;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0">
        <div style="max-width:480px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:28px">
          <div style="font-size:12px;letter-spacing:2px;color:#38bdf8;font-weight:800;text-transform:uppercase">Trash Manal</div>
          <h1 style="margin:14px 0 6px;font-size:22px;color:#ffffff">Подтверждение почты</h1>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#94a3b8">Привет, ${safeNick}! Введите этот код в игре, чтобы завершить регистрацию:</p>
          <div style="font-size:34px;font-weight:800;letter-spacing:10px;color:#38bdf8;background:#020617;border:1px solid #1e293b;border-radius:12px;text-align:center;padding:16px 8px">${mail.code}</div>
          <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b">Код действует 15 минут. Если вы не регистрировались в Trash Manal, просто проигнорируйте это письмо.</p>
        </div>
      </div>
    `,
  };
}

export function createSmtpMailer(input: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from?: string;
}): Mailer {
  const transport = nodemailer.createTransport({
    host: input.host,
    port: input.port,
    secure: input.secure,
    ...MAIL_TIMEOUTS,
    auth: { user: input.user, pass: input.pass.replace(/\s+/g, '') },
  });
  const sender = input.from?.trim() || `Trash Manal <${input.user}>`;
  const fallback =
    input.port === 587
      ? null
      : nodemailer.createTransport({
          host: input.host,
          port: 587,
          secure: false,
          ...MAIL_TIMEOUTS,
          auth: { user: input.user, pass: input.pass.replace(/\s+/g, '') },
        });
  return {
    async sendVerificationCode(mail: VerificationMail): Promise<void> {
      const message = buildMessage(mail);
      try {
        await transport.sendMail({ from: sender, to: mail.to, ...message });
        lastMailFailure = null;
        return;
      } catch (error) {
        const code = failureCode(error);
        // Blocked 465 often succeeds on 587 with STARTTLS; auth errors will not.
        const connectionIssue = ['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'ECONNREFUSED', 'EHOSTUNREACH'].includes(code);
        if (!fallback || !connectionIssue) {
          lastMailFailure = { provider: `smtp:${input.host}:${input.port}`, code, at: Date.now() };
          throw error;
        }
        try {
          await fallback.sendMail({ from: sender, to: mail.to, ...message });
          lastMailFailure = null;
          return;
        } catch (fallbackError) {
          lastMailFailure = {
            provider: `smtp:${input.host}:587`,
            code: failureCode(fallbackError),
            at: Date.now(),
          };
          throw fallbackError;
        }
      }
    },
  };
}

function parseSender(value: string | undefined, fallbackEmail: string): { name: string; email: string } {
  const raw = (value ?? '').trim();
  if (!raw) return { name: 'Trash Manal', email: fallbackEmail };
  const match = raw.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, '') || 'Trash Manal', email: match[2].trim() };
  }
  return { name: 'Trash Manal', email: raw };
}

/** Brevo transactional API over HTTPS (443) — works on hosts that block SMTP ports. */
export function createBrevoMailer(apiKey: string, senderEmail: string, from?: string): Mailer {
  const sender = parseSender(from, senderEmail);
  return {
    async sendVerificationCode(mail: VerificationMail): Promise<void> {
      const message = buildMessage(mail);
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey.trim(),
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: mail.to, name: mail.nick || mail.to }],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 240);
        lastMailFailure = { provider: 'brevo', code: `BREVO_${response.status}`, at: Date.now() };
        throw new Error(`Brevo API ${response.status}: ${detail}`);
      }
      lastMailFailure = null;
    },
  };
}

/** NotiSend transactional API over HTTPS (port 443). */
export function createNotisendMailer(
  apiKey: string,
  apiBase: string,
  senderName: string,
  senderEmail: string
): Mailer {
  const endpoint = apiBase.replace(/\/+$/, '') + '/email/messages';
  return {
    async sendVerificationCode(mail: VerificationMail): Promise<void> {
      const message = buildMessage(mail);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey.trim()}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          from_email: senderEmail,
          from_name: senderName,
          to: mail.to,
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
      });
      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        let detail = rawBody.slice(0, 200);
        try {
          const payload = JSON.parse(rawBody) as { errors?: Array<{ detail?: string }> };
          if (payload.errors?.[0]?.detail) detail = payload.errors[0].detail;
        } catch {
          // non-JSON error body
        }
        lastMailFailure = { provider: 'notisend', code: `NOTISEND_${response.status}`, at: Date.now() };
        throw new Error(`NotiSend API ${response.status}: ${detail}`);
      }
      lastMailFailure = null;
    },
  };
}

export function describeMailProvider(config: ServerConfig): MailProvider {
  if (config.notisendApiKey) return 'notisend';
  if (config.brevoApiKey) return 'brevo';
  if (config.yandexUser && config.yandexPass) return 'yandex';
  if (config.gmailUser && config.gmailPass) return 'smtp';
  return 'off';
}

export function createMailerFromConfig(config: ServerConfig): Mailer | null {
  if (config.notisendApiKey) {
    const fromRaw =
      config.notisendFrom?.trim() ||
      config.yandexUser ||
      config.gmailUser ||
      config.mailFrom?.trim() ||
      '';
    if (!fromRaw) {
      console.warn('[arena] NOTISEND_API_KEY is set, but no sender address is configured (NOTISEND_FROM/MAIL_FROM/YANDEX_USER)');
      return null;
    }
    const sender = parseSender(fromRaw, '');
    return createNotisendMailer(
      config.notisendApiKey,
      config.notisendApiUrl?.trim() || 'https://api.notisend.ru/v1',
      sender.name,
      sender.email
    );
  }
  if (config.brevoApiKey) {
    const senderEmail = config.mailFrom?.trim() || config.yandexUser || config.gmailUser;
    if (!senderEmail) {
      console.warn('[arena] BREVO_API_KEY is set, but MAIL_FROM/GMAIL_USER sender is missing');
      return null;
    }
    return createBrevoMailer(config.brevoApiKey, senderEmail, config.mailFrom);
  }
  if (config.yandexUser && config.yandexPass) {
    // Yandex Mail: SSL 465 is required; the sender must match the authenticated mailbox.
    return createSmtpMailer({
      host: config.smtpHost?.trim() || 'smtp.yandex.ru',
      port: config.smtpPort || 465,
      secure: true,
      user: config.yandexUser,
      pass: config.yandexPass,
      // Yandex requires the From address to match the authenticated mailbox.
      from: `Trash Manal <${config.yandexUser}>`,
    });
  }
  if (!config.gmailUser || !config.gmailPass) return null;
  const host = config.smtpHost?.trim() || smtpHostFor(config.gmailUser);
  const port = config.smtpPort;
  const secure = config.smtpSecure;
  return createSmtpMailer({
    host,
    port,
    secure,
    user: config.gmailUser,
    pass: config.gmailPass,
    // Gmail also requires From to match the authenticated account.
    from: `Trash Manal <${config.gmailUser}>`,
  });
}
