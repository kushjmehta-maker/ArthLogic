import { Redirect } from 'expo-router';
import { useAuthStore } from '../../../lib/auth';
import LoginScreen from '../../../screens/auth/LoginScreen';

export default function LoginPage() {
  const user = useAuthStore((s) => s.user);
  if (user) return <Redirect href="/(tabs)/dashboard" />;
  return <LoginScreen />;
}
