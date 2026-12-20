import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { persistence } from '../infrastructure/database.ts';
import { ServiceError } from './authService.ts';

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

/** Brevo HTTP API (works on Render free, which blocks SMTP ports). */
function getBrevoConfig() {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const direct = (process.env.MAIL_FROM_EMAIL || '').trim();
  const smtpFrom = (process.env.SMTP_FROM || '').trim();
  const match = smtpFrom.match(/<([^>]+)>/);
  const senderEmail = direct || (match ? match[1] : smtpFrom).trim();
  if (apiKey && senderEmail) {
    return { apiKey, senderEmail };
  }
  return null;
}

/** SMTP (works on localhost / paid hosts). */
function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const from = (process.env.SMTP_FROM || user || '').trim();

  if (host && user && pass) {
    return { host, port, secure, user, pass, from };
  }
  if (!host && process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    return {
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: process.env.GMAIL_USER.trim(),
      pass: process.env.GMAIL_APP_PASSWORD.trim(),
      from: (process.env.SMTP_FROM || process.env.GMAIL_USER).trim(),
    };
  }
  return null;
}

function hashOtpCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

function verifyOtpHash(code: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(code, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const emailOtpService = {
  isConfigured(): boolean {
    return Boolean(getBrevoConfig() || getSmtpConfig());
  },

  async sendOtp(
    email: string,
    fullName?: string,
  ): Promise<{ challengeId: string; expiresAt: string }> {
    const brevo = getBrevoConfig();
    const smtp = brevo ? null : getSmtpConfig();
    if (!brevo && !smtp) {
      throw new ServiceError(
        503,
        '6-digit email code delivery is not configured on the server yet (add BREVO_API_KEY and MAIL_FROM_EMAIL, or SMTP_HOST, SMTP_USER, SMTP_PASS). You can still verify using the Firebase link sent to your inbox.',
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const code = String(crypto.randomInt(100000, 1000000)); // always 6 digits
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtpCode(code, salt);
    const challengeId = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + OTP_TTL_MS).toISOString();

    await persistence.createEmailOtpChallenge({
      challengeId,
      email: normalizedEmail,
      otpHash,
      salt,
      attempts: 0,
      expiresAt,
      consumedAt: null,
      createdAt,
    });

    const greetingName = (fullName || '').trim() || 'Commuter';
    const safeGreetingHtml = escapeHtml(greetingName);
    const subject = 'Your e-TODA Bulan 6-Digit Verification Code';
    const text = `Hello ${greetingName},\n\nYour 6-digit e-TODA Bulan email verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.`;
    const html = `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #18181b;">
            <h2 style="color: #7f1d1d; margin-bottom: 8px;">e-TODA Bulan Email Verification</h2>
            <p style="font-size: 14px; line-height: 1.5;">Hello ${safeGreetingHtml},</p>
            <p style="font-size: 14px; line-height: 1.5;">Enter this 6-digit verification code to continue:</p>
            <div style="margin: 20px 0; padding: 14px 20px; background: #f4f4f5; border-radius: 10px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 8px; font-family: monospace; color: #18181b;">
              ${code}
            </div>
            <p style="font-size: 12px; color: #52525b;">This code expires in 10 minutes.</p>
          </div>
        `;

    try {
      if (brevo) {
        const response = await fetch(BREVO_ENDPOINT, {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            'api-key': brevo.apiKey,
          },
          body: JSON.stringify({
            sender: { name: 'e-TODA Bulan', email: brevo.senderEmail },
            to: [{ email: normalizedEmail, name: greetingName }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          console.error(`Brevo API error ${response.status}:`, detail);
          throw new Error(`Email service responded with status ${response.status}`);
        }
      } else if (smtp) {
        const transporter = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: {
            user: smtp.user,
            pass: smtp.pass,
          },
        });
        await transporter.sendMail({
          from: `"e-TODA Bulan" <${smtp.from}>`,
          to: normalizedEmail,
          subject,
          text,
          html,
        });
      }
    } catch (err) {
      await persistence.deleteEmailOtpChallenge(challengeId).catch(() => undefined);
      throw new ServiceError(
        502,
        err instanceof Error
          ? `Unable to send 6-digit verification email: ${err.message}`
          : 'Unable to send 6-digit verification email right now.',
      );
    }

    return { challengeId, expiresAt };
  },

  async verifyOtp(input: {
    email: string;
    code: string;
    challengeId?: string;
  }): Promise<{ verified: true }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanedCode = input.code.trim();

    if (!/^\d{6}$/.test(cleanedCode)) {
      throw new ServiceError(
        400,
        'Please enter a valid 6-digit verification code.',
        { otpCode: 'Enter the 6-digit numeric code.' },
      );
    }

    const challenge = input.challengeId
      ? await persistence.findEmailOtpChallengeByChallengeId(input.challengeId)
      : await persistence.findLatestEmailOtpChallengeByEmail(normalizedEmail);

    if (!challenge || challenge.email.trim().toLowerCase() !== normalizedEmail) {
      throw new ServiceError(
        400,
        'No active 6-digit code was found for this email. Click "Send 6-Digit Code" or verify via the email link.',
        { otpCode: 'Request a 6-digit code first.' },
      );
    }

    if (challenge.consumedAt) {
      throw new ServiceError(
        400,
        'This 6-digit verification code has already been used. Please request a new code.',
      );
    }

    if (Date.now() > new Date(challenge.expiresAt).getTime()) {
      throw new ServiceError(
        400,
        'That 6-digit code has expired. Please request a new code.',
        { otpCode: 'Code expired.' },
      );
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw new ServiceError(
        429,
        'Too many incorrect attempts for this code. Please request a new 6-digit code.',
      );
    }

    const nextAttempts = challenge.attempts + 1;
    await persistence.incrementEmailOtpAttempts(challenge.challengeId, nextAttempts);

    if (!verifyOtpHash(cleanedCode, challenge.salt, challenge.otpHash)) {
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
      throw new ServiceError(
        400,
        remaining > 0
          ? `Incorrect 6-digit code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Incorrect 6-digit code. Maximum attempts reached; please request a new code.',
        { otpCode: 'Incorrect verification code.' },
      );
    }

    await persistence.consumeEmailOtpChallenge(
      challenge.challengeId,
      new Date().toISOString(),
    );

    return { verified: true };
  },
};
