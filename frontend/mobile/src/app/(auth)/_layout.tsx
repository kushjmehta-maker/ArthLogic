import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '../../lib/auth';

export default function AuthLayout() {
  const user = useAuthStore((s) => s.user);
  if (user) return <Redirect href="/(tabs)/dashboard" />;

  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: '#f9fafb' }, headerShadowVisible: false }}>
      <Stack.Screen name="login" options={{ title: 'Log in', headerShown: false }} />
      <Stack.Screen name="signup" options={{ title: 'Sign up' }} />
      <Stack.Screen name="verify-email" options={{ title: 'Verify email' }} />
      <Stack.Screen name="forgot-password" options={{ title: 'Reset password' }} />
    </Stack>
  );
}
