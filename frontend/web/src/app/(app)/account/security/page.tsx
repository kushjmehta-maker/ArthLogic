'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export default function SecurityPage() {
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState(false);

  const [mfaStep, setMfaStep] = useState<'idle' | 'setup' | 'confirm'>('idle');
  const [mfaData, setMfaData] = useState<{ secret: string; qrCode: string; backupCodes: string[] } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  const changePwMutation = useMutation({
    mutationFn: () => api.post('/api/v1/auth/change-password', {
      currentPassword: pwForm.currentPassword,
      newPassword: pwForm.newPassword,
    }),
    onSuccess: () => {
      setPwSuccess(true);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setPwSuccess(false), 3000);
    },
    onError: (err) => setPwError((err as Error).message),
  });

  const setupMfaMutation = useMutation({
    mutationFn: () => api.post<typeof mfaData>('/api/v1/auth/mfa/setup'),
    onSuccess: (data) => { setMfaData(data); setMfaStep('setup'); },
  });

  const confirmMfaMutation = useMutation({
    mutationFn: () => api.post('/api/v1/auth/mfa/confirm', { code: totpCode }),
    onSuccess: () => { setMfaStep('idle'); setMfaData(null); setTotpCode(''); },
  });

  function handlePwSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('Passwords do not match');
      return;
    }
    changePwMutation.mutate();
  }

  return (
    <div className="p-8 max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Security</h1>
        <p className="text-gray-500 text-sm mt-1">Manage your password and two-factor authentication.</p>
      </div>

      {/* Change password */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Change Password</h2>
        {pwSuccess && <div className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg mb-4">Password updated.</div>}
        {pwError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{pwError}</div>}
        <form onSubmit={handlePwSubmit} className="space-y-4">
          {[
            { label: 'Current password', key: 'currentPassword' as const },
            { label: 'New password', key: 'newPassword' as const },
            { label: 'Confirm new password', key: 'confirmPassword' as const },
          ].map(({ label, key }) => (
            <div key={key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
              <input
                type="password"
                required
                value={pwForm[key]}
                onChange={(e) => setPwForm({ ...pwForm, [key]: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
              />
            </div>
          ))}
          <div className="flex justify-end">
            <button type="submit" disabled={changePwMutation.isPending} className="bg-brand-600 text-white text-sm font-medium px-5 py-2 rounded-lg disabled:opacity-50">
              {changePwMutation.isPending ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </form>
      </div>

      {/* MFA */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-2">Two-Factor Authentication</h2>
        <p className="text-sm text-gray-500 mb-4">Add an extra layer of security using an authenticator app.</p>

        {mfaStep === 'idle' && (
          <button
            onClick={() => setupMfaMutation.mutate()}
            disabled={setupMfaMutation.isPending}
            className="bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-brand-700 disabled:opacity-50"
          >
            {setupMfaMutation.isPending ? 'Setting up…' : 'Enable 2FA'}
          </button>
        )}

        {mfaStep === 'setup' && mfaData && (
          <div className="space-y-4">
            <p className="text-sm text-gray-700">Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.):</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mfaData.qrCode} alt="QR Code" className="w-48 h-48 border border-gray-200 rounded-lg" />
            <div>
              <p className="text-xs text-gray-500 mb-1">Manual entry secret:</p>
              <code className="text-xs bg-gray-100 px-3 py-1.5 rounded font-mono">{mfaData.secret}</code>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Enter the 6-digit code to confirm</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono tracking-widest w-40"
                placeholder="000000"
              />
            </div>
            <button
              onClick={() => confirmMfaMutation.mutate()}
              disabled={confirmMfaMutation.isPending || totpCode.length !== 6}
              className="bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {confirmMfaMutation.isPending ? 'Confirming…' : 'Confirm & enable 2FA'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
