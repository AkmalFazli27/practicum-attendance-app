import React, { useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CheckCircle2 } from 'lucide-react-native';

import { usePreferences } from '@/context/PreferencesContext';
import {
  fontFamily,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';

export type FaseSimpanKelas = 'idle' | 'saving' | 'success';

export interface SimpanKelasModalProps {
  fase: FaseSimpanKelas;
  judulLoading: string;
  subLoading: string;
  /** 0..100; bila diberikan akan menampilkan progress bar */
  persenProgress?: number;
  judulSukses: string;
  subSukses: string;
  labelTombolSukses: string;
  onLanjutSukses: () => void;
}

/**
 * Overlay pop-up penuh (tanpa portal Modal agar langsung tampil tanpa kedip di Web,
 * Android, maupun iOS) dengan animasi spring untuk status Loading -> Berhasil.
 */
export function SimpanKelasModal({
  fase,
  judulLoading,
  subLoading,
  persenProgress,
  judulSukses,
  subSukses,
  labelTombolSukses,
  onLanjutSukses,
}: SimpanKelasModalProps) {
  const { themeColors } = usePreferences();
  const s = useMemo(() => buatGaya(themeColors), [themeColors]);
  const scaleCard = useRef(new Animated.Value(0.92)).current;
  const scaleIcon = useRef(new Animated.Value(0.5)).current;
  const useNative = Platform.OS !== 'web';

  useEffect(() => {
    if (fase === 'idle') return;
    scaleCard.setValue(0.92);
    Animated.spring(scaleCard, {
      toValue: 1,
      friction: 7,
      tension: 130,
      useNativeDriver: useNative,
    }).start();
  }, [fase, scaleCard, useNative]);

  useEffect(() => {
    if (fase !== 'success') return;
    scaleIcon.setValue(0.45);
    Animated.spring(scaleIcon, {
      toValue: 1,
      friction: 5,
      tension: 150,
      useNativeDriver: useNative,
    }).start();
  }, [fase, scaleIcon, useNative]);

  if (fase === 'idle') return null;

  return (
    <View style={s.overlay} pointerEvents="auto">
      <Animated.View
        style={[s.card, { transform: [{ scale: scaleCard }] }]}
      >
        {fase === 'saving' ? (
          <>
            <View style={s.iconCircleLoading}>
              <ActivityIndicator size="large" color={themeColors.primary} />
            </View>
            <Text style={s.title}>{judulLoading}</Text>
            <Text style={s.sub}>{subLoading}</Text>
            {typeof persenProgress === 'number' ? (
              <View style={s.progressTrack}>
                <View
                  style={[
                    s.progressFill,
                    {
                      width: `${Math.min(100, Math.max(12, Math.round(persenProgress)))}%`,
                    },
                  ]}
                />
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Animated.View
              style={[
                s.iconCircleSuccess,
                { transform: [{ scale: scaleIcon }] },
              ]}
            >
              <CheckCircle2
                size={38}
                color={themeColors.sesiDibukaFg}
                strokeWidth={2.5}
              />
            </Animated.View>
            <Text style={s.title}>{judulSukses}</Text>
            <Text style={s.sub}>{subSukses}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={onLanjutSukses}
              style={({ pressed }) => [s.actionBtn, pressed && s.pressed]}
            >
              <Text style={s.actionText}>{labelTombolSukses}</Text>
            </Pressable>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 9999,
      elevation: 50,
      backgroundColor: 'rgba(15, 23, 42, 0.56)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.s5,
    },
    card: {
      width: '100%',
      maxWidth: 340,
      borderRadius: 28,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
      paddingHorizontal: 24,
      paddingVertical: 26,
      alignItems: 'center',
      gap: 10,
    },
    iconCircleLoading: {
      width: 68,
      height: 68,
      borderRadius: radius.pill,
      backgroundColor: w.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    iconCircleSuccess: {
      width: 72,
      height: 72,
      borderRadius: radius.pill,
      backgroundColor: w.sesiDibukaBg,
      borderWidth: 1.5,
      borderColor: w.radiusInsideBorder,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    title: {
      fontSize: 17,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      textAlign: 'center',
    },
    sub: {
      ...tipe.caption,
      color: w.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
    },
    progressTrack: {
      width: '100%',
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      overflow: 'hidden',
      marginTop: 4,
    },
    progressFill: {
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: w.primary,
    },
    actionBtn: {
      marginTop: 6,
      width: '100%',
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
