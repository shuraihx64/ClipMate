import { Search, X } from 'lucide-react-native';
import { Pressable, TextInput, View } from 'react-native';

import { OptionChips } from '@/components/settings/option-chips';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { SavedPlatformFilter, SavedSort } from '@/features/saved/filter-saved';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

const PLATFORM_OPTIONS: { value: SavedPlatformFilter; label: string }[] = [
  { value: 'all', label: 'All' },
];

const SORT_OPTIONS: readonly { value: SavedSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'largest', label: 'Largest' },
  { value: 'title', label: 'Title' },
];

export interface SavedControlsProps {
  query: string;
  onQueryChange: (value: string) => void;
  platform: SavedPlatformFilter;
  onPlatformChange: (value: SavedPlatformFilter) => void;
  sort: SavedSort;
  onSortChange: (value: SavedSort) => void;
}

/** Search, platform filter, and sort controls for the Saved library. */
export function SavedControls({
  query,
  onQueryChange,
  platform,
  onPlatformChange,
  sort,
  onSortChange,
}: SavedControlsProps): React.ReactElement {
  const { palette } = useResolvedTheme();

  return (
    <View className="gap-2.5 pt-1">
      <View className="flex-row items-center gap-2 rounded-control border border-line bg-surface px-3">
        <Search size={16} color={palette.fgMuted} />
        <TextInput
          accessibilityLabel="Search saved videos"
          value={query}
          onChangeText={onQueryChange}
          placeholder="Search title or creator"
          placeholderTextColor={palette.fgMuted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="min-h-[48px] flex-1 py-2.5 text-sm text-fg"
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => onQueryChange('')}
            className="min-h-[48px] min-w-[48px] items-center justify-center"
          >
            <X size={16} color={palette.fgMuted} />
          </Pressable>
        ) : null}
      </View>

      <SegmentedControl
        accessibilityLabel="Filter by platform"
        options={PLATFORM_OPTIONS}
        value={platform}
        onChange={onPlatformChange}
      />

      <OptionChips
        accessibilityLabel="Sort saved videos"
        options={SORT_OPTIONS}
        value={sort}
        onChange={onSortChange}
      />
    </View>
  );
}


