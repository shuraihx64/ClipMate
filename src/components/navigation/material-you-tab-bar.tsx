import { router } from 'expo-router';
import { Bolt, Download, House } from 'lucide-react-native';
import type React from 'react';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type TabName = 'index' | 'saved' | 'settings';
type IconComp = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const TAB_CONFIG: Record<TabName, { label: string; Icon: IconComp }> = {
  index: { label: 'Home', Icon: House },
  saved: { label: 'Saved', Icon: Download },
  settings: { label: 'Settings', Icon: Bolt },
};

function getConfig(routeName: string) {
  return TAB_CONFIG[(routeName as TabName)] ?? { label: routeName, Icon: House };
}

export function MaterialYouTabBar(props: any) {
  const { state, descriptors, navigation } = props;
  const insets = useSafeAreaInsets();
  const { palette, isDark, theme } = useResolvedTheme();

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: theme === 'amoled' ? palette.bg : isDark ? palette.surfaceAlt : palette.surface,
          borderTopWidth: theme === 'dark' ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: palette.line,
        },
      ]}
    >
      <View
        style={[
          styles.container,
          { backgroundColor: theme === 'amoled' ? palette.bg : isDark ? palette.surfaceAlt : palette.surface },
        ]}
      >
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;
          const options = descriptors[route.key]?.options ?? {};
          const config = getConfig(route.name);
          const badge = options.tabBarBadge;

          const onPress = () => {
            const nav = navigation;
            const event = nav?.emit?.({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event?.defaultPrevented) {
              if (typeof nav?.navigate === 'function') {
                nav.navigate(route.name, route.params);
              } else if (typeof nav?.jumpTo === 'function') {
                nav.jumpTo(route.name);
              } else {
                const href = route.name === 'index' ? '/(tabs)' : `/(tabs)/${route.name}`;
                router.navigate(href as any);
              }
            }
          };

          const onLongPress = () => {
            navigation?.emit?.({ type: 'tabLongPress', target: route.key });
          };

          return (
            <TabItem
              key={route.key}
              label={config.label}
              Icon={config.Icon}
              focused={isFocused}
              badge={badge}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? config.label}
              testID={options.tabBarButtonTestID}
              palette={palette}
              theme={theme}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabItem({
  label,
  Icon,
  focused,
  badge,
  onPress,
  onLongPress,
  accessibilityLabel,
  testID,
  palette,
  theme,
}: {
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  focused: boolean;
  badge?: number | string;
  onPress: () => void;
  onLongPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
  palette: { primary: string; fg: string; fgMuted: string; surfaceAlt: string; danger: string };
  theme: 'light' | 'dark' | 'amoled';
}) {
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, { damping: 18, stiffness: 180, mass: 0.8 });
  }, [focused, progress]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 0.72 + progress.value * 0.28 }, { scaleY: 0.72 + progress.value * 0.28 }],
    opacity: progress.value,
  }));

  const iconColor = focused ? palette.primary : palette.fgMuted;
  const showBadge = badge !== undefined && badge !== null && badge !== 0 && badge !== '0';

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tab}
    >
      <View style={styles.iconArea}>
        <Animated.View style={[styles.pill, pillStyle, { backgroundColor: palette.primary + (theme === 'amoled' ? '33' : '22') }]} />
        <View>
          <Icon size={24} color={iconColor} strokeWidth={focused ? 2.2 : 1.8} />
          {showBadge ? (
            <View style={[styles.badge, { backgroundColor: palette.danger }]}>
              <Text style={styles.badgeText} numberOfLines={1}>
                {typeof badge === 'number' && badge > 99 ? '99+' : String(badge)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
  },
  container: {
    height: 48,
    backgroundColor: '#EBF1F8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,

  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  iconArea: {
    width: 64,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    position: 'absolute',
    width: 64,
    height: 38,
    borderRadius: 16,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#B3261E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 13,
  },
});
