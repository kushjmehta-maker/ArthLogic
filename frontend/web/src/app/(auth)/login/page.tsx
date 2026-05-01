'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const setUser = useAuthStore((s) => s.setUser);
  const [form, setForm] = useState({ email: '', password: '', totpCode: '' });
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (step === 'credentials') {
        const res = await api.post<{ mfaRequired?: boolean; user?: { id: string; email: string; fullName: string; role: string; kycStatus: string; subscriptionStatus: string } }>(
          '/api/v1/auth/login',
          { email: form.email, password: form.password },
        );
        if (res.mfaRequired) {
          setStep('mfa');
        } else if (res.user) {
          setUser(res.user);
          router.push('/dashboard');
        }
      } else {
        const res = await api.post<{ user: { id: string; email: string; fullName: string; role: string; kycStatus: string; subscriptionStatus: string } }>(
          '/api/v1/auth/mfa/verify',
          { email: form.email, code: form.totpCode },
        );
        setUser(res.user);
        router.push('/dashboard');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 w-full max-w-md p-8">
        <Link href="/" className="block text-2xl font-bold text-brand-700 mb-8">Arthlogic</Link>

        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          {step === 'credentials' ? 'Welcome back' : 'Two-factor authentication'}
        </h1>
        <p className="text-gray-500 text-sm mb-6">
          {step === 'credentials' ? "Don't have an account? " : 'Enter the 6-digit code from your authenticator app.'}
          {step === 'credentials' && <Link href="/signup" className="text-brand-600 hover:underline">Sign up</Link>}
        </p>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 'credentials' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div className="text-right">
                <Link href="/forgot-password" className="text-xs text-brand-600 hover:underline">Forgot password?</Link>
              </div>
            </>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Authenticator code</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={form.totpCode}
                onChange={(e) => setForm({ ...form, totpCode: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-brand-500"
                placeholder="000000"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg transition-colors"
          >
            {loading ? 'Please wait…' : step === 'credentials' ? 'Log in' : 'Verify'}
          </button>
        </form>
      </div>
    </div>
  );
}
