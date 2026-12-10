import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updateProfile,
  type ConfirmationResult,
  type User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export function toE164PhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  if (/^09\d{9}$/.test(cleaned)) {
    return `+63${cleaned.slice(1)}`;
  }
  if (/^639\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+639\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function getFirebasePhoneErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Phone verification is not enabled yet in Firebase Console. Enable Authentication → Sign-in method → Phone.';
    case 'auth/billing-not-enabled':
      return 'Live Firebase SMS requires the Blaze plan, or you can add Test Phone Numbers in Firebase Console → Authentication → Sign-in method → Phone.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not yet allowlisted under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid mobile number (e.g. 09171234567 or +639171234567).';
    case 'auth/missing-phone-number':
      return 'Please enter your mobile number first.';
    case 'auth/invalid-verification-code':
      return 'Invalid 6-digit SMS code. Please check the code and try again.';
    case 'auth/code-expired':
      return 'That SMS code has expired. Please request a new code.';
    case 'auth/too-many-requests':
      return 'Too many SMS verification attempts. Please wait a moment and try again.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Refresh the page and try again.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Unable to complete Firebase phone verification right now.';
  }
}

export function getFirebaseEmailAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-up is not enabled yet in Firebase Console. Enable Authentication → Sign-in method → Email/Password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in or verify your existing account.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'This email already has a Firebase account with a different password. Please sign in or reset your password.';
    case 'auth/too-many-requests':
      return 'Too many verification emails requested. Please wait a minute and check your inbox/spam folder.';
    case 'auth/network-request-failed':
      return 'Network error reaching Firebase. Please check your connection and try again.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Unable to send Firebase email verification right now.';
  }
}

export async function registerFirebaseUserAndSendVerification(
  email: string,
  password: string,
  fullName: string,
): Promise<{
  user: FirebaseUser;
  idToken: string;
  emailVerified: boolean;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  let firebaseUser: FirebaseUser;

  try {
    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    firebaseUser = credential.user;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/email-already-in-use') {
      const signInCred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      firebaseUser = signInCred.user;
    } else {
      throw err;
    }
  }

  if (fullName.trim() && firebaseUser.displayName !== fullName.trim()) {
    await updateProfile(firebaseUser, { displayName: fullName.trim() }).catch(() => undefined);
  }

  if (!firebaseUser.emailVerified) {
    await sendEmailVerification(firebaseUser);
  }

  const idToken = await firebaseUser.getIdToken(true);
  return {
    user: firebaseUser,
    idToken,
    emailVerified: firebaseUser.emailVerified,
  };
}

export async function signInFirebaseEmailUser(
  email: string,
  password: string,
): Promise<FirebaseUser> {
  const credential = await signInWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password,
  );
  return credential.user;
}

export async function resendFirebaseVerificationEmail(
  email?: string,
  password?: string,
): Promise<void> {
  let targetUser = auth.currentUser;
  if (!targetUser && email && password) {
    targetUser = await signInFirebaseEmailUser(email, password);
  }
  if (!targetUser) {
    throw new Error('Your verification session expired. Please sign in again to resend.');
  }
  await targetUser.reload();
  if (targetUser.emailVerified) {
    return;
  }
  await sendEmailVerification(targetUser);
}

export async function checkFirebaseEmailVerification(
  email?: string,
  password?: string,
): Promise<{ emailVerified: boolean; idToken: string | null }> {
  let targetUser = auth.currentUser;
  if (!targetUser && email && password) {
    targetUser = await signInFirebaseEmailUser(email, password);
  }
  if (!targetUser) {
    throw new Error('Please sign in with your email and password to confirm verification.');
  }
  await targetUser.reload();
  if (!targetUser.emailVerified) {
    return { emailVerified: false, idToken: null };
  }
  const idToken = await targetUser.getIdToken(true);
  return { emailVerified: true, idToken };
}

export async function sendFirebasePhoneOtp(
  rawPhoneNumber: string,
  containerElement: HTMLElement,
  previousVerifier?: RecaptchaVerifier | null,
): Promise<{
  confirmationResult: ConfirmationResult;
  verifier: RecaptchaVerifier;
  e164Phone: string;
}> {
  const e164Phone = toE164PhoneNumber(rawPhoneNumber);
  if (!e164Phone) {
    throw new Error('Enter a valid mobile number (e.g. 09171234567 or +639171234567).');
  }

  if (previousVerifier) {
    try {
      previousVerifier.clear();
    } catch {
      // Ignore cleanup errors on already-cleared verifiers.
    }
  }
  containerElement.innerHTML = '';

  const verifier = new RecaptchaVerifier(auth, containerElement, {
    size: 'invisible',
  });

  try {
    const confirmationResult = await signInWithPhoneNumber(auth, e164Phone, verifier);
    return { confirmationResult, verifier, e164Phone };
  } catch (err) {
    try {
      verifier.clear();
    } catch {
      // Ignore cleanup errors.
    }
    containerElement.innerHTML = '';
    throw err;
  }
}

export type { ConfirmationResult, RecaptchaVerifier };
