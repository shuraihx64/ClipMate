import '@/global.css';

import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';

import { Text } from '@/components/ui/text';
import { useAppBootstrap } from '@/hooks/use-app-bootstrap';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  /* Already prevented by a previous mount. */
});

export default function RootLayout() {
  const { isDark, palette } = useResolvedTheme();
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

  const paperTheme = useMemo(() => {
    const base = isDark ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.bg,
        surface: palette.surface,
        surfaceVariant: palette.surfaceAlt,
        outline: palette.line,
        onSurface: palette.fg,
        onSurfaceVariant: palette.fgMuted,
        error: palette.danger,
        // Themed scrim (same theme color) instead of default black overlay.
        backdrop: palette.bg + 'B3',
        elevation: {
          ...base.colors.elevation,
          level0: palette.surface,
          level1: palette.surface,
          level2: palette.surface,
          level3: palette.surface,
          level4: palette.surface,
          level5: palette.surface,
        },
      },
    };
  }, [isDark, palette]);

  const navTheme = isDark ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider>
      <PaperProvider theme={paperTheme}>
        <NavigationThemeProvider value={navTheme}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          {bootstrap.status === 'failed' ? (
            <View className="flex-1 items-center justify-center gap-3 bg-bg px-8">
              <Text variant="section" className="text-center">
                ClipMate could not start
              </Text>
              <Text variant="body" tone="muted" className="text-center">
                {bootstrap.message}
              </Text>
            </View>
          ) : bootstrap.status === 'ready' && fontsLoaded ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: palette.bg },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="licences" options={{ animation: 'slide_from_right' }} />
            </Stack>
          ) : (
            <View className="flex-1 bg-bg" />
          )}
        </NavigationThemeProvider>
      </PaperProvider>
    </ThemeProvider>
  );
}


