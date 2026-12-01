import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { usePreferences } from '@/context/PreferencesContext';
import { layout, radius, spacing } from '@/theme/tokens';

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Blok skeleton tunggal dengan animasi pulse lembut (mendukung Light & Dark mode).
 */
export function SkeletonBox({
  width = '100%',
  height,
  borderRadius = 10,
  style,
}: SkeletonBoxProps) {
  const { themeColors } = usePreferences();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: themeColors.surfaceMuted,
          opacity,
        },
        style,
      ]}
    />
  );
}

/**
 * Skeleton preset untuk layar dashboard (Beranda Aslab / Asisten / Praktikan).
 */
export function DashboardSkeleton() {
  const { themeColors } = usePreferences();
  return (
    <View
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      accessibilityRole="progressbar"
    >
      <View style={styles.headerBlock}>
        <SkeletonBox width={80} height={14} borderRadius={7} />
        <SkeletonBox width={180} height={28} borderRadius={10} />
      </View>

      <View style={styles.pillRow}>
        <SkeletonBox width={68} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={82} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={74} height={34} borderRadius={radius.pill} />
      </View>

      <SkeletonBox width="100%" height={146} borderRadius={24} />

      <SkeletonBox width={130} height={18} borderRadius={8} />

      <View
        style={[
          styles.card,
          { backgroundColor: themeColors.surface, borderColor: themeColors.border },
        ]}
      >
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.row,
              i > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border },
            ]}
          >
            <SkeletonBox width={40} height={40} borderRadius={13} />
            <View style={styles.rowText}>
              <SkeletonBox width="52%" height={14} borderRadius={7} />
              <SkeletonBox width="78%" height={12} borderRadius={6} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Skeleton preset untuk halaman Denda & Keuangan.
 */
export function DendaSkeleton() {
  const { themeColors } = usePreferences();
  return (
    <View
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      accessibilityRole="progressbar"
    >
      <SkeletonBox width={170} height={26} borderRadius={10} />

      <View style={styles.pillRow}>
        <SkeletonBox width={68} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={82} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={74} height={34} borderRadius={radius.pill} />
      </View>

      <SkeletonBox width="100%" height={206} borderRadius={24} />

      <View style={styles.pillRow}>
        <SkeletonBox width={72} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={96} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={78} height={34} borderRadius={radius.pill} />
        <SkeletonBox width={68} height={34} borderRadius={radius.pill} />
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: themeColors.surface, borderColor: themeColors.border },
        ]}
      >
        <SkeletonBox width="100%" height={42} borderRadius={14} />
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.row,
              i > 0 && { borderTopWidth: 1, borderTopColor: themeColors.border },
            ]}
          >
            <SkeletonBox width={40} height={40} borderRadius={13} />
            <View style={styles.rowText}>
              <SkeletonBox width="48%" height={14} borderRadius={7} />
              <SkeletonBox width="72%" height={12} borderRadius={6} />
            </View>
            <View style={styles.rowRight}>
              <SkeletonBox width={64} height={14} borderRadius={7} />
              <SkeletonBox width={52} height={20} borderRadius={radius.pill} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Skeleton preset untuk daftar kartu (Notifikasi, Sesi, Rekap, dsb.).
 */
export function ListSkeleton({ count = 4 }: { count?: number }) {
  const { themeColors } = usePreferences();
  return (
    <View style={styles.listWrap} accessibilityRole="progressbar">
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.listItemCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <SkeletonBox width={40} height={40} borderRadius={13} />
          <View style={styles.rowText}>
            <SkeletonBox width="56%" height={14} borderRadius={7} />
            <SkeletonBox width="84%" height={12} borderRadius={6} />
            <SkeletonBox width="36%" height={10} borderRadius={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s5,
    gap: spacing.s4,
  },
  headerBlock: {
    gap: 8,
  },
  pillRow: {
    flexDirection: 'row',
    gap: spacing.s2,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: spacing.s4,
    gap: spacing.s3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s3,
    paddingVertical: 8,
  },
  rowText: {
    flex: 1,
    gap: 7,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  listWrap: {
    gap: spacing.s3,
  },
  listItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s3,
    padding: spacing.s4,
    borderRadius: radius.cardLg,
    borderWidth: 1,
  },
});
