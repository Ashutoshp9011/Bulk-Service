import { Redirect } from 'expo-router';
import { useAuthStore } from '../stores/auth';

export default function Index() {
  const { isAuthenticated, user, isLoading } = useAuthStore();

  if (isLoading) return null;

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user?.role === 'resident') {
    return <Redirect href="/(tabs)/home" />;
  }

  if (user?.role === 'vendor') {
    return <Redirect href="/(vendor)/opportunities" />;
  }

  return <Redirect href="/(auth)/role-selection" />;
}
