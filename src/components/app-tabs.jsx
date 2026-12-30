import { NativeTabs } from 'expo-router/native-tabs';
import { useAppTheme } from '@/hooks/use-app-theme';

export default function AppTabs() {
  const { theme } = useAppTheme();

  return (
    <NativeTabs
      backgroundColor={theme.surface}
      indicatorColor={theme.track}
      labelStyle={{ default: { color: theme.textMuted }, selected: { color: theme.accent } }}
      iconColor={{ default: theme.textMuted, selected: theme.accent }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Ana Sayfa</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/home.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Label>Şarkılar</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/explore.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="lists">
        <NativeTabs.Trigger.Label>Listelerim</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          src={require('@/assets/images/tabIcons/lists.png')}
          renderingMode="template"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
