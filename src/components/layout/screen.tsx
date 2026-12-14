import { View, type ViewProps } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

export interface ScreenProps extends ViewProps {
  className?: string;
  /** Safe-area edges to inset. Bottom is owned by the tab bar. */
  edges?: readonly Edge[];
}

/** Page wrapper: background token, safe-area insets, consistent padding. */
export function Screen({ className, edges = ['top'], children, ...props }: ScreenProps) {
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <View className={`flex-1 px-4 ${className ?? ''}`} {...props}>
        {children}
      </View>
    </SafeAreaView>
  );
}
