import { Tabs } from 'expo-router';
import { Bookmark, Home, Settings } from 'lucide-react-native';
import type React from 'react';
import type { ColorValue } from 'react-native';

import { ClipMateTabBar } from '@/components/navigation/clipmate-tab-bar';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type IconComp = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number; fill?: string }>;

function tabOptions(label: string, Icon: IconComp) {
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
    }): React.ReactElement => {
      const c = typeof color === 'string' ? color : undefined;
      return (
        <Icon
          size={22}
          color={c}
          strokeWidth={focused ? 2.1 : 1.8}
          fill={focused ? (c ?? 'currentColor') : 'transparent'}
        />
      );
    },
  };
}

export default function TabsLayout() {
  const { palette } = useResolvedTheme();

  return (
    <Tabs
      tabBar={(props) => <ClipMateTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        animation: 'shift',
        sceneStyle: { backgroundColor: palette.bg },
      }}
    >
      <Tabs.Screen name="index" options={tabOptions('Home', Home)} />
      <Tabs.Screen name="saved" options={tabOptions('Saved', Bookmark)} />
      <Tabs.Screen name="settings" options={tabOptions('Settings', Settings)} />
    </Tabs>
  );
}
