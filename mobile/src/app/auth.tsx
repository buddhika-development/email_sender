import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth-context';

/** Android can open the sign-in return address as a screen; the sign-in itself is handled elsewhere. */
export default function AuthReturn() {
  const { status } = useAuth();
  return <Redirect href={status === 'signedIn' ? '/' : '/sign-in'} />;
}
