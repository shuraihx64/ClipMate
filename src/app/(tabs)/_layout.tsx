import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import PagerView from 'react-native-pager-view';

import { MaterialYouTabBar } from '@/components/navigation/material-you-tab-bar';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

import HomeScreen from './index';
import SavedScreen from './saved';
import SettingsScreen from './settings';

const ROUTES = [
  { key: 'index', name: 'index', path: '/(tabs)' },
  { key: 'saved', name: 'saved', path: '/(tabs)/saved' },
  { key: 'settings', name: 'settings', path: '/(tabs)/settings' },
] as const;

type TabName = (typeof ROUTES)[number]['name'];

function indexForPath(pathname: string): number {
  if (pathname.includes('/saved')) return 1;
  if (pathname.includes('/settings')) return 2;
  return 0;
}

export default function TabsLayout() {
  const { palette } = useResolvedTheme();
  const pathname = usePathname();
  const pagerRef = useRef<PagerView>(null);
  const [index, setIndex] = useState(() => indexForPath(pathname));
  const indexRef = useRef(indexForPath(pathname));
  const historyRef = useRef<number[]>([indexForPath(pathname)]);
  const tapNavRef = useRef(false);

  // Sync external route changes (e.g. router.back() from licences) to pager.
  useEffect(() => {
    const next = indexForPath(pathname);
    if (next !== indexRef.current) {
      tapNavRef.current = true;
      pagerRef.current?.setPage(next);
      indexRef.current = next;
      setIndex(next);
      const h = historyRef.current;
      if (h[h.length - 1] !== next) h.push(next);
    }
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const current = indexRef.current;
      const h = historyRef.current;
      while (h.length > 1 && h[h.length - 1] === current) h.pop();
      const prev = h.length > 0 ? h[h.length - 1] : undefined;
      if (prev !== undefined && prev !== current) {
        h.pop();
        tapNavRef.current = true;
        indexRef.current = prev;
        pagerRef.current?.setPage(prev);
        setIndex(prev);
        return true;
      }
      if (current !== 0) {
        historyRef.current = [0];
        tapNavRef.current = true;
        indexRef.current = 0;
        pagerRef.current?.setPage(0);
        setIndex(0);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const onPageSelected = useCallback((e: any) => {
    const next = e.nativeEvent.position as number;
    tapNavRef.current = false;
    if (next === indexRef.current) {
      // still ensure state is in sync
      setIndex(next);
      return;
    }
    indexRef.current = next;
    setIndex(next);
    const h = historyRef.current;
    if (h[h.length - 1] !== next) h.push(next);
    if (h.length > 20) historyRef.current = h.slice(-20);
  }, []);

  const onPageScroll = useCallback((e: any) => {
    if (tapNavRef.current) return;
    const { position, offset } = e.nativeEvent;
    if (offset === 0) return;
    const next = offset > 0.2 ? position + 1 : position;
    if (next !== indexRef.current) {
      indexRef.current = next;
      setIndex(next);
    }
  }, []);

  const navigate = useCallback((name: string) => {
    const next = ROUTES.findIndex((r) => r.name === name);
    if (next < 0 || next === indexRef.current) return;
    tapNavRef.current = true;
    indexRef.current = next;
    setIndex(next);
    pagerRef.current?.setPage(next);
  }, []);

  const tabBarProps = {
    state: {
      index,
      routes: ROUTES.map((r) => ({ key: r.key, name: r.name, params: undefined })),
    },
    descriptors: Object.fromEntries(
      ROUTES.map((r) => [
        r.key,
        { options: { title: r.name.charAt(0).toUpperCase() + r.name.slice(1), tabBarLabel: r.name.charAt(0).toUpperCase() + r.name.slice(1) } },
      ]),
    ),
    navigation: {
      navigate: (name: string) => navigate(name),
      emit: () => ({ defaultPrevented: false }),
    },
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <PagerView
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={indexForPath(pathname)}
        onPageSelected={onPageSelected}
        onPageScroll={onPageScroll}
        overdrag={false}
      >
        <View key="index" style={{ flex: 1 }}>
          <HomeScreen />
        </View>
        <View key="saved" style={{ flex: 1 }}>
          <SavedScreen />
        </View>
        <View key="settings" style={{ flex: 1 }}>
          <SettingsScreen />
        </View>
      </PagerView>
      <MaterialYouTabBar {...tabBarProps} />
    </View>
  );
}
