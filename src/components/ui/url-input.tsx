import { ClipboardPaste, Link2, X } from 'lucide-react-native';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { cn } from '@/lib/utils/cn';

export interface UrlInputProps extends Omit<TextInputProps, 'style' | 'className'> {
  value: string;
  onChangeText: (value: string) => void;
  onPastePress?: () => void;
  onClearPress?: () => void;
  /** Validation message rendered underneath the field. */
  error?: string | null;
  placeholder?: string;
  disabled?: boolean;
}

/**
 * Single-line URL field sized for one-handed use. The paste affordance lives
 * inside the field because pasting is the primary entry path.
 */
export function UrlInput({
  value,
  onChangeText,
  onPastePress,
  onClearPress,
  error,
  placeholder = 'Paste a Facebook or TikTok link',
  disabled = false,
  ...props
}: UrlInputProps) {
  const { palette } = useResolvedTheme();

  return (
    <View className="gap-2">
      <View
        className={cn(
          'flex-row items-center gap-2 rounded-control border bg-surface px-3',
          error ? 'border-danger' : 'border-line',
          disabled && 'opacity-60',
        )}
      >
        <Link2 size={16} color={palette.fgMuted} />
        <TextInput
          accessibilityLabel="Video link"
          accessibilityHint="Paste a public Facebook or TikTok video URL"
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={palette.fgMuted}
          editable={!disabled}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          textContentType="URL"
          returnKeyType="go"
          className="min-h-[48px] flex-1 py-3 text-[15px] text-fg"
          {...props}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear link"
            accessibilityState={{ disabled }}
            hitSlop={8}
            disabled={disabled}
            onPress={onClearPress ?? (() => onChangeText(''))}
            className="p-1"
          >
            <X size={18} color={palette.fgMuted} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paste from clipboard"
            accessibilityState={{ disabled }}
            hitSlop={8}
            disabled={disabled}
            onPress={onPastePress}
            className="p-1"
          >
            <ClipboardPaste size={18} color={palette.primary} />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}


