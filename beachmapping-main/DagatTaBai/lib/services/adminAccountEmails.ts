import nodemailer from 'nodemailer';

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

export async function trySendAccountLifecycleEmail(options: {
  to: string;
  name: string;
  subject: string;
  heading: string;
  bodyLines: string[];
}): Promise<boolean> {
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

    const htmlParagraphs = options.bodyLines
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join('\n');

    await transporter.sendMail({
      from: `"${process.env.MAIL_FROM_NAME || 'Dagat Ta Bai'}" <${process.env.MAIL_FROM_ADDRESS || mailUser}>`,
      to: options.to,
      subject: options.subject,
      html: `<p>Hello ${escapeHtml(options.name)},</p>
        <h3>${escapeHtml(options.heading)}</h3>
        ${htmlParagraphs}
        <p>— Dagat Ta Bai Administration</p>`,
      text: `Hello ${options.name},\n\n${options.heading}\n\n${options.bodyLines.join('\n\n')}\n\n— Dagat Ta Bai Administration`,
    });
    return true;
  } catch (err) {
    console.warn('Non-fatal account lifecycle email error:', err);
    return false;
  }
}
