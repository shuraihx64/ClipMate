import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

export interface SettingRowProps {
  title: string;
  description?: string;
  /** Leading icon rendered to the left of the label. */
  icon?: React.ReactNode;
  /** Right-hand control (switch, chevron, value chip). */
  accessory?: React.ReactNode;
  onPress?: () => void;
  /** Renders a hairline above the row when it is not the first in a group. */
  divider?: boolean;
  disabled?: boolean;
}

/** One settings entry: label, explanation, control. */
export function SettingRow({
  title,
  description,
  icon,
  accessory,
  onPress,
  divider = false,
  disabled = false,
}: SettingRowProps) {
  const content = (
    <>
      {icon ? <View className="items-center justify-center">{icon}</View> : null}
      <View className="flex-1 gap-1">
        <Text variant="body" className="font-medium">
          {title}
        </Text>
        {description ? (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        ) : null}
      </View>
      {accessory}
    </>
  );

  const body = (
    <View
      className={`flex-row items-center gap-3 px-4 py-3.5 ${divider ? 'border-t border-line' : ''} ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {content}
    </View>
  );

  if (!onPress) {
    return body;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="active:bg-surface-alt"
    >
      {body}
    </Pressable>
  );
}
