import { Redirect } from 'expo-router';
import { useAuthStore, User } from '../stores/auth';
import { IS_MOCK_MODE } from '../services/config';

export function resolveAuthenticatedRoute(user: User | null):
  | '/(auth)/login'
  | '/(auth)/role-selection'
  | '/(auth)/find-society'
  | '/(auth)/vendor-setup'
  | '/(auth)/verification-pending'
  | '/(tabs)/home'
  | '/(vendor)/opportunities' {
  if (!user) return '/(auth)/login';
  if (!IS_MOCK_MODE && user.roleSelected === false) {
    return '/(auth)/role-selection';
  }
  if (user.role === 'resident') {
    if (!IS_MOCK_MODE && !user.societyId) {
      return '/(auth)/find-society';
    }
    return '/(tabs)/home';
  }
  if (user.role === 'vendor') {
    if (!IS_MOCK_MODE && !user.isVerified) {
      return user.phone ? '/(auth)/verification-pending' : '/(auth)/vendor-setup';
    }
    return '/(vendor)/opportunities';
  }
  return '/(auth)/role-selection';
}

export default function Index() {
  const { isAuthenticated, user, isLoading } = useAuthStore();

  if (isLoading) return null;

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return <Redirect href={resolveAuthenticatedRoute(user)} />;
}
