'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

interface Profile {
  fullName: string;
  email: string;
  phone: string;
  panNumber: string;
  dateOfBirth: string;
}

export default function AccountPage() {
  const { user, refreshUser } = useAuthStore();
  const [saved, setSaved] = useState(false);

  const { data } = useQuery<{ user: Profile }>({
    queryKey: ['user-profile'],
    queryFn: () => api.get('/api/v1/users/me'),
  });

  const [form, setForm] = useState<Partial<Profile>>({});
  const mutation = useMutation({
    mutationFn: (updates: Partial<Profile>) => api.patch('/api/v1/users/me', updates),
    onSuccess: async () => {
      await refreshUser();
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const profile = { ...data?.user, ...form };

  return (
    <div className="p-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Account</h1>
        <p className="text-gray-500 text-sm mt-1">Manage your personal information and preferences.</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-6">Profile</h2>

        {saved && (
          <div className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-lg mb-4">
            Profile updated successfully.
          </div>
        )}

        <div className="space-y-4">
          {[
            { label: 'Full name', key: 'fullName' as const, type: 'text' },
            { label: 'Email', key: 'email' as const, type: 'email', readonly: true },
            { label: 'Phone', key: 'phone' as const, type: 'tel' },
          ].map(({ label, key, type, readonly }) => (
            <div key={key}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
              <input
                type={type}
                readOnly={readonly}
                value={(profile[key] as string) ?? ''}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-gray-50 read-only:bg-gray-50"
              />
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={() => mutation.mutate(form)}
            disabled={mutation.isPending || !Object.keys(form).length}
            className="bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors"
          >
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      {/* KYC status */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mt-4">
        <h2 className="font-semibold text-gray-900 mb-2">KYC Status</h2>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${user?.kycStatus === 'APPROVED' ? 'bg-green-500' : 'bg-yellow-500'}`} />
          <span className="text-sm text-gray-700">{user?.kycStatus ?? 'PENDING'}</span>
        </div>
        {user?.kycStatus !== 'APPROVED' && (
          <p className="text-sm text-gray-500 mt-2">
            Complete your KYC verification to unlock live trading.{' '}
            <a href="/onboarding/kyc" className="text-brand-600 hover:underline">Start KYC →</a>
          </p>
        )}
      </div>
    </div>
  );
}
