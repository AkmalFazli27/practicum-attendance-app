import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2 } from 'lucide-react-native';

import { usePreferences } from '@/context/PreferencesContext';
import {
  fontFamily,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';

export { DropdownSelect } from '@/components/ui/DropdownSelect';
export type {
  DropdownOption,
  DropdownSelectProps,
} from '@/components/ui/DropdownSelect';

export interface ConfirmDialogModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'confirm' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog konfirmasi reusable yang selalu tampil tepat di TENGAH layar
 * (dipakai untuk konfirmasi Hapus maupun konfirmasi Simpan Perubahan / Edit).
 */
export function ConfirmDialogModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'confirm',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogModalProps) {
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const s = useMemo(() => buatGaya(tc), [tc]);

  const isDanger = tone === 'danger';
  const labelYa =
    confirmLabel ??
    (isDanger
      ? isEn
        ? 'Yes, Delete'
        : 'Ya, Hapus'
      : isEn
        ? 'Yes, Save'
        : 'Ya, Ubah');
  const labelBatal = cancelLabel ?? (isEn ? 'Cancel' : 'Batal');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!loading) onCancel();
      }}
    >
      <Pressable
        style={s.centerBackdrop}
        onPress={() => {
          if (!loading) onCancel();
        }}
      >
        <Pressable
          style={s.confirmCard}
          onPress={(e) => e.stopPropagation()}
        >
          <View
            style={[
              s.confirmIconWrap,
              isDanger ? s.confirmIconDanger : s.confirmIconPrimary,
            ]}
          >
            {isDanger ? (
              <AlertTriangle size={22} color={tc.errorFg} />
            ) : (
              <CheckCircle2 size={22} color={tc.sesiDibukaFg} />
            )}
          </View>

          <Text style={s.confirmTitle}>{title}</Text>
          <Text style={s.confirmMessage}>{message}</Text>

          <View style={s.confirmBtnRow}>
            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={onCancel}
              style={({ pressed }) => [s.cancelBtn, pressed && s.pressed]}
            >
              <Text style={s.cancelBtnText}>{labelBatal}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={onConfirm}
              style={({ pressed }) => [
                s.confirmBtn,
                isDanger ? s.confirmBtnDanger : s.confirmBtnPrimary,
                loading && { opacity: 0.55 },
                pressed && s.pressed,
              ]}
            >
              <Text
                style={[
                  s.confirmBtnText,
                  isDanger ? { color: '#FFFFFF' } : { color: tc.onPrimary },
                ]}
              >
                {loading ? (isEn ? 'Processing…' : 'Memproses…') : labelYa}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    centerBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.s5,
    },
    // Confirm Dialog (Centered)
    confirmCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: w.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: w.border,
      paddingHorizontal: 22,
      paddingVertical: 24,
      alignItems: 'center',
      gap: 12,
    },
    confirmIconWrap: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    confirmIconPrimary: {
      backgroundColor: w.sesiDibukaBg,
    },
    confirmIconDanger: {
      backgroundColor: w.errorBg,
    },
    confirmTitle: {
      ...tipe.h2,
      fontSize: 18,
      color: w.textPrimary,
      textAlign: 'center',
    },
    confirmMessage: {
      ...tipe.body,
      fontSize: 13.5,
      lineHeight: 20,
      color: w.textSecondary,
      textAlign: 'center',
    },
    confirmBtnRow: {
      flexDirection: 'row',
      gap: 10,
      width: '100%',
      marginTop: 8,
    },
    cancelBtn: {
      flex: 1,
      height: 46,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 13.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    confirmBtn: {
      flex: 1.2,
      height: 46,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmBtnPrimary: {
      backgroundColor: w.primary,
    },
    confirmBtnDanger: {
      backgroundColor: w.errorFg,
    },
    confirmBtnText: {
      fontSize: 13.5,
      fontFamily: fontFamily.bold,
    },
    pressed: {
      opacity: 0.8,
    },
  });
