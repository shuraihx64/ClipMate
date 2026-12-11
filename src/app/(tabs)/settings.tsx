import { Bolt } from 'lucide-react-native';

import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { SettingsContent } from '@/components/settings/settings-content';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export default function SettingsScreen() {
  const { palette } = useResolvedTheme();

  return (
    <Screen>
      <AppHeader
        title="Settings"
        gap={4}
        icon={
          <Bolt size={24} color={palette.primary} strokeWidth={2} />
        }
      />
      <SettingsContent />
    </Screen>
  );
}
