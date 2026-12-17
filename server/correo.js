import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';

const OUTBOX_DIR = path.resolve(process.cwd(), 'data', 'correos_salida');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function buildTransporter() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: String(process.env.SMTP_USER || '').trim(),
      pass: String(process.env.SMTP_PASS || '').trim()
    },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });
}

export async function sendPasswordRecoveryEmail({ to, fullName, resetUrl, expiresMinutes = 30 }) {
  const subject = 'Recuperación de contraseña – Sistema de Gestión Documental (Colegio Los Samanes)';
  const safeName = escapeHtml(fullName || 'usuario');
  const safeUrl = escapeHtml(resetUrl);

  const text = [
    `Hola ${fullName || 'usuario'},`,
    '',
    'Recibimos una solicitud para restablecer la contraseña de su cuenta en el',
    'Sistema Centralizado de Gestión Documental del Colegio Los Samanes.',
    '',
    'Para establecer una nueva contraseña, abra el siguiente enlace seguro de un solo uso:',
    resetUrl,
    '',
    `Este enlace expirará en ${expiresMinutes} minutos y solo puede utilizarse una vez.`,
    'Si usted no realizó esta solicitud, puede ignorar este mensaje; su contraseña actual seguirá protegida.',
    '',
    'Área de Archivo – Colegio Los Samanes'
  ].join('\n');

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background:#f6f8f6; padding:28px 16px; color:#24352b;">
      <div style="max-width:540px; margin:0 auto; background:#ffffff; border:1px solid #dce7df; border-radius:14px; overflow:hidden;">
        <div style="height:4px; background:linear-gradient(90deg, #27834b 0%, #3d9b62 60%, #86ba45 100%);"></div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 6px; font-size:12px; font-weight:700; color:#27834b; text-transform:uppercase; letter-spacing:0.05em;">
            Colegio Los Samanes • Área de Archivo
          </p>
          <h2 style="margin:0 0 14px; font-size:20px; color:#1b432b;">
            Recuperación de contraseña
          </h2>
          <p style="margin:0 0 12px; font-size:14px; line-height:1.6;">
            Hola <strong>${safeName}</strong>,
          </p>
          <p style="margin:0 0 18px; font-size:14px; line-height:1.6; color:#3d4f44;">
            Recibimos una solicitud para restablecer la contraseña de su cuenta en el
            <strong>Sistema Centralizado de Gestión Documental</strong>. Haga clic en el botón para establecer una nueva contraseña:
          </p>
          <div style="text-align:center; margin:24px 0;">
            <a href="${safeUrl}" style="display:inline-block; background:#27834b; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:12px 24px; border-radius:9px;">
              Restablecer mi contraseña
            </a>
          </div>
          <p style="margin:0 0 10px; font-size:12.5px; color:#68756d; line-height:1.5;">
            Si el botón no funciona, copie y pegue este enlace en su navegador:
          </p>
          <p style="margin:0 0 18px; font-size:12px; word-break:break-all; background:#f4f8f4; border:1px solid #dce7df; padding:10px 12px; border-radius:8px; color:#1c5a34;">
            ${safeUrl}
          </p>
          <p style="margin:0; font-size:12px; color:#68756d; line-height:1.5; border-top:1px solid #eaf0ec; padding-top:14px;">
            Este enlace temporal expirará en <strong>${expiresMinutes} minutos</strong> y solo puede utilizarse una vez.
            Si usted no solicitó este cambio, ignore este correo; su contraseña actual permanecerá segura.
          </p>
        </div>
      </div>
    </div>
  `;

  if (isSmtpConfigured()) {
    const transporter = buildTransporter();
    const fromAddr = String(process.env.SMTP_FROM || process.env.SMTP_USER).trim();
    const info = await transporter.sendMail({
      from: `"Área de Archivo – Colegio Los Samanes" <${fromAddr}>`,
      to,
      subject,
      text,
      html
    });
    return { delivered: true, transport: 'smtp', messageId: info.messageId };
  }

  // Modo local sin SMTP configurado: guarda el correo saliente (sin contraseñas) en data/correos_salida/
  fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeRecipient = String(to).replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = path.join(OUTBOX_DIR, `recuperacion_${stamp}_${safeRecipient}.txt`);
  fs.writeFileSync(
    filePath,
    `PARA: ${to}\nASUNTO: ${subject}\nFECHA: ${new Date().toISOString()}\n\n${text}\n`,
    'utf8'
  );

  return { delivered: true, transport: 'local_outbox', outboxFile: filePath };
}
