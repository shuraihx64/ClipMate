import '@/global.css';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, Slot, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useAppBootstrap } from '@/hooks/use-app-bootstrap';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  /* Already prevented by a previous mount. */
});

export default function RootLayout() {
  const { isDark } = useResolvedTheme();
  const bootstrap = useAppBootstrap();
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (bootstrap.status === 'loading' || !fontsLoaded) return;
    // Settings and history are hydrated, so the first frame is already correct.
    SplashScreen.hideAsync().catch(() => undefined);
  }, [bootstrap.status, fontsLoaded]);

  return (
    <ThemeProvider>
      <NavigationThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {bootstrap.status === 'failed' ? (
          <View className="flex-1 items-center justify-center gap-3 bg-bg px-8">
            <Text variant="section" className="text-center">
              Grabber could not start
            </Text>
            <Text variant="body" tone="muted" className="text-center">
              {bootstrap.message}
            </Text>
          </View>
        ) : bootstrap.status === 'ready' && fontsLoaded ? (
          <Slot />
        ) : (
          <View className="flex-1 bg-bg" />
        )}
      </NavigationThemeProvider>
    </ThemeProvider>
  );
}
