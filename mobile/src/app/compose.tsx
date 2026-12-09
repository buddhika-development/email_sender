import { router } from 'expo-router';

import { EmailComposer } from '@/components/email-composer';
import { useAuth } from '@/lib/auth-context';

export default function ComposeScreen() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <EmailComposer
      userEmail={user.email}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpenSettings={() => router.push('/settings')}
    />
  );
}
