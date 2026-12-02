import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';

import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';

export default function AsistenLayout() {
  const { currentUser, loading } = useSession();
  const { themeColors } = usePreferences();

  // Hanya tampilkan spinner layar penuh saat boot awal sebelum user tersedia;
  // saat pull-to-refresh jangan pernah unmount Stack/Tabs agar bottom bar & tab aktif tetap utuh.
  if (loading && !currentUser) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: themeColors.background },
        ]}
      >
        <ActivityIndicator size="large" color={themeColors.primary} />
      </View>
    );
  }

  if (!currentUser) {
    return <Redirect href="/" />;
  }

  if (currentUser.peran !== 'asisten') {
    return <Redirect href={'/beranda-praktikan' as any} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: themeColors.background },
      }}
    />
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
