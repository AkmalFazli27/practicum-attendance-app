import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';

import { usePreferences } from '@/context/PreferencesContext';
import {
  fontFamily,
  radius,
  spacing,
  type ThemeColors,
} from '@/theme/tokens';

export interface DropdownOption {
  label: string;
  value: string;
  subtitle?: string;
}

export interface DropdownSelectProps {
  label: string;
  value: string;
  placeholder?: string;
  options: DropdownOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
}

/**
 * Komponen dropdown reusable untuk memilih satu nilai dari daftar.
 * Membuka daftar pilihan rapi di tengah layar agar tidak tertutup sheet bawah.
 */
export function DropdownSelect({
  label,
  value,
  placeholder = 'Pilih…',
  options,
  onSelect,
  disabled = false,
}: DropdownSelectProps) {
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const s = useMemo(() => buatGaya(tc), [tc]);
  const [open, setOpen] = useState(false);

  const selected = options.find((o) => o.value === value);

  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          s.dropdownTrigger,
          disabled && { opacity: 0.55 },
          pressed && s.pressed,
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={[
              s.dropdownValue,
              !selected && { color: tc.textMuted, fontFamily: fontFamily.regular },
            ]}
            numberOfLines={1}
          >
            {selected ? selected.label : placeholder}
          </Text>
          {selected?.subtitle ? (
            <Text style={s.dropdownSub} numberOfLines={1}>
              {selected.subtitle}
            </Text>
          ) : null}
        </View>
        <ChevronDown size={18} color={tc.textSecondary} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={s.centerBackdrop} onPress={() => setOpen(false)}>
          <Pressable
            style={s.dropdownDialog}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={s.dialogTitle}>{label}</Text>
            <ScrollView
              style={s.optionsScroll}
              showsVerticalScrollIndicator={false}
            >
              {options.map((opt) => {
                const aktif = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    onPress={() => {
                      onSelect(opt.value);
                      setOpen(false);
                    }}
                    style={({ pressed }) => [
                      s.optionRow,
                      aktif && s.optionRowActive,
                      pressed && s.pressed,
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[
                          s.optionLabel,
                          aktif && s.optionLabelActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={s.optionSub}>{opt.subtitle}</Text>
                      ) : null}
                    </View>
                    {aktif ? (
                      <View style={s.checkBadge}>
                        <Check size={13} color={tc.onPrimary} strokeWidth={3} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              style={({ pressed }) => [s.closeBtn, pressed && s.pressed]}
            >
              <Text style={s.closeBtnText}>{isEn ? 'Close' : 'Tutup'}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    fieldWrap: {
      gap: 6,
    },
    fieldLabel: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
      marginLeft: 4,
    },
    dropdownTrigger: {
      minHeight: 48,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      paddingHorizontal: 15,
      paddingVertical: 9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    dropdownValue: {
      fontSize: 14,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    dropdownSub: {
      fontSize: 11.5,
      fontFamily: fontFamily.regular,
      color: w.textMuted,
      marginTop: 1,
    },
    centerBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.s5,
    },
    dropdownDialog: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: w.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: w.border,
      padding: 20,
      gap: 12,
    },
    dialogTitle: {
      fontSize: 16,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      textAlign: 'center',
    },
    optionsScroll: {
      maxHeight: 290,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderBottomWidth: 1,
      borderBottomColor: w.border,
    },
    optionRowActive: {
      backgroundColor: w.sesiDibukaBg,
    },
    optionLabel: {
      fontSize: 14,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    optionLabelActive: {
      color: w.sesiDibukaFg,
    },
    optionSub: {
      fontSize: 11.5,
      color: w.textMuted,
    },
    checkBadge: {
      width: 22,
      height: 22,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeBtn: {
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    closeBtnText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    pressed: {
      opacity: 0.8,
    },
  });
