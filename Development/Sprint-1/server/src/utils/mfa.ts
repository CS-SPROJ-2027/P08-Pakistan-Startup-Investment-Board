/**
 * MFA for administrators (UC-022 precondition).
 * Uses the same 6-digit codes as Google or Microsoft Authenticator (TOTP).
 * The secret is stored encrypted in the database.
 */
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { encryptFile, decryptFile } from './fileSecurity';

// accept the code before and after the current one, in case the phone clock is a little off
authenticator.options = { window: 1 };

// MFA is on unless ADMIN_MFA=off is set in .env (only for demos)
export function isMfaRequired(role: string) {
  return role === 'admin' && process.env.ADMIN_MFA !== 'off';
}

export function createSecret() {
  return authenticator.generateSecret();
}

// QR code image (data URL) that the authenticator app scans
export function getQrCode(email: string, secret: string) {
  return QRCode.toDataURL(authenticator.keyuri(email, 'PSIB', secret));
}

export function isCodeCorrect(code: string, secret: string) {
  return /^\d{6}$/.test(code) && authenticator.check(code, secret);
}

// secret <-> "iv.tag.data" text for the database
export function encryptSecret(secret: string) {
  const { data, iv, authTag } = encryptFile(Buffer.from(secret));
  return [iv, authTag, data].map((part) => part.toString('base64')).join('.');
}

export function decryptSecret(stored: string) {
  const [iv, authTag, data] = stored.split('.').map((part) => Buffer.from(part, 'base64'));
  return decryptFile(data, iv, authTag).toString();
}
