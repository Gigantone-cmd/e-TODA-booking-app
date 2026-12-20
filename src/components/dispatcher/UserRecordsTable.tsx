import { useState } from 'react';
import type { FormEvent } from 'react';
import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { ApiClientError, api } from '../../api/client';
import type {
  DriverAvailability,
  UserRecordView,
  UserRole,
} from '../../types/etoda';
import {
  AvailabilityText,
  formatDateTime,
  formatRoleLabel,
} from '../common/StatusText';

interface UserRecordsTableProps {
  users: UserRecordView[];
  currentUserId?: number;
  onRefresh: () => Promise<void>;
}

export function UserRecordsTable({
  users,
  currentUserId,
  onRefresh,
}: UserRecordsTableProps) {
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('etoda2026');
  const [newRole, setNewRole] = useState<UserRole>('DRIVER');
  const [newStudentNumber, setNewStudentNumber] = useState('');
  const [newPickupAddress, setNewPickupAddress] = useState('');
  const [newLicenseNumber, setNewLicenseNumber] = useState('');
  const [newDispatcherCode, setNewDispatcherCode] = useState('');
  const [newAssignedTerminal, setNewAssignedTerminal] = useState(
    'SorSU Bulan Main Gate Terminal',
  );
  const [newContactNumber, setNewContactNumber] = useState('');
  const [createUserError, setCreateUserError] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  const [editTarget, setEditTarget] = useState<UserRecordView | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editStudentNumber, setEditStudentNumber] = useState('');
  const [editPickupAddress, setEditPickupAddress] = useState('');
  const [editLicenseNumber, setEditLicenseNumber] = useState('');
  const [editAvailability, setEditAvailability] = useState<DriverAvailability>('AVAILABLE');
  const [editDispatcherCode, setEditDispatcherCode] = useState('');
  const [editAssignedTerminal, setEditAssignedTerminal] = useState('');
  const [editContactNumber, setEditContactNumber] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UserRecordView | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreateUserError(null);
    setCreatingUser(true);
    try {
      await api.createUser({
        fullName: newFullName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        studentNumber: newRole === 'STUDENT' ? newStudentNumber : undefined,
        pickupAddress: newRole === 'STUDENT' ? newPickupAddress : undefined,
        licenseNumber: newRole === 'DRIVER' ? newLicenseNumber : undefined,
        dispatcherCode: newRole === 'DISPATCHER' ? newDispatcherCode : undefined,
        assignedTerminal: newRole === 'DISPATCHER' ? newAssignedTerminal : undefined,
        contactNumber: newRole === 'DISPATCHER' ? newContactNumber : undefined,
      });
      setShowCreateUser(false);
      setNewFullName('');
      setNewEmail('');
      setNewStudentNumber('');
      setNewPickupAddress('');
      setNewLicenseNumber('');
      setNewDispatcherCode('');
      setNewContactNumber('');
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setCreateUserError(err.message);
      } else {
        setCreateUserError('Failed to create user record.');
      }
    } finally {
      setCreatingUser(false);
    }
  }

  function openEditModal(record: UserRecordView) {
    setEditTarget(record);
    setEditFullName(record.fullName);
    setEditStudentNumber(record.studentProfile?.studentNumber || '');
    setEditPickupAddress(record.studentProfile?.pickupAddress || '');
    setEditLicenseNumber(record.driver?.licenseNumber || '');
    setEditAvailability(record.driver?.availability || 'AVAILABLE');
    setEditDispatcherCode(record.dispatcherProfile?.dispatcherCode || '');
    setEditAssignedTerminal(record.dispatcherProfile?.assignedTerminal || '');
    setEditContactNumber(record.dispatcherProfile?.contactNumber || '');
    setEditError(null);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.updateUser(editTarget.id, {
        fullName: editFullName,
        studentNumber: editTarget.role === 'STUDENT' ? editStudentNumber : undefined,
        pickupAddress: editTarget.role === 'STUDENT' ? editPickupAddress : undefined,
        licenseNumber: editTarget.role === 'DRIVER' ? editLicenseNumber : undefined,
        availability: editTarget.role === 'DRIVER' ? editAvailability : undefined,
        dispatcherCode: editTarget.role === 'DISPATCHER' ? editDispatcherCode : undefined,
        assignedTerminal:
          editTarget.role === 'DISPATCHER' ? editAssignedTerminal : undefined,
        contactNumber: editTarget.role === 'DISPATCHER' ? editContactNumber : undefined,
      });
      setEditTarget(null);
      await onRefresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update record.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    setDeletingUser(true);
    setDeleteError(null);
    try {
      await api.deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete user record.',
      );
    } finally {
      setDeletingUser(false);
    }
  }

  return (
    <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            User & Driver Records
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Directory of registered students, tricycle drivers, and TODA dispatchers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateUserError(null);
            setShowCreateUser(true);
          }}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add User / Driver</span>
        </button>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
        {users.map((u) => (
          <div key={u.id} className="p-4 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {u.fullName}
                </div>
                <div className="text-zinc-500 dark:text-zinc-400 truncate mt-0.5">{u.email}</div>
              </div>
              <span className="font-medium text-zinc-700 dark:text-zinc-300 shrink-0">
                {formatRoleLabel(u.role)}
              </span>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-2 text-zinc-600 dark:text-zinc-400">
              {u.studentProfile ? (
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">
                    {u.studentProfile.studentNumber}
                  </span>{' '}
                  · {u.studentProfile.pickupAddress}
                </div>
              ) : u.driver ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">
                    {u.driver.licenseNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <AvailabilityText availability={u.driver.availability} />
                </div>
              ) : u.dispatcherProfile ? (
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">
                    {u.dispatcherProfile.dispatcherCode}
                  </span>{' '}
                  · {u.dispatcherProfile.assignedTerminal} ·{' '}
                  <span className="font-mono tabular-nums">
                    {u.dispatcherProfile.contactNumber}
                  </span>
                </div>
              ) : (
                <span className="text-zinc-500 dark:text-zinc-400">TODA Dispatch Authority</span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                Created {formatDateTime(u.createdAt)}
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(u)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={u.id === currentUserId}
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteTarget(u);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <th className="py-3 px-6">Name & Email</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Profile Identifier</th>
              <th className="py-3 px-4">Created</th>
              <th className="py-3 px-6 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/50 transition-colors">
                <td className="py-3.5 px-6">
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">{u.fullName}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{u.email}</div>
                </td>
                <td className="py-3.5 px-4 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                  {formatRoleLabel(u.role)}
                </td>
                <td className="py-3.5 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                  {u.studentProfile ? (
                    <div>
                      <span className="font-mono text-zinc-900 dark:text-zinc-100">
                        {u.studentProfile.studentNumber}
                      </span>{' '}
                      · {u.studentProfile.pickupAddress}
                    </div>
                  ) : u.driver ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-zinc-900 dark:text-zinc-100">
                        {u.driver.licenseNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <AvailabilityText availability={u.driver.availability} />
                    </div>
                  ) : u.dispatcherProfile ? (
                    <div>
                      <span className="font-mono text-zinc-900 dark:text-zinc-100">
                        {u.dispatcherProfile.dispatcherCode}
                      </span>{' '}
                      · {u.dispatcherProfile.assignedTerminal} ·{' '}
                      <span className="font-mono tabular-nums">
                        {u.dispatcherProfile.contactNumber}
                      </span>
                    </div>
                  ) : (
                    <span className="text-zinc-500 dark:text-zinc-400">TODA Dispatch Authority</span>
                  )}
                </td>
                <td className="py-3.5 px-4 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                  {formatDateTime(u.createdAt)}
                </td>
                <td className="py-3.5 px-6 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={u.id === currentUserId}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(u);
                      }}
                      title={
                        u.id === currentUserId
                          ? 'You cannot delete your own active account'
                          : `Delete ${u.fullName}`
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors disabled:opacity-45 disabled:hover:bg-transparent"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create User Modal */}
      {showCreateUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Create user or driver record"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
              <span>Add User or Driver Record</span>
            </h3>
            {createUserError && (
              <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-lg">
                {createUserError}
              </div>
            )}
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Role
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                >
                  <option value="STUDENT">Student Commuter</option>
                  <option value="DRIVER">Tricycle Driver</option>
                  <option value="DISPATCHER">TODA Dispatcher</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Initial Password
                  </label>
                  <input
                    type="text"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                  />
                </div>
              </div>
              {newRole === 'DRIVER' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    License Number
                  </label>
                  <input
                    type="text"
                    required
                    value={newLicenseNumber}
                    onChange={(e) => setNewLicenseNumber(e.target.value)}
                    placeholder="D04-23-004120"
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                  />
                </div>
              )}
              {newRole === 'STUDENT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Student Number
                    </label>
                    <input
                      type="text"
                      required
                      value={newStudentNumber}
                      onChange={(e) => setNewStudentNumber(e.target.value)}
                      placeholder="2024-0551-B"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Default Boarding Address
                    </label>
                    <input
                      type="text"
                      value={newPickupAddress}
                      onChange={(e) => setNewPickupAddress(e.target.value)}
                      placeholder="Zone 8, Bulan"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                </div>
              )}
              {newRole === 'DISPATCHER' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Dispatcher / TODA ID
                      </label>
                      <input
                        type="text"
                        required
                        value={newDispatcherCode}
                        onChange={(e) => setNewDispatcherCode(e.target.value)}
                        placeholder="DISP-2026-01"
                        className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Contact Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={newContactNumber}
                        onChange={(e) => setNewContactNumber(e.target.value)}
                        placeholder="09171234567"
                        className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Assigned TODA Terminal / Station
                    </label>
                    <input
                      type="text"
                      required
                      value={newAssignedTerminal}
                      onChange={(e) => setNewAssignedTerminal(e.target.value)}
                      placeholder="SorSU Bulan Main Gate Terminal"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateUser(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg disabled:opacity-60"
                >
                  {creatingUser ? 'Saving...' : 'Create Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User / Driver Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Edit user or driver record"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Edit {formatRoleLabel(editTarget.role)}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{editTarget.email}</p>

            {editError && (
              <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-lg">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                />
              </div>

              {editTarget.role === 'STUDENT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Student Number
                    </label>
                    <input
                      type="text"
                      required
                      value={editStudentNumber}
                      onChange={(e) => setEditStudentNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Default Boarding Address
                    </label>
                    <input
                      type="text"
                      required
                      value={editPickupAddress}
                      onChange={(e) => setEditPickupAddress(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                </div>
              )}

              {editTarget.role === 'DRIVER' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      License Number
                    </label>
                    <input
                      type="text"
                      required
                      value={editLicenseNumber}
                      onChange={(e) => setEditLicenseNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Availability
                    </label>
                    <select
                      value={editAvailability}
                      onChange={(e) =>
                        setEditAvailability(e.target.value as DriverAvailability)
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="UNAVAILABLE">Unavailable</option>
                    </select>
                  </div>
                </div>
              )}

              {editTarget.role === 'DISPATCHER' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Dispatcher / TODA ID
                      </label>
                      <input
                        type="text"
                        required
                        value={editDispatcherCode}
                        onChange={(e) => setEditDispatcherCode(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Contact Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={editContactNumber}
                        onChange={(e) => setEditContactNumber(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Assigned TODA Terminal / Station
                    </label>
                    <input
                      type="text"
                      required
                      value={editAssignedTerminal}
                      onChange={(e) => setEditAssignedTerminal(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Delete user confirmation"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Delete {formatRoleLabel(deleteTarget.role)} {deleteTarget.fullName}?
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This permanently removes <span className="font-mono text-zinc-900 dark:text-zinc-100">{deleteTarget.email}</span>{' '}
              and its associated profile records. Accounts with active pending, assigned,
              or in-progress bookings cannot be deleted.
            </p>
            {deleteError && (
              <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-lg">
                {deleteError}
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingUser}
                className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteUser}
                disabled={deletingUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {deletingUser ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
