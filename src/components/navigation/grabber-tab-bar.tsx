import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type ExpoTabs = typeof import('expo-router')['Tabs'];
type TabBarFn = NonNullable<ComponentProps<ExpoTabs>['tabBar']>;
export type GrabberTabBarProps = Parameters<TabBarFn>[0];

function getLabel(
  options: GrabberTabBarProps['descriptors'][string]['options'],
  fallback: string,
): string {
  const label = options.tabBarLabel ?? options.title ?? fallback;
  return typeof label === 'string' ? label : fallback;
}

export function GrabberTabBar({
  state,
  descriptors,
  navigateToTab,
  insets,
}: GrabberTabBarProps): React.ReactElement | null {
  const { palette } = useResolvedTheme();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const activeIndex = useSharedValue(state.index);

  useEffect(() => {
    activeIndex.value = withTiming(state.index, { duration: 220 });
  }, [activeIndex, state.index]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const tabCount = state.routes.length || 1;
  const indicatorStyle = useAnimatedStyle(() => {
    const tabWidth = rowWidth / tabCount;
    return {
      transform: [{ translateX: activeIndex.value * tabWidth + 2 }],
      width: Math.max(tabWidth - 4, 0),
    };
  }, [rowWidth, tabCount]);

  if (keyboardVisible) {
    return null;
  }

  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 8),
        backgroundColor: palette.bg,
      }}
    >
      <View
        onLayout={(e) => setRowWidth(e.nativeEvent.layout.width - 12)}
        style={{
          flexDirection: 'row',
          borderRadius: 32,
          borderWidth: 1,
          borderColor: palette.line,
          backgroundColor: palette.surface,
          shadowColor: '#000',
          shadowOpacity: 0.06,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 4 },
          elevation: 4,
          padding: 6,
          overflow: 'hidden',
        }}
      >
        {rowWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: 6,
                top: 6,
                bottom: 6,
                borderRadius: 999,
                backgroundColor: `${palette.primary}18`,
                borderWidth: 1,
                borderColor: `${palette.primary}30`,
              },
              indicatorStyle,
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          const options = descriptor?.options ?? {};
          const label = getLabel(options, route.name);
          const isFocused = state.index === index;
          const color = isFocused ? palette.primary : palette.fgMuted;

          const icon =
            typeof options.tabBarIcon === 'function'
              ? options.tabBarIcon({
                  focused: isFocused,
                  color,
                  size: isFocused ? 20 : 18,
                })
              : null;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarButtonTestID}
              onPress={() => navigateToTab(route.key)}
              style={{
                flex: 1,
                minHeight: 44,
                marginHorizontal: 2,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
              }}
            >
              <View
                style={{
                  minWidth: 28,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {icon}
              </View>
              <Text
                style={{
                  color,
                  fontSize: 10,
                  fontWeight: isFocused ? '700' : '600',
                  letterSpacing: 0.1,
                }}
                numberOfLines={1}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

