import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

type TabRoute = { key: string; name: string; params?: object };
type TabDescriptor = {
  options?: {
    tabBarLabel?: string | ((props: any) => React.ReactNode);
    title?: string;
    tabBarIcon?: (props: { focused: boolean; color: string; size: number }) => React.ReactNode;
    tabBarAccessibilityLabel?: string;
    tabBarButtonTestID?: string;
  };
};
type TabBarProps = {
  state: { index: number; routes: TabRoute[] };
  descriptors: Record<string, TabDescriptor>;
  navigation?: any;
  emitter?: any;
  navigateToTab?: (routeKey: string, routeName?: string) => void;
  insets?: any;
};

const HIDDEN_TAB_NAMES = new Set(['_sitemap', '+not-found']);

function getLabel(
  options: { tabBarLabel?: string | ((props: any) => React.ReactNode); title?: string },
  routeName: string,
): string {
  if (typeof options.tabBarLabel === 'string') return options.tabBarLabel;
  if (typeof options.title === 'string') return options.title;
  return routeName;
}

export function ClipMateTabBar({ state, descriptors, navigation, emitter, navigateToTab: navToTab }: TabBarProps): React.ReactElement | null {
  const { palette } = useResolvedTheme();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const activeIndex = useSharedValue(state.index);

  useEffect(() => {
    activeIndex.value = withTiming(state.index, { duration: 180 });
  }, [state.index, activeIndex]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const tabCount = state.routes.filter((route) => !HIDDEN_TAB_NAMES.has(route.name)).length;
  const indicatorStyle = useAnimatedStyle(() => ({
    left: `${(100 / tabCount) * activeIndex.value}%`,
  }));

  const navigateToTab = (routeKey: string, routeName: string) => {
    if (navToTab) {
      navToTab(routeKey, routeName);
      return;
    }
    const emit = navigation?.emit ?? emitter?.emit;
    const event = emit?.({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (event?.defaultPrevented) return;
    navigation?.navigate(routeName as never);
  };

  if (keyboardVisible || tabCount === 0) return null;

  return (
    <View
      style={{
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: palette.line,
        backgroundColor: palette.surface,
        paddingHorizontal: 6,
        paddingVertical: 6,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
      }}
    >
      <View
        style={{
          position: 'relative',
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: `${100 / tabCount}%`,
              paddingHorizontal: 2,
            },
            indicatorStyle,
          ]}
        >
          <View
            style={{
              flex: 1,
              borderRadius: 999,
              backgroundColor: `${palette.primary}1A`,
            }}
          />
        </Animated.View>

        {state.routes.map((route, index) => {
          const descriptor = descriptors[route.key];
          const options = descriptor?.options ?? {};
          const label = getLabel(options, route.name);
          const isFocused = state.index === index;
          const color = isFocused ? palette.primary : palette.fgMuted;

          return (
            <TabBarItem
              key={route.key}
              label={label}
              isFocused={isFocused}
              color={color}
              icon={typeof options.tabBarIcon === 'function'
                ? options.tabBarIcon({ focused: isFocused, color, size: 20 })
                : null}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarButtonTestID}
              onPress={() => navigateToTab(route.key, route.name)}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabBarItem({
  label,
  isFocused,
  color,
  icon,
  accessibilityLabel,
  testID,
  onPress,
}: {
  label: string;
  isFocused: boolean;
  color: string;
  icon: React.ReactNode;
  accessibilityLabel?: string;
  testID?: string;
  onPress: () => void;
}): React.ReactElement {
  const scale = useSharedValue(isFocused ? 1 : 0.92);
  const lift = useSharedValue(isFocused ? -1 : 0);

  useEffect(() => {
    scale.value = withSpring(isFocused ? 1 : 0.92, { damping: 14, stiffness: 180, mass: 0.8 });
    lift.value = withSpring(isFocused ? -1 : 0, { damping: 14, stiffness: 180, mass: 0.8 });
  }, [isFocused, lift, scale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: lift.value }],
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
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
      <Animated.View style={[{ minWidth: 28, alignItems: 'center', justifyContent: 'center' }, iconStyle]}>
        {icon}
      </Animated.View>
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
}
