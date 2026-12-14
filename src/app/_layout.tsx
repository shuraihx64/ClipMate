import '@/global.css';

import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Text as RNText, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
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
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  // Settings and history are hydrated before the native starting window is dismissed, so the
  // first visible frame is Home. If hydration or font loading ever stalls, dismiss it anyway and
  // let the in-app splash (icon, name, footer) carry the wait instead of a blank window.
  const [bootStalled, setBootStalled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setBootStalled(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const hydrated = bootstrap.status !== 'loading' && fontsLoaded;
    if (!hydrated && !bootStalled) return;
    SplashScreen.hideAsync().catch(() => undefined);
  }, [bootstrap.status, bootStalled, fontsLoaded]);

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
  const [themeOverlay, setThemeOverlay] = useState<string | null>(null);
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const prevBg = useRef(palette.bg);

  useEffect(() => {
    if (prevBg.current === palette.bg) return;
    setThemeOverlay(prevBg.current);
    prevBg.current = palette.bg;
    overlayOpacity.setValue(0.35);
    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 260,
      useNativeDriver: true,
    }).start(() => setThemeOverlay(null));
  }, [palette.bg, overlayOpacity]);

  return (
    <ThemeProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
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
          ) : bootstrap.status === 'ready' && (fontsLoaded || !!fontError) ? (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: palette.bg },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ animation: 'simple_push' }} />
              <Stack.Screen name="licences" options={{ animation: 'simple_push' }} />
            </Stack>
          ) : (
            <View style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32, paddingVertical: 48 }}>
              <View style={{ flex: 1 }} />
              <View style={{ alignItems: 'center', gap: 16 }}>
                <Image
                  source={require('../../assets/images/icon.png')}
                  style={{ width: 112, height: 112, borderRadius: 24 }}
                  resizeMode="contain"
                />
                <RNText style={{ color: palette.fg, fontSize: 28, lineHeight: 34, fontWeight: '700', textAlign: 'center' }}>
                  ClipMate
                </RNText>
              </View>
              <View style={{ flex: 1, justifyContent: 'flex-end' }}>
                <RNText style={{ color: palette.fgMuted, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>
                  Made with ❤️ from Sri Lanka
                </RNText>
              </View>
            </View>
          )}
          {themeOverlay ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                backgroundColor: themeOverlay,
                opacity: overlayOpacity,
              }}
            />
          ) : null}
        </NavigationThemeProvider>
      </PaperProvider>
      </GestureHandlerRootView>
    </ThemeProvider>
  );
}


