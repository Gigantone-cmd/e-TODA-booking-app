import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Mail, RefreshCw } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { ApiClientError, api } from '../../api/client';
import {
  auth,
  checkFirebaseEmailVerification,
  getFirebaseEmailAuthErrorMessage,
  googleAuthProvider,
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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      if (mode === 'login') {
        const session = await api.login({ email, password });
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
        setPendingVerificationEmail(session.user.email);
        setVerificationNotice(
          session.message ||
            `A verification link has been sent to ${session.user.email}. Open your inbox and click the link to activate your account.`,
        );
        setResendCooldown(60);
        return;
      }

      onAuthenticated(session);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.verificationRequired && err.email) {
          await signInFirebaseEmailUser(err.email, password).catch(() => undefined);
          setPendingVerificationEmail(err.email);
          setVerificationNotice(
            `Please verify ${err.email} using the verification link sent to your inbox before signing in.`,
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

  async function handleBackFromVerification() {
    await signOut(auth).catch(() => undefined);
    setPendingVerificationEmail(null);
    setVerificationNotice(null);
    setError(null);
    setMode('login');
  }

  async function handleGoogleSignIn() {
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await credential.user.getIdToken();
      const session = await api.loginWithGoogle(
        idToken,
        mode === 'register' ? role : undefined,
      );
      onAuthenticated(session);
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        err.code === 'auth/popup-closed-by-user'
      ) {
        setError('Google sign-in popup was closed before completing.');
      } else {
        setError('Google sign-in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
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
                          Verify Your Email Address
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          Verification sent to{' '}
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

                    <ol className="text-xs text-zinc-600 dark:text-zinc-300 space-y-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 list-decimal list-inside">
                      <li>
                        Open the inbox for{' '}
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {pendingVerificationEmail}
                        </span>{' '}
                        (check Spam/Junk if not in Primary).
                      </li>
                      <li>Click the Firebase verification link inside the message.</li>
                      <li>
                        Return here and click{' '}
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          I&apos;ve Verified My Email
                        </span>{' '}
                        to enter your portal.
                      </li>
                    </ol>

                    <div className="space-y-2.5 pt-1">
                      <button
                        type="button"
                        disabled={verifyingEmail || resendingEmail}
                        onClick={handleCheckEmailVerification}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {verifyingEmail
                            ? 'Checking Verification...'
                            : "I've Verified My Email — Continue"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={resendingEmail || verifyingEmail || resendCooldown > 0}
                        onClick={handleResendVerificationEmail}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-60 tabular-nums"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {resendingEmail
                            ? 'Sending Verification Email...'
                            : resendCooldown > 0
                            ? `Resend Verification Email (${resendCooldown}s)`
                            : 'Resend Verification Email'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={verifyingEmail || resendingEmail}
                        onClick={handleBackFromVerification}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Use a Different Email / Back to Sign In</span>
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

                  <div className="mt-4">
                    <div className="relative flex items-center justify-center my-3">
                      <div className="border-t border-zinc-200 dark:border-zinc-800 w-full" />
                      <span className="bg-white dark:bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500 shrink-0">
                        or
                      </span>
                      <div className="border-t border-zinc-200 dark:border-zinc-800 w-full" />
                    </div>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleGoogleSignIn}
                      className="w-full px-4 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </button>
                  </div>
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
