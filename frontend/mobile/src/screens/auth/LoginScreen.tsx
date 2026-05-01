import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';
import { BRAND_COLOR } from '../../lib/utils';

export default function LoginScreen() {
  const router = useRouter();
  const { setUser, setAccessToken } = useAuthStore();
  const [form, setForm] = useState({ email: '', password: '', totpCode: '' });
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!form.email || !form.password) return;
    setLoading(true);
    try {
      if (step === 'credentials') {
        const res = await api.post<{
          mfaRequired?: boolean;
          accessToken?: string;
          user?: { id: string; email: string; fullName: string; role: string; kycStatus: string };
        }>('/api/v1/auth/login', { email: form.email, password: form.password });

        if (res.mfaRequired) {
          setStep('mfa');
        } else if (res.accessToken && res.user) {
          await setAccessToken(res.accessToken);
          setUser(res.user);
          router.replace('/(tabs)/dashboard');
        }
      } else {
        const res = await api.post<{
          accessToken: string;
          user: { id: string; email: string; fullName: string; role: string; kycStatus: string };
        }>('/api/v1/auth/mfa/verify', { email: form.email, code: form.totpCode });
        await setAccessToken(res.accessToken);
        setUser(res.user);
        router.replace('/(tabs)/dashboard');
      }
    } catch (err) {
      Alert.alert('Login failed', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>Arthlogic</Text>
        <Text style={styles.title}>{step === 'credentials' ? 'Welcome back' : 'Two-factor auth'}</Text>
        <Text style={styles.subtitle}>
          {step === 'credentials' ? 'Sign in to your account' : `Enter the code from your authenticator app`}
        </Text>

        {step === 'credentials' ? (
          <>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#9ca3af"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={form.email}
              onChangeText={(v) => setForm({ ...form, email: v })}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#9ca3af"
              secureTextEntry
              value={form.password}
              onChangeText={(v) => setForm({ ...form, password: v })}
            />
            <TouchableOpacity onPress={() => router.push('/forgot-password')}>
              <Text style={styles.link}>Forgot password?</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TextInput
            style={[styles.input, styles.otpInput]}
            placeholder="000000"
            placeholderTextColor="#9ca3af"
            keyboardType="number-pad"
            maxLength={6}
            value={form.totpCode}
            onChangeText={(v) => setForm({ ...form, totpCode: v })}
          />
        )}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Please wait…' : step === 'credentials' ? 'Log in' : 'Verify'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/signup')}>
          <Text style={styles.signupText}>
            Don&apos;t have an account? <Text style={styles.link}>Sign up</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  inner: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  brand: { fontSize: 28, fontWeight: '800', color: BRAND_COLOR, marginBottom: 8 },
  title: { fontSize: 24, fontWeight: '700', color: '#111827', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#6b7280', marginBottom: 28 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    marginBottom: 14,
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 12,
    fontFamily: Platform.OS === 'ios' ? 'Courier New' : 'monospace',
  },
  link: { color: BRAND_COLOR, fontWeight: '600' },
  button: {
    backgroundColor: BRAND_COLOR,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  signupText: { textAlign: 'center', color: '#6b7280', fontSize: 14 },
});
