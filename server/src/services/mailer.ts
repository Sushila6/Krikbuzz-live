import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

export const mailEnabled = () => Boolean(process.env.SMTP_HOST);

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = implicit TLS, 587/2525 = STARTTLS
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
  }
  return transporter;
}

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "Krikbuzz Live <no-reply@krikbuzz.local>";
  await getTransporter().sendMail({
    from,
    to,
    subject: `Your Krikbuzz Live code: ${code}`,
    text: `Your Krikbuzz Live sign-in code is ${code}.\nIt expires in 10 minutes. If you did not ask for it, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px">
      <h2 style="color:#0a8f4e;margin:0 0 8px">Krikbuzz Live</h2>
      <p>Your sign-in code is</p>
      <p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:8px 0">${code}</p>
      <p style="color:#555">It expires in 10 minutes. If you did not ask for it, you can ignore this email.</p>
    </div>`,
  });
}