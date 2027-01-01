const nodemailer = require('nodemailer');
const config = require('../config/config');
const logger = require('../config/logger');

const transport = nodemailer.createTransport({
  host: config.email.smtp.host,
  port: config.email.smtp.port,
  secure: config.email.smtp.secure,
  ...(config.email.smtp.auth && {
    auth: {
      user: config.email.smtp.auth.user,
      pass: config.email.smtp.auth.pass,
    },
  }),
});

/* istanbul ignore next */
if (config.env !== 'test' && config.email.smtp.host) {
  transport
    .verify()
    .then(() => logger.info('Connected to SMTP email server'))
    .catch((err) => logger.warn(`Unable to connect to SMTP email server: ${err.message}`));
}

const sendEmail = async ({ to, subject, text, html }) => {
  if (!config.email.smtp.host) {
    logger.warn(`[SMTP disabled] Skipping email to ${to} | Subject: ${subject}`);
    return null;
  }

  const msg = {
    from: config.email.from,
    to,
    subject,
    text,
    ...(html && { html }),
  };

  return transport.sendMail(msg);
};

const sendResetPasswordEmail = async (to, token) => {
  const subject = 'Reset Password - BridgeHub Spaces';
  const resetPasswordUrl = `${config.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

  const text = [
    'Halo,',
    '',
    'Kami menerima permintaan untuk mereset password akun BridgeHub Spaces Anda.',
    `Klik tautan berikut (berlaku ${config.jwt.resetPasswordExpirationMinutes} menit, sekali pakai):`,
    resetPasswordUrl,
    '',
    'Jika Anda tidak meminta reset password, abaikan email ini.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #111827;">
      <h2>Reset Password - BridgeHub Spaces</h2>
      <p>Kami menerima permintaan untuk mereset password akun Anda.</p>
      <p>Tautan ini berlaku selama <strong>${config.jwt.resetPasswordExpirationMinutes} menit</strong> dan hanya dapat digunakan satu kali.</p>
      <p style="margin: 24px 0;">
        <a href="${resetPasswordUrl}" style="background: #111827; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 8px; display: inline-block;">
          Reset Password
        </a>
      </p>
      <p style="font-size: 12px; color: #6b7280;">Jika Anda tidak meminta reset password, abaikan email ini.</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendBookingConfirmationEmail = async (to, { customerName, spaceName, startTime, endTime, totalPrice, reservationId }) => {
  const subject = `Booking Confirmed: ${spaceName} - BridgeHub Spaces`;
  const formattedPrice = Number(totalPrice).toLocaleString('id-ID');
  const text = [
    `Halo ${customerName},`,
    '',
    `Pembayaran Anda telah diterima dan reservasi Anda otomatis CONFIRMED.`,
    `Space: ${spaceName}`,
    `Mulai: ${new Date(startTime).toISOString()}`,
    `Selesai: ${new Date(endTime).toISOString()}`,
    `Total: Rp ${formattedPrice}`,
    `ID Reservasi: ${reservationId}`,
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #111827;">
      <h2>Reservasi Dikonfirmasi</h2>
      <p>Halo <strong>${customerName}</strong>, pembayaran Anda berhasil diverifikasi.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr><td style="padding: 6px 0; color: #6b7280;">Space</td><td style="padding: 6px 0; font-weight: bold;">${spaceName}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Mulai</td><td style="padding: 6px 0;">${new Date(startTime).toUTCString()}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Selesai</td><td style="padding: 6px 0;">${new Date(endTime).toUTCString()}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">Total Dibayar</td><td style="padding: 6px 0; font-weight: bold;">Rp ${formattedPrice}</td></tr>
        <tr><td style="padding: 6px 0; color: #6b7280;">ID Reservasi</td><td style="padding: 6px 0;">${reservationId}</td></tr>
      </table>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendSpaceApprovalEmail = async (to, { vendorName, spaceName, approvalStatus, rejectionReason }) => {
  const subject = `Space ${approvalStatus}: ${spaceName} - BridgeHub Spaces`;
  const text = [
    `Halo ${vendorName},`,
    '',
    `Status pengajuan space "${spaceName}" Anda telah diperbarui menjadi: ${approvalStatus}.`,
    rejectionReason ? `Alasan: ${rejectionReason}` : 'Space Anda kini tampil di katalog publik BridgeHub Spaces.',
  ].join('\n');

  return sendEmail({ to, subject, text });
};

module.exports = {
  transport,
  sendEmail,
  sendResetPasswordEmail,
  sendBookingConfirmationEmail,
  sendSpaceApprovalEmail,
};
