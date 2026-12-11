import { Tabs } from 'expo-router';

import { MaterialYouTabBar } from '@/components/navigation/material-you-tab-bar';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export default function TabsLayout() {
  const { palette } = useResolvedTheme();

  return (
    <Tabs
      tabBar={(props) => <MaterialYouTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        animation: 'shift',
        sceneStyle: { backgroundColor: palette.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: 'Home' }} />
      <Tabs.Screen name="saved" options={{ title: 'Saved', tabBarLabel: 'Saved' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarLabel: 'Settings' }} />
    </Tabs>
  );
}
