import nodemailer from 'nodemailer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character);
}

export async function sendAdminCreatedOwnerAccessEmail(
  name: string,
  email: string,
  pin: string
) {
  const mailUser = process.env.MAIL_USERNAME;
  const mailPass = process.env.MAIL_PASSWORD;
  if (!mailUser || !mailPass) {
    throw new Error('Email delivery is not configured for owner account setup.');
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || '').replace(/\/+$/, '');
  if (!siteUrl) throw new Error('The site URL is not configured for owner account setup.');
  const loginUrl = `${siteUrl}/owner/login`;
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: Number(process.env.MAIL_PORT) || 587,
    secure: false,
    auth: { user: mailUser, pass: mailPass },
  });
  await transporter.sendMail({
    from: `"${process.env.MAIL_FROM_NAME || 'Dagat Ta Bai'}" <${process.env.MAIL_FROM_ADDRESS || mailUser}>`,
    to: email,
    subject: 'Your Dagat Ta Bai Beach Owner Account',
    html: `<p>Hello ${escapeHtml(name)},</p>
      <p>An administrator created a Beach Owner account for you.</p>
      <p>Your temporary PIN is <strong>${escapeHtml(pin)}</strong>. Sign in and create a new PIN when prompted.</p>
      <p><a href="${escapeHtml(loginUrl)}">Open the Beach Owner Portal</a></p>`,
    text: `Hello ${name},\n\nAn administrator created a Beach Owner account for you. Your temporary PIN is ${pin}. Sign in at ${loginUrl} and create a new PIN when prompted.`,
  });
}

export interface AccountLifecycleEmailOptions {
  to: string;
  name: string;
  subject: string;
  heading: string;
  bodyLines: string[];
  tone?: 'danger' | 'success' | 'info';
  reasonType?: string | null;
  reason?: string | null;
  durationText?: string | null;
}

export async function trySendAccountLifecycleEmail(
  options: AccountLifecycleEmailOptions
): Promise<boolean> {
  const mailUser = process.env.MAIL_USERNAME;
  const mailPass = process.env.MAIL_PASSWORD;
  if (!mailUser || !mailPass || !options.to) {
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.MAIL_HOST || 'smtp.gmail.com',
      port: Number(process.env.MAIL_PORT) || 587,
      secure: false,
      auth: { user: mailUser, pass: mailPass },
    });

    const headingColor =
      options.tone === 'danger'
        ? '#b42318'
        : options.tone === 'success'
          ? '#007a4d'
          : '#173f65';

    const bannerPath = join(process.cwd(), 'public', 'banner.png');
    const hasBanner = existsSync(bannerPath);

    const htmlParagraphs = options.bodyLines
      .map(
        (line) =>
          `<p style="margin: 0 0 14px; color: #173f65; font-size: 13px; line-height: 1.6;">${escapeHtml(line)}</p>`
      )
      .join('\n');

    const detailsBlock =
      options.reasonType || options.reason || options.durationText
        ? `
          <div style="margin: 18px 0; padding: 14px 16px; border: 1px solid ${options.tone === 'danger' ? '#f3c6c3' : '#d6e4ee'}; background-color: ${options.tone === 'danger' ? '#fff5f5' : '#f7fafc'}; border-radius: 8px;">
            ${options.reasonType ? `<p style="margin: 0 0 6px; color: ${headingColor}; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase;">${escapeHtml(options.reasonType)}</p>` : ''}
            ${options.reason ? `<p style="margin: 0 0 ${options.durationText ? '8px' : '0'}; color: ${options.tone === 'danger' ? '#8f211a' : '#173f65'}; font-size: 13px; line-height: 1.6;">${escapeHtml(options.reason)}</p>` : ''}
            ${options.durationText ? `<p style="margin: 0; color: #405b73; font-size: 12px; line-height: 1.5;"><strong>Duration:</strong> ${escapeHtml(options.durationText)}</p>` : ''}
          </div>
        `
        : '';

    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(options.heading)}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #ffffff; font-family: Arial, Helvetica, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff;">
      <tr>
        <td align="center" style="padding: 0 12px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 600px; border-collapse: collapse;">
            ${hasBanner ? `<tr><td><img src="cid:dagat-ta-bai-banner" width="600" height="161" alt="Dagat Ta Bai logo above beach waves" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0;"></td></tr>` : ''}
            <tr>
              <td role="main" style="padding: 22px 28px 30px; color: #173f65;">
                <h1 style="margin: 0 0 22px; color: ${headingColor}; font-size: 15px; font-weight: 600; letter-spacing: 2px; line-height: 1.4; text-align: center; text-transform: uppercase;">${escapeHtml(options.heading)}</h1>
                <p style="margin: 0 0 14px; color: #173f65; font-size: 13px; line-height: 1.6;">Hi ${escapeHtml(options.name)},</p>
                ${htmlParagraphs}
                ${detailsBlock}
                <p style="margin: 28px 0 6px; color: #173f65; font-size: 14px; font-style: italic; line-height: 1.6; text-align: center;">The Dagat Ta Bai Team</p>
                <p style="margin: 0; color: #405b73; font-size: 11px; line-height: 1.6; text-align: center;">Questions? <a href="mailto:contact.dagattabai@gmail.com" style="color: #17618d;">contact.dagattabai@gmail.com</a></p>
              </td>
            </tr>
            <tr>
              <td role="contentinfo" style="padding: 14px 24px; background-color: #173f65; color: #ffffff; font-size: 11px; line-height: 1.6; text-align: center;">
                Automatic message. Please do not reply.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const textParts = [
      `Hi ${options.name},`,
      options.heading,
      ...options.bodyLines,
    ];
    if (options.reasonType) textParts.push(`Category: ${options.reasonType}`);
    if (options.reason) textParts.push(`Reason: ${options.reason}`);
    if (options.durationText) textParts.push(`Duration: ${options.durationText}`);
    textParts.push('Questions? contact.dagattabai@gmail.com', '— The Dagat Ta Bai Team');

    await transporter.sendMail({
      from: `"${process.env.MAIL_FROM_NAME || 'Dagat Ta Bai'}" <${process.env.MAIL_FROM_ADDRESS || mailUser}>`,
      to: options.to,
      subject: options.subject,
      html,
      text: textParts.join('\n\n'),
      ...(hasBanner
        ? {
            attachments: [
              {
                filename: 'banner.png',
                path: bannerPath,
                cid: 'dagat-ta-bai-banner',
              },
            ],
          }
        : {}),
    });
    return true;
  } catch (err) {
    console.warn('Non-fatal account lifecycle email error:', err);
    return false;
  }
}
