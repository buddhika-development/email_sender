import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, useFonts } from '@expo-google-fonts/geist';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui';
import { useTheme } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { CategoriesProvider } from '@/lib/categories';
import { InboxFilterProvider } from '@/lib/inbox-filter';
import { SortingProvider } from '@/lib/sorting';

void SplashScreen.preventAutoHideAsync();
// closes the sign-in popup when the app runs in a web browser
WebBrowser.maybeCompleteAuthSession();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SortingProvider>
          <CategoriesProvider>
            <InboxFilterProvider>
              <Screens />
            </InboxFilterProvider>
          </CategoriesProvider>
        </SortingProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Screens() {
  const theme = useTheme();
  const { status, retry } = useAuth();
  const [fontsLoaded, fontError] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold });
  // if the font cannot load, the system font is better than a splash screen forever
  const ready = (fontsLoaded || fontError !== null) && status !== 'loading';

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  const signedIn = status === 'signedIn';

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="thread/[id]" />
          <Stack.Screen name="compose" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="settings" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="category" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Screen name="auth" />
      </Stack>
      {status === 'offline' && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }]}>
          <EmptyState
            icon="alert"
            danger
            title="Something went wrong"
            message="Could not reach the server. Check your internet connection."
            action={{ label: 'Try again', icon: 'undo', onPress: retry }}
          />
        </View>
      )}
    </>
  );
}
