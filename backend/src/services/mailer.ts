import nodemailer from 'nodemailer';

interface SendEmailInput {
  from: string;
  to: string;
  subject: string;
  html: string;
  smtp: { host: string; port: number; user: string; pass: string };
  attachments?: { filename: string; contentType: string; dataBase64: string }[];
}

/**
 * Sends via Ethereal (fake SMTP for testing). Each Sender row stores its own
 * Ethereal credentials, so different senders really do send through
 * different SMTP "accounts", as required.
 */
export async function sendEmail({ from, to, subject, html, smtp, attachments }: SendEmailInput) {
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: false,
    auth: { user: smtp.user, pass: smtp.pass },
  });

  const info = await transporter.sendMail({
    from,
    to,
    subject,
    html,
    attachments: attachments?.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.dataBase64, 'base64'),
      contentType: a.contentType,
    })),
  });

  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info) || undefined,
  };
}
