import { Tabs } from 'expo-router';
import { FolderDown, House, Settings } from 'lucide-react-native';
import type React from 'react';
import type { ColorValue } from 'react-native';

import { GrabberTabBar } from '@/components/navigation/grabber-tab-bar';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type IconComponent = typeof House;

function tabOptions(label: string, Icon: IconComponent) {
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
      <Icon
        size={focused ? 22 : 20}
        color={typeof color === 'string' ? color : undefined}
        strokeWidth={focused ? 2.6 : 2.2}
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
      <Tabs.Screen name="index" options={tabOptions('Home', House)} />
      <Tabs.Screen name="saved" options={tabOptions('Saved', FolderDown)} />
      <Tabs.Screen name="settings" options={tabOptions('Settings', Settings)} />
    </Tabs>
  );
}

