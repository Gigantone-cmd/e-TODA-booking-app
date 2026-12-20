import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { ApiClientError, api } from '../../api/client';
import {
  auth,
  checkFirebaseEmailVerification,
  getFirebaseEmailAuthErrorMessage,
  registerFirebaseUserAndSendVerification,
  resendFirebaseVerificationEmail,
  signInFirebaseEmailUser,
} from '../../lib/firebase';
import type { AuthSession, UserRole } from '../../types/etoda';
import { BulanMapPanel } from '../common/BulanMapPanel';
import { ThemeToggleButton } from '../common/ThemeToggleButton';
import sorsuCampusHero4k from '../../assets/images/sorsu_campus_4k_uhd.jpg';

interface LandingAuthViewProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function LandingAuthView({ onAuthenticated }: LandingAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('STUDENT');
  const [studentNumber, setStudentNumber] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [dispatcherCode, setDispatcherCode] = useState('');
  const [assignedTerminal, setAssignedTerminal] = useState(
    'SorSU Bulan Main Gate Terminal',
  );
  const [contactNumber, setContactNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
<<<<<<< HEAD
  const [loginOtpMode, setLoginOtpMode] = useState(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      if (mode === 'login') {
        const session = await api.login({ email, password });
<<<<<<< HEAD
        if (session.loginAllowed === false) {
          setLoginOtpMode(true);
          setPendingVerificationEmail(session.user.email);
          setOtpCode('');
          setOtpChallengeId(session.otpChallengeId || null);
          setVerificationNotice(
            session.message || 'Enter the 6-digit code sent to your email.',
          );
          setOtpCooldown(60);
          return;
        }
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
        onAuthenticated(session);
        return;
      }

      const payload = {
        fullName,
        email,
        password,
        role,
        studentNumber: role === 'STUDENT' ? studentNumber : undefined,
        pickupAddress: role === 'STUDENT' ? pickupAddress : undefined,
        licenseNumber: role === 'DRIVER' ? licenseNumber : undefined,
        dispatcherCode: role === 'DISPATCHER' ? dispatcherCode : undefined,
        assignedTerminal: role === 'DISPATCHER' ? assignedTerminal : undefined,
        contactNumber: role === 'DISPATCHER' ? contactNumber : undefined,
      };

      await api.validateRegistration(payload);
      const fbResult = await registerFirebaseUserAndSendVerification(
        email,
        password,
        fullName,
      );
      const session = await api.register(payload, fbResult.idToken);

      if (session.loginAllowed === false) {
<<<<<<< HEAD
        setLoginOtpMode(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
        setPendingVerificationEmail(session.user.email);
        setOtpCode('');
        setOtpChallengeId(session.otpChallengeId || null);
        setVerificationNotice(
          session.message ||
            `Enter the 6-digit verification code or click the link sent to ${session.user.email} to activate your account.`,
        );
        setResendCooldown(60);
        if (session.otpChallengeId) {
          setOtpCooldown(60);
        }
        return;
      }

      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.verificationRequired && err.email) {
          await signInFirebaseEmailUser(err.email, password).catch(() => undefined);
<<<<<<< HEAD
          setLoginOtpMode(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
          setPendingVerificationEmail(err.email);
          setOtpCode('');
          setOtpChallengeId(null);
          setFieldErrors({});
          setVerificationNotice(
            `Please verify ${err.email} by entering your 6-digit code below (click "Send 6-Digit Code" if needed) or clicking the verification link in your inbox.`,
          );
          setError(null);
        } else {
          setError(err.message);
          setFieldErrors(err.fieldErrors || {});
        }
      } else if (err && typeof err === 'object' && 'code' in err) {
        setError(getFirebaseEmailAuthErrorMessage(err));
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Unable to reach server. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckEmailVerification() {
    if (!pendingVerificationEmail) return;
    setError(null);
    setVerifyingEmail(true);
    try {
      const result = await checkFirebaseEmailVerification(
        pendingVerificationEmail,
        password,
      );
      if (!result.emailVerified || !result.idToken) {
        setError(
          `Your email (${pendingVerificationEmail}) is not verified yet. Please click the verification link in your inbox or spam folder, then try again.`,
        );
        return;
      }
      const session = await api.verifyFirebaseEmail(result.idToken);
      setPendingVerificationEmail(null);
      setVerificationNotice(null);
<<<<<<< HEAD
      setLoginOtpMode(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err && typeof err === 'object' && 'code' in err) {
        setError(getFirebaseEmailAuthErrorMessage(err));
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Unable to check email verification right now.');
      }
    } finally {
      setVerifyingEmail(false);
    }
  }

  async function handleResendVerificationEmail() {
    if (!pendingVerificationEmail || resendCooldown > 0) return;
    setError(null);
    setResendingEmail(true);
    try {
      await resendFirebaseVerificationEmail(pendingVerificationEmail, password);
      setVerificationNotice(
        `A new verification email was sent to ${pendingVerificationEmail}. Please check your inbox and spam folder.`,
      );
      setResendCooldown(60);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        setError(getFirebaseEmailAuthErrorMessage(err));
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Unable to resend verification email right now.');
      }
    } finally {
      setResendingEmail(false);
    }
  }

  async function handleVerifyOtpCode(e: FormEvent) {
    e.preventDefault();
    if (!pendingVerificationEmail) return;
    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      setFieldErrors({ otpCode: 'Enter a 6-digit numeric code.' });
      return;
    }

    setError(null);
    setFieldErrors({});
    setVerifyingOtp(true);
    try {
      const session = await api.verifyEmailOtp({
        email: pendingVerificationEmail,
        code: cleanCode,
        challengeId: otpChallengeId || undefined,
      });
      setPendingVerificationEmail(null);
      setVerificationNotice(null);
      setOtpCode('');
      setOtpChallengeId(null);
<<<<<<< HEAD
      setLoginOtpMode(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Unable to verify 6-digit code right now.');
      }
    } finally {
      setVerifyingOtp(false);
    }
  }

  async function handleSendOtpCode() {
    if (!pendingVerificationEmail || otpCooldown > 0) return;
    setError(null);
    setFieldErrors({});
    setSendingOtp(true);
    try {
      const result = await api.sendEmailOtp(pendingVerificationEmail);
      setOtpChallengeId(result.challengeId);
      setOtpCode('');
      setOtpCooldown(60);
      setVerificationNotice(
        `A 6-digit verification code was sent to ${pendingVerificationEmail}. Check your inbox or spam folder and enter it below.`,
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Unable to send 6-digit code right now.');
      }
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleBackFromVerification() {
    await signOut(auth).catch(() => undefined);
    setPendingVerificationEmail(null);
    setVerificationNotice(null);
    setOtpCode('');
    setOtpChallengeId(null);
    setOtpCooldown(0);
<<<<<<< HEAD
    setLoginOtpMode(false);
=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
    setFieldErrors({});
    setError(null);
    setMode('login');
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-x-hidden">
      <header className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/ssu-logo_770acbe2.webp"
              alt="Sorsogon State University seal"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain shrink-0"
            />
            <span>e-TODA Bulan</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <a
              href="#about-us"
              className="hover:text-ssu-maroon-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About Us
            </a>
            <a
              href="#bulan-map"
              className="hover:text-ssu-maroon-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Bulan Map
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton compactOnMobile />
            <a
              href="#auth-panel"
              onClick={() => setMode('login')}
              className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </a>
          </div>
        </div>
      </header>

      <section id="top" className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-stretch">
            <div className="lg:col-span-7 relative overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-900 shadow-md min-h-[260px] sm:min-h-[360px] lg:min-h-[440px] flex flex-col justify-start p-5 sm:p-8">
              <img
                src={sorsuCampusHero4k}
                alt="Sorsogon State University – Bulan Campus main entrance gate in 4K HD"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-zinc-950/80 via-zinc-950/25 to-transparent"
              />
              <div className="relative z-10 max-w-2xl">
                <p className="text-xs font-semibold text-ssu-gold-300 tracking-wide drop-shadow-sm">
                  Sorsogon State University – Bulan Campus · Zone 8, Bulan, Sorsogon
                </p>
                <h1
                  className="mt-2 sm:mt-2.5 text-xl sm:text-3xl lg:text-[36px] font-bold tracking-tight text-white leading-[1.15] drop-shadow-sm"
                  style={{ textWrap: 'balance' }}
                >
                  Advance tricycle booking and dispatch coordination for SorSU – Bulan Campus
                </h1>
              </div>
            </div>

            <div id="auth-panel" className="lg:col-span-5 flex">
              <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-sm rounded-2xl p-5 sm:p-8 flex flex-col justify-between">
                {pendingVerificationEmail ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 flex items-center justify-center text-ssu-maroon-700 dark:text-rose-300 shrink-0">
                        <Mail className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
<<<<<<< HEAD
                          {loginOtpMode ? 'Enter Your Login Code' : 'Verify Your Email Address'}
=======
                          Verify Your Email Address
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          Account:{' '}
                          <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                            {pendingVerificationEmail}
                          </span>
                        </p>
                      </div>
                    </div>

                    {verificationNotice && (
                      <div
                        role="status"
                        className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg leading-relaxed"
                      >
                        {verificationNotice}
                      </div>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg leading-relaxed"
                      >
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleVerifyOtpCode} className="space-y-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                      <div>
                        <label
                          htmlFor="email-otp-code"
                          className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                        >
<<<<<<< HEAD
                          {loginOtpMode
                            ? 'Enter 6-Digit Login Code'
                            : 'Enter 6-Digit Verification Code'}
                        </label>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2">
                          {loginOtpMode
                            ? 'Type the 6-digit code sent to your email address to finish signing in.'
                            : 'Type the 6-digit code sent to your email address to verify immediately.'}
=======
                          Enter 6-Digit Verification Code
                        </label>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2">
                          Type the 6-digit code sent to your email address to verify immediately.
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
                        </p>
                        <input
                          id="email-otp-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setOtpCode(digitsOnly);
                            if (fieldErrors.otpCode) {
                              setFieldErrors((prev) => ({ ...prev, otpCode: '' }));
                            }
                          }}
                          placeholder="000000"
                          className="w-full px-3 py-2.5 text-center text-lg font-mono font-bold tracking-[0.35em] tabular-nums bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                        />
                        {fieldErrors.otpCode && (
                          <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                            {fieldErrors.otpCode}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <button
                          type="submit"
                          disabled={
                            verifyingOtp ||
                            sendingOtp ||
                            verifyingEmail ||
                            resendingEmail ||
                            otpCode.length !== 6
                          }
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <KeyRound className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {verifyingOtp ? 'Verifying Code...' : 'Verify 6-Digit Code'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={sendingOtp || verifyingOtp || otpCooldown > 0}
                          onClick={handleSendOtpCode}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors disabled:opacity-60 tabular-nums"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {sendingOtp
                              ? 'Sending 6-Digit Code...'
                              : otpCooldown > 0
                              ? `Resend 6-Digit Code (${otpCooldown}s)`
                              : otpChallengeId
                              ? 'Resend 6-Digit Code'
                              : 'Send 6-Digit Code to Email'}
                          </span>
                        </button>
                      </div>
                    </form>

<<<<<<< HEAD
                    {!loginOtpMode && (
                      <>
                        <div className="relative flex items-center py-0.5">
                          <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                          <span className="shrink mx-3 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                            or verify via inbox link
                          </span>
                          <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                        </div>

                        <div className="space-y-2">
                          <button
                            type="button"
                            disabled={verifyingEmail || resendingEmail || verifyingOtp}
                            onClick={handleCheckEmailVerification}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            <span>
                              {verifyingEmail
                                ? 'Checking Verification...'
                                : "I've Clicked the Email Link — Continue"}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={resendingEmail || verifyingEmail || resendCooldown > 0}
                            onClick={handleResendVerificationEmail}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors disabled:opacity-60 tabular-nums"
                          >
                            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {resendingEmail
                                ? 'Sending Verification Link...'
                                : resendCooldown > 0
                                ? `Resend Inbox Link (${resendCooldown}s)`
                                : 'Resend Inbox Verification Link'}
                            </span>
                          </button>
                        </div>
                      </>
                    )}
=======
                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                      <span className="shrink mx-3 text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                        or verify via inbox link
                      </span>
                      <div className="flex-grow border-t border-zinc-200 dark:border-zinc-800" />
                    </div>
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2

                    <div className="space-y-2">
                      <button
                        type="button"
<<<<<<< HEAD
=======
                        disabled={verifyingEmail || resendingEmail || verifyingOtp}
                        onClick={handleCheckEmailVerification}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span>
                          {verifyingEmail
                            ? 'Checking Verification...'
                            : "I've Clicked the Email Link — Continue"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={resendingEmail || verifyingEmail || resendCooldown > 0}
                        onClick={handleResendVerificationEmail}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors disabled:opacity-60 tabular-nums"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {resendingEmail
                            ? 'Sending Verification Link...'
                            : resendCooldown > 0
                            ? `Resend Inbox Link (${resendCooldown}s)`
                            : 'Resend Inbox Verification Link'}
                        </span>
                      </button>

                      <button
                        type="button"
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
                        disabled={verifyingEmail || resendingEmail || verifyingOtp || sendingOtp}
                        onClick={handleBackFromVerification}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
<<<<<<< HEAD
                        <span>
                          {loginOtpMode
                            ? 'Back to Sign In'
                            : 'Use a Different Email / Back to Sign In'}
                        </span>
=======
                        <span>Use a Different Email / Back to Sign In</span>
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
                      </button>
                    </div>
                  </div>
                ) : (
                <div>
                  <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg mb-6">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError(null);
                        setFieldErrors({});
                      }}
                      className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mode === 'login'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                        setFieldErrors({});
                      }}
                      className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mode === 'register'
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    {mode === 'login' ? 'Sign in to e-TODA' : 'Create Account'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {mode === 'login'
                      ? 'Sign in with your Student Commuter, Tricycle Driver, or TODA Dispatcher credentials.'
                      : 'Register a Student Commuter, Tricycle Driver, or TODA Dispatcher account. A verification email will be sent to your email address.'}
                  </p>

                  {error && (
                    <div
                      role="alert"
                      className="mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                        {mode === 'register' && (
                          <>
                            <div>
                              <label className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
                                Account Role
                              </label>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRole('STUDENT');
                                    setFieldErrors({});
                                    setError(null);
                                  }}
                                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                                    role === 'STUDENT'
                                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200'
                                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  Student Commuter
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRole('DRIVER');
                                    setFieldErrors({});
                                    setError(null);
                                  }}
                                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                                    role === 'DRIVER'
                                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200'
                                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  Tricycle Driver
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRole('DISPATCHER');
                                    setFieldErrors({});
                                    setError(null);
                                  }}
                                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                                    role === 'DISPATCHER'
                                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200'
                                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  TODA Dispatcher
                                </button>
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor="reg-fullname"
                                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                              >
                                Full Name
                              </label>
                              <input
                                id="reg-fullname"
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="e.g. Niño Gigantone"
                                className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                              />
                              {fieldErrors.fullName && (
                                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                  {fieldErrors.fullName}
                                </p>
                              )}
                            </div>
                          </>
                        )}

                        <div>
                          <label
                            htmlFor="auth-email"
                            className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                          >
                            Email Address
                          </label>
                          <input
                            id="auth-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@sorsu-etoda.ph"
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                          />
                          {fieldErrors.email && (
                            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                              {fieldErrors.email}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="auth-password"
                            className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                          >
                            Password
                          </label>
                          <input
                            id="auth-password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                          />
                          {fieldErrors.password && (
                            <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                              {fieldErrors.password}
                            </p>
                          )}
                        </div>

                        {mode === 'register' && role === 'STUDENT' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label
                                htmlFor="reg-student-no"
                                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                              >
                                Student Number
                              </label>
                              <input
                                id="reg-student-no"
                                type="text"
                                value={studentNumber}
                                onChange={(e) => setStudentNumber(e.target.value)}
                                placeholder="2024-0102-B"
                                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                              />
                              {fieldErrors.studentNumber && (
                                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                  {fieldErrors.studentNumber}
                                </p>
                              )}
                            </div>
                            <div>
                              <label
                                htmlFor="reg-pickup"
                                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                              >
                                Default Pickup Address
                              </label>
                              <input
                                id="reg-pickup"
                                type="text"
                                value={pickupAddress}
                                onChange={(e) => setPickupAddress(e.target.value)}
                                placeholder="Zone 8, Bulan"
                                className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                              />
                              {fieldErrors.pickupAddress && (
                                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                  {fieldErrors.pickupAddress}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {mode === 'register' && role === 'DISPATCHER' && (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor="reg-dispatcher-code"
                                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                                >
                                  Dispatcher / TODA ID
                                </label>
                                <input
                                  id="reg-dispatcher-code"
                                  type="text"
                                  value={dispatcherCode}
                                  onChange={(e) => setDispatcherCode(e.target.value)}
                                  placeholder="DISP-2026-01"
                                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                                />
                                {fieldErrors.dispatcherCode && (
                                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                    {fieldErrors.dispatcherCode}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label
                                  htmlFor="reg-dispatcher-contact"
                                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                                >
                                  Contact Number
                                </label>
                                <input
                                  id="reg-dispatcher-contact"
                                  type="tel"
                                  value={contactNumber}
                                  onChange={(e) => setContactNumber(e.target.value)}
                                  placeholder="09171234567"
                                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                                />
                                {fieldErrors.contactNumber && (
                                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                    {fieldErrors.contactNumber}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div>
                              <label
                                htmlFor="reg-dispatcher-terminal"
                                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                              >
                                Assigned TODA Terminal / Station
                              </label>
                              <input
                                id="reg-dispatcher-terminal"
                                type="text"
                                value={assignedTerminal}
                                onChange={(e) => setAssignedTerminal(e.target.value)}
                                placeholder="SorSU Bulan Main Gate Terminal"
                                className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                              />
                              {fieldErrors.assignedTerminal && (
                                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                  {fieldErrors.assignedTerminal}
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {mode === 'register' && role === 'DRIVER' && (
                          <div>
                            <label
                              htmlFor="reg-license"
                              className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                            >
                              Driver License Number
                            </label>
                            <input
                              id="reg-license"
                              type="text"
                              value={licenseNumber}
                              onChange={(e) => setLicenseNumber(e.target.value)}
                              placeholder="D04-22-001924"
                              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                            />
                            {fieldErrors.licenseNumber && (
                              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                                {fieldErrors.licenseNumber}
                              </p>
                            )}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          {loading
                            ? mode === 'login'
                              ? 'Authenticating...'
                              : 'Creating Account...'
                            : mode === 'login'
                            ? 'Sign In'
                            : 'Create Account'}
                        </button>
                  </form>
                </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="about-us"
        className="bg-white dark:bg-zinc-900 py-10 sm:py-14 border-b border-zinc-200 dark:border-zinc-800"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-wider text-ssu-maroon-700 dark:text-rose-400">
                About Us
              </p>
              <h2 className="mt-2 text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                Coordinated Tricycle Mobility for SorSU – Bulan Campus &amp; Local Barangays
              </h2>
              <p className="mt-3 text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed">
                e-TODA Bulan is a campus-focused tricycle booking and dispatch coordination platform
                built for Sorsogon State University – Bulan Campus students, boarders, local TODA
                drivers, and terminal dispatchers. We connect commuters with verified local drivers
                using standardized barangay fares, scheduled pickups, and live trip monitoring.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm aspect-[16/10] bg-zinc-100 dark:bg-zinc-800">
                <img
                  src="/assets/aistudio/914964764_1648972429968247_8082216865935701950_n_093d5a99.jpg"
                  alt="Local TODA tricycles lined up for campus and town dispatch in Bulan"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="bulan-map" className="bg-zinc-50 dark:bg-zinc-950 py-10 sm:py-14">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <BulanMapPanel
            title="Interactive Map of Bulan, Sorsogon — Zones & Barangays"
            subtitle="Explore Zone 1–8, Managa-naga, Obrero, Libertad, San Vicente, Immaculate, Villa Las Palmas, SorSU – Bulan Campus, and town terminals."
            heightClassName="h-[300px] sm:h-[400px] lg:h-[460px]"
          />
        </div>
      </section>

      <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-5 sm:py-6">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            e-TODA Bulan · Sorsogon State University – Bulan Campus (CICT)
          </span>
        </div>
      </footer>
    </div>
  );
}
