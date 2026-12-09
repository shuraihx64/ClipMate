import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type React from 'react';
import type { ColorValue } from 'react-native';

import { GrabberTabBar } from '@/components/navigation/grabber-tab-bar';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function tabOptions(label: string, icon: IoniconName, activeIcon: IoniconName) {
  return {
    title: label,
    tabBarLabel: label,
    tabBarIcon: ({
      color,
      focused,
    }: {
      color: ColorValue;
      focused: boolean;
      size: number;
    }): React.ReactElement => (
      <Ionicons
        name={focused ? activeIcon : icon}
        size={focused ? 22 : 20}
        color={typeof color === 'string' ? color : undefined}
      />
    ),
  };
}

export default function TabsLayout() {
  const { palette } = useResolvedTheme();

  return (
    <Tabs
      tabBar={(props) => <GrabberTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        animation: 'shift',
        sceneStyle: { backgroundColor: palette.bg },
      }}
    >
      <Tabs.Screen name="index" options={tabOptions('Home', 'home-outline', 'home')} />
      <Tabs.Screen name="saved" options={tabOptions('Saved', 'folder-outline', 'folder')} />
      <Tabs.Screen name="settings" options={tabOptions('Settings', 'settings-outline', 'settings')} />
    </Tabs>
  );
}
