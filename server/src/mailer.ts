import nodemailer from 'nodemailer';

export interface VerificationMail {
  to: string;
  code: string;
  nick: string;
}

export interface Mailer {
  sendVerificationCode(mail: VerificationMail): Promise<void>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Sends verification codes through a personal Gmail account (SMTP SSL 465 + App Password). */
export function createGmailMailer(user: string, pass: string, from?: string): Mailer {
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass: pass.replace(/\s+/g, '') },
  });
  const sender = from?.trim() || `Trash Manal <${user}>`;

  return {
    async sendVerificationCode({ to, code, nick }: VerificationMail): Promise<void> {
      const safeNick = escapeHtml(nick || 'игрок');
      await transport.sendMail({
        from: sender,
        to,
        subject: 'Trash Manal — код подтверждения почты',
        text: [
          `Привет, ${nick || 'игрок'}!`,
          '',
          `Код подтверждения Trash Manal: ${code}`,
          'Код действует 15 минут. Если вы не регистрировались, просто проигнорируйте письмо.',
        ].join('\n'),
        html: `
          <div style="background:#070a0f;padding:32px;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0">
            <div style="max-width:480px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:28px">
              <div style="font-size:12px;letter-spacing:2px;color:#38bdf8;font-weight:800;text-transform:uppercase">Trash Manal</div>
              <h1 style="margin:14px 0 6px;font-size:22px;color:#ffffff">Подтверждение почты</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#94a3b8">Привет, ${safeNick}! Введите этот код в игре, чтобы завершить регистрацию:</p>
              <div style="font-size:34px;font-weight:800;letter-spacing:10px;color:#38bdf8;background:#020617;border:1px solid #1e293b;border-radius:12px;text-align:center;padding:16px 8px">${code}</div>
              <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#64748b">Код действует 15 минут. Если вы не регистрировались в Trash Manal, просто проигнорируйте это письмо.</p>
            </div>
          </div>
        `,
      });
    },
  };
}
