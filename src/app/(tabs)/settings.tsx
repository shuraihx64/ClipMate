import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { SettingsContent } from '@/components/settings/settings-content';

export default function SettingsScreen() {
  return (
    <Screen>
      <AppHeader title="Settings" subtitle="Defaults for every download" />
      <SettingsContent />
    </Screen>
  );
}
