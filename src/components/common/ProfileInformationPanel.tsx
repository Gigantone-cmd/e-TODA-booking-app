import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  Camera,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserCircle,
  X,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { ApiClientError, api } from '../../api/client';
import {
  auth,
  getFirebasePhoneErrorMessage,
  sendFirebasePhoneOtp,
  type ConfirmationResult,
  type RecaptchaVerifier,
} from '../../lib/firebase';
import type { AuthSession } from '../../types/etoda';
import { AvailabilityText, formatDateTime, formatRoleLabel } from './StatusText';
import { TricycleIcon } from './TricycleIcon';

interface ProfileInformationPanelProps {
  session: AuthSession;
  onUpdated: (updated: AuthSession) => Promise<void>;
  onAccountDeleted: () => void;
}

async function resizeProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid PNG, JPEG, WebP, or GIF image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 10 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Could not read the selected image.'));
      element.src = objectUrl;
    });

    const targetSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }

    const minDim = Math.min(img.width, img.height);
    const sx = Math.max(0, Math.floor((img.width - minDim) / 2));
    const sy = Math.max(0, Math.floor((img.height - minDim) / 2));
    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileInformationPanel({
  session,
  onUpdated,
  onAccountDeleted,
}: ProfileInformationPanelProps) {
  const { user, studentProfile, driver, dispatcherProfile } = session;

  const [fullName, setFullName] = useState(user.fullName);
  const [studentNumber, setStudentNumber] = useState(studentProfile?.studentNumber || '');
  const [pickupAddress, setPickupAddress] = useState(studentProfile?.pickupAddress || '');
  const [licenseNumber, setLicenseNumber] = useState(driver?.licenseNumber || '');
  const [dispatcherCode, setDispatcherCode] = useState(
    dispatcherProfile?.dispatcherCode || '',
  );
  const [assignedTerminal, setAssignedTerminal] = useState(
    dispatcherProfile?.assignedTerminal || '',
  );
  const [contactNumber, setContactNumber] = useState(
    dispatcherProfile?.contactNumber || '',
  );
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(
    user.profilePictureUrl ?? null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [savingPicture, setSavingPicture] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [verifyPhoneInput, setVerifyPhoneInput] = useState(
    user.contactNumber || dispatcherProfile?.contactNumber || '',
  );
  const [verifyPhoneCode, setVerifyPhoneCode] = useState('');
  const [verifyPhoneConfirmation, setVerifyPhoneConfirmation] =
    useState<ConfirmationResult | null>(null);
  const [verifyPhoneSentTo, setVerifyPhoneSentTo] = useState<string | null>(null);
  const [phoneStepLoading, setPhoneStepLoading] = useState(false);
  const [phoneVerifyError, setPhoneVerifyError] = useState<string | null>(null);
  const [phoneVerifySuccess, setPhoneVerifySuccess] = useState<string | null>(null);
  const profileRecaptchaRef = useRef<HTMLDivElement | null>(null);
  const profileRecaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      try {
        profileRecaptchaVerifierRef.current?.clear();
      } catch {
        // Ignore cleanup errors.
      }
      profileRecaptchaVerifierRef.current = null;
    };
  }, []);

  useEffect(() => {
    setFullName(user.fullName);
    setProfilePictureUrl(user.profilePictureUrl ?? null);
    setStudentNumber(studentProfile?.studentNumber || '');
    setPickupAddress(studentProfile?.pickupAddress || '');
    setLicenseNumber(driver?.licenseNumber || '');
    setDispatcherCode(dispatcherProfile?.dispatcherCode || '');
    setAssignedTerminal(dispatcherProfile?.assignedTerminal || '');
    setContactNumber(dispatcherProfile?.contactNumber || '');
    setVerifyPhoneInput(user.contactNumber || dispatcherProfile?.contactNumber || '');
  }, [user, studentProfile, driver, dispatcherProfile]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    setSavedNotice(null);

    try {
      const updated = await api.updateProfile({
        fullName,
        studentNumber: user.role === 'STUDENT' ? studentNumber : undefined,
        pickupAddress: user.role === 'STUDENT' ? pickupAddress : undefined,
        licenseNumber: user.role === 'DRIVER' ? licenseNumber : undefined,
        dispatcherCode: user.role === 'DISPATCHER' ? dispatcherCode : undefined,
        assignedTerminal: user.role === 'DISPATCHER' ? assignedTerminal : undefined,
        contactNumber: user.role === 'DISPATCHER' ? contactNumber : undefined,
      });
      await onUpdated(updated);
      setSavedNotice('Profile information saved.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else {
        setError('Unable to update profile information.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectProfilePicture(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSavingPicture(true);
    setError(null);
    setSavedNotice(null);
    try {
      const resized = await resizeProfileImage(file);
      const updated = await api.updateProfile({ profilePictureUrl: resized });
      setProfilePictureUrl(updated.user.profilePictureUrl ?? resized);
      await onUpdated(updated);
      setSavedNotice('Profile picture updated.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to update profile picture.');
      }
    } finally {
      setSavingPicture(false);
    }
  }

  async function handleRemoveProfilePicture() {
    setSavingPicture(true);
    setError(null);
    setSavedNotice(null);
    try {
      const updated = await api.updateProfile({ profilePictureUrl: null });
      setProfilePictureUrl(null);
      await onUpdated(updated);
      setSavedNotice('Profile picture removed.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to remove profile picture.',
      );
    } finally {
      setSavingPicture(false);
    }
  }

  async function handleConfirmDeleteAccount(e: FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      await api.deleteOwnAccount(deleteConfirmation);
      setDeleteModalOpen(false);
      onAccountDeleted();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setDeleteError(err.message);
      } else {
        setDeleteError('Unable to delete account right now.');
      }
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleSendFirebasePhoneVerification() {
    if (!profileRecaptchaRef.current) return;
    setPhoneVerifyError(null);
    setPhoneVerifySuccess(null);
    setPhoneStepLoading(true);
    try {
      const { confirmationResult, verifier, e164Phone } = await sendFirebasePhoneOtp(
        verifyPhoneInput,
        profileRecaptchaRef.current,
        profileRecaptchaVerifierRef.current,
      );
      profileRecaptchaVerifierRef.current = verifier;
      setVerifyPhoneConfirmation(confirmationResult);
      setVerifyPhoneSentTo(e164Phone);
      setVerifyPhoneCode('');
    } catch (err) {
      setPhoneVerifyError(getFirebasePhoneErrorMessage(err));
    } finally {
      setPhoneStepLoading(false);
    }
  }

  async function handleConfirmFirebasePhoneVerification(e: FormEvent) {
    e.preventDefault();
    if (!verifyPhoneConfirmation) return;
    setPhoneVerifyError(null);
    setPhoneVerifySuccess(null);
    setPhoneStepLoading(true);
    try {
      const credential = await verifyPhoneConfirmation.confirm(verifyPhoneCode.trim());
      const firebaseIdToken = await credential.user.getIdToken();
      const updated = await api.verifyFirebasePhone(firebaseIdToken);
      await signOut(auth).catch(() => undefined);
      setVerifyPhoneConfirmation(null);
      setVerifyPhoneSentTo(null);
      setVerifyPhoneCode('');
      await onUpdated(updated);
      setPhoneVerifySuccess('Mobile number verified with Firebase.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPhoneVerifyError(err.message);
      } else {
        setPhoneVerifyError(getFirebasePhoneErrorMessage(err));
      }
    } finally {
      setPhoneStepLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={handleSelectProfilePicture}
        aria-label="Upload profile picture"
      />

      {/* Account Summary Header */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              <div className="w-16 h-16 rounded-2xl bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 flex items-center justify-center text-ssu-maroon-700 dark:text-rose-300 overflow-hidden">
                {profilePictureUrl ? (
                  <img
                    src={profilePictureUrl}
                    alt={`${user.fullName} profile`}
                    className="w-full h-full object-cover"
                  />
                ) : user.role === 'DRIVER' ? (
                  <TricycleIcon className="w-7 h-7" aria-hidden="true" />
                ) : user.role === 'DISPATCHER' ? (
                  <ShieldCheck className="w-7 h-7" aria-hidden="true" />
                ) : (
                  <UserCircle className="w-7 h-7" aria-hidden="true" />
                )}
              </div>
              <button
                type="button"
                disabled={savingPicture}
                onClick={() => fileInputRef.current?.click()}
                title="Edit profile picture"
                aria-label="Edit profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-ssu-maroon-700 hover:bg-ssu-maroon-800 text-white border-2 border-white dark:border-zinc-900 shadow-sm flex items-center justify-center transition-colors disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {user.fullName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ssu-maroon-700 dark:text-rose-300">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{formatRoleLabel(user.role)}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                  <span>{user.email}</span>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                  <span>Joined {formatDateTime(user.createdAt)}</span>
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingPicture}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ssu-maroon-700 dark:text-rose-200 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 hover:bg-ssu-maroon-100 dark:hover:bg-ssu-maroon-900/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {savingPicture
                      ? 'Updating Photo...'
                      : profilePictureUrl
                      ? 'Edit Profile Picture'
                      : 'Upload Profile Picture'}
                  </span>
                </button>
                {profilePictureUrl && (
                  <button
                    type="button"
                    disabled={savingPicture}
                    onClick={handleRemoveProfilePicture}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {user.role === 'DRIVER' && driver && (
            <div className="self-start sm:self-center">
              <AvailabilityText availability={driver.availability} />
            </div>
          )}
        </div>

        {/* Read-only Role Highlights */}
        <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              Account ID
            </div>
            <div className="mt-1 text-sm font-mono font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
              {user.role === 'STUDENT'
                ? studentProfile?.studentNumber || 'Not set'
                : user.role === 'DRIVER'
                ? driver?.licenseNumber || 'Not set'
                : dispatcherProfile?.dispatcherCode || `DISP-${user.id}`}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              {user.role === 'STUDENT'
                ? 'Default Pickup Point'
                : user.role === 'DRIVER'
                ? 'License Number'
                : 'Assigned Terminal'}
            </div>
            <div className="mt-1 text-sm text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
              <MapPin
                className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
                aria-hidden="true"
              />
              <span>
                {user.role === 'STUDENT'
                  ? studentProfile?.pickupAddress || 'Not set'
                  : user.role === 'DRIVER'
                  ? driver?.licenseNumber || 'Not set'
                  : dispatcherProfile?.assignedTerminal || 'SorSU Bulan Main Gate Terminal'}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              {user.role === 'DISPATCHER'
                ? 'Dispatcher Contact'
                : user.contactNumber
                ? 'Mobile Number'
                : 'Campus Hub'}
            </div>
            <div className="mt-1 text-sm text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap">
              {user.role === 'DISPATCHER' || user.contactNumber ? (
                <>
                  <Phone className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {user.contactNumber || dispatcherProfile?.contactNumber || 'Not set'}
                  </span>
                  {user.phoneVerified && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  )}
                </>
              ) : (
                <span>SorSU – Bulan Campus · Zone 8</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Editable Profile Information Form */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
        <div className="mb-5">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Profile Information
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Review and keep your e-TODA Bulan account details up to date.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
          >
            {error}
          </div>
        )}

        {savedNotice && (
          <div
            role="status"
            className="mb-4 p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-full-name"
                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
              >
                Full Name
              </label>
              <input
                id="profile-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
              >
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                value={user.email}
                disabled
                className="w-full px-3 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 rounded-lg cursor-not-allowed"
              />
            </div>
          </div>

          {user.role === 'STUDENT' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-student-number"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Student Number
                </label>
                <input
                  id="profile-student-number"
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
                  htmlFor="profile-pickup-address"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Default Pickup / Boarding Address
                </label>
                <input
                  id="profile-pickup-address"
                  type="text"
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  placeholder="Zone 8 Boarding House, Bulan"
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

          {user.role === 'DRIVER' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-license-number"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Driver License Number
                </label>
                <input
                  id="profile-license-number"
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="D04-21-008412"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                />
                {fieldErrors.licenseNumber && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {fieldErrors.licenseNumber}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1">
                  Account Role
                </label>
                <input
                  type="text"
                  value={formatRoleLabel(user.role)}
                  disabled
                  className="w-full px-3 py-2 text-sm bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 rounded-lg cursor-not-allowed"
                />
              </div>
            </div>
          )}

          {user.role === 'DISPATCHER' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="profile-dispatcher-code"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Dispatcher / TODA ID
                </label>
                <input
                  id="profile-dispatcher-code"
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
                  htmlFor="profile-assigned-terminal"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Assigned Terminal / Station
                </label>
                <input
                  id="profile-assigned-terminal"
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

              <div>
                <label
                  htmlFor="profile-contact-number"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Contact Number
                </label>
                <input
                  id="profile-contact-number"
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
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Profile Information'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Firebase SMS Phone Verification */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
        <div ref={profileRecaptchaRef} />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Phone className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400 shrink-0" aria-hidden="true" />
              <span>Mobile Number Verification (Firebase SMS)</span>
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Verify your mobile number using Firebase Phone Authentication SMS OTP.
            </p>
          </div>
          {user.phoneVerified ? (
            <span className="self-start sm:self-center inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-md">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verified</span>
            </span>
          ) : (
            <span className="self-start sm:self-center text-xs font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-md">
              Not verified
            </span>
          )}
        </div>

        {phoneVerifyError && (
          <div
            role="alert"
            className="mb-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
          >
            {phoneVerifyError}
          </div>
        )}

        {phoneVerifySuccess && (
          <div
            role="status"
            className="mb-4 p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{phoneVerifySuccess}</span>
          </div>
        )}

        {!verifyPhoneConfirmation ? (
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="profile-verify-phone"
                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
              >
                Mobile Number
              </label>
              <input
                id="profile-verify-phone"
                type="tel"
                value={verifyPhoneInput}
                onChange={(e) => setVerifyPhoneInput(e.target.value)}
                placeholder="09171234567 or +639171234567"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
              />
            </div>
            <button
              type="button"
              disabled={phoneStepLoading || !verifyPhoneInput.trim()}
              onClick={handleSendFirebasePhoneVerification}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{phoneStepLoading ? 'Sending SMS...' : 'Send Firebase SMS Code'}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirmFirebasePhoneVerification} className="space-y-3">
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Enter the 6-digit SMS code sent by Firebase to{' '}
              <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                {verifyPhoneSentTo}
              </span>
              .
            </p>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={verifyPhoneCode}
                onChange={(e) => setVerifyPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="sm:w-48 px-3 py-2 text-center text-base font-mono tracking-[0.3em] bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={phoneStepLoading || verifyPhoneCode.length !== 6}
                  className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  {phoneStepLoading ? 'Verifying...' : 'Verify SMS Code'}
                </button>
                <button
                  type="button"
                  disabled={phoneStepLoading}
                  onClick={() => {
                    setVerifyPhoneConfirmation(null);
                    setVerifyPhoneSentTo(null);
                    setVerifyPhoneCode('');
                    setPhoneVerifyError(null);
                  }}
                  className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                >
                  Change Number
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Delete Account Section */}
      <section className="bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/70 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-red-900 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
              <span>Delete Account</span>
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Permanently delete your e-TODA Bulan account and profile information. Accounts with
              active pending, assigned, or in-progress bookings/trips must complete or cancel them
              first.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setDeleteConfirmation('');
              setDeleteError(null);
              setDeleteModalOpen(true);
            }}
            className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete Account</span>
          </button>
        </div>
      </section>

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/50 dark:bg-black/70 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 flex items-center justify-center text-red-700 dark:text-red-300 shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h4
                  id="delete-account-title"
                  className="text-base font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Delete Account Permanently?
                </h4>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                  This removes{' '}
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {user.email}
                  </span>{' '}
                  and your role profile from e-TODA Bulan. This action cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
              >
                {deleteError}
              </div>
            )}

            <form onSubmit={handleConfirmDeleteAccount} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="delete-account-confirm"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Type <span className="font-mono text-red-700 dark:text-red-400">DELETE</span> to
                  confirm
                </label>
                <input
                  id="delete-account-confirm"
                  type="text"
                  value={deleteConfirmation}
                  onChange={(e) => setDeleteConfirmation(e.target.value)}
                  placeholder="DELETE"
                  autoComplete="off"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    deletingAccount || deleteConfirmation.trim().toUpperCase() !== 'DELETE'
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{deletingAccount ? 'Deleting...' : 'Permanently Delete Account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
