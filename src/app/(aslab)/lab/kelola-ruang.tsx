import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Building2, MapPin } from 'lucide-react-native';

import { ConfirmDialogModal } from '@/components/aslab/lab/AslabUi';
import { useAslabStore } from '@/components/aslab/lab/aslabStore';
import { useToast } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';

const DEFAULT_RADIUS = 100;

/**
 * Fitur 1: Kelola Lab — Mengatur radius presensi per ruangan laboratorium fisik.
 */
export default function KelolaRuangLabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const { currentUser } = useSession();
  const { ruanganLabs, simpanRadiusRuang } = useAslabStore();
  const s = useMemo(() => buatGaya(tc), [tc]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [radiusInput, setRadiusInput] = useState<string>(
    String(DEFAULT_RADIUS),
  );
  const [alamatInput, setAlamatInput] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const activeId = selectedId || ruanganLabs[0]?.id || '';
  const activeRoom = ruanganLabs.find((r) => r.id === activeId);

  useEffect(() => {
    if (!activeRoom) return;
    const nilaiAwal =
      Number.isFinite(activeRoom.radius) && activeRoom.radius >= 0
        ? activeRoom.radius
        : DEFAULT_RADIUS;
    setRadiusInput(String(nilaiAwal));
    setAlamatInput(activeRoom.alamat);
  }, [activeRoom?.id]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const handleSelectRoom = (id: string) => {
    setSelectedId(id);
    const r = ruanganLabs.find((item) => item.id === id);
    if (r) {
      const nilaiRadius =
        Number.isFinite(r.radius) && r.radius >= 0 ? r.radius : DEFAULT_RADIUS;
      setRadiusInput(String(nilaiRadius));
      setAlamatInput(r.alamat);
    }
  };

  const mintaKonfirmasiSimpan = () => {
    if (!activeRoom || saving) return;
    const bersih = radiusInput.trim();
    const teksFinal = bersih === '' ? String(DEFAULT_RADIUS) : bersih;
    if (!/^\d+$/.test(teksFinal)) {
      showToast(
        tx(
          'Radius presensi harus berupa angka bukan negatif.',
          'Attendance radius must be a non-negative number.',
        ),
      );
      return;
    }
    const nilaiRadius = Number(teksFinal);
    if (!Number.isSafeInteger(nilaiRadius) || nilaiRadius < 0) {
      showToast(
        tx(
          'Radius presensi harus berupa angka bukan negatif.',
          'Attendance radius must be a non-negative number.',
        ),
      );
      return;
    }
    if (bersih === '') {
      setRadiusInput(String(DEFAULT_RADIUS));
    }
    setConfirmSaveOpen(true);
  };

  const handleSave = async () => {
    if (!activeRoom || saving) return;
    const bersih = radiusInput.trim();
    const nilaiRadius = bersih === '' ? DEFAULT_RADIUS : Number(bersih);
    setSaving(true);
    try {
      await simpanRadiusRuang(activeRoom.id, {
        radius: nilaiRadius,
        alamat: alamatInput.trim() || activeRoom.alamat,
      });
      setConfirmSaveOpen(false);
      showToast(
        tx(
          `Perubahan ${activeRoom.nama} (${nilaiRadius} m) berhasil disimpan.`,
          `${activeRoom.nama} (${nilaiRadius} m) changes saved.`,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.topBarTitle} numberOfLines={1}>
          {tx('Kelola Ruangan Lab', 'Manage Lab Rooms')}
        </Text>
        <View style={s.topBarSide} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            s.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
        >
          <Text style={s.sectionTitle}>
            {tx('Pilih Ruangan Laboratorium', 'Select Laboratory Room')}
          </Text>

          <View style={s.pillRow}>
            {ruanganLabs.map((room) => {
              const aktif = room.id === activeId;
              return (
                <Pressable
                  key={room.id}
                  accessibilityRole="button"
                  onPress={() => handleSelectRoom(room.id)}
                  style={({ pressed }) => [
                    s.roomPill,
                    aktif && s.roomPillActive,
                    pressed && s.pressed,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[s.roomPillText, aktif && s.roomPillTextActive]}
                  >
                    {room.nama}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {activeRoom ? (
            <>
              {/* Info Ruangan */}
              <View style={s.card}>
                <View style={s.roomHeader}>
                  <View style={s.roomIcon}>
                    <Building2 size={20} color={tc.onPrimary} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={s.cardTitle}>{activeRoom.nama}</Text>
                    <View style={s.coordRow}>
                      <MapPin size={12} color={tc.textMuted} />
                      <Text style={s.coordText}>
                        {activeRoom.lat.toFixed(6)}, {activeRoom.lng.toFixed(6)}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={s.label}>
                    {tx('Gedung / Detail Ruangan', 'Building / Room Address')}
                  </Text>
                  <TextInput
                    value={alamatInput}
                    onChangeText={setAlamatInput}
                    placeholder="Gedung E FSM UNDIP, Lantai 2"
                    placeholderTextColor={tc.textMuted}
                    style={s.input}
                  />
                </View>
              </View>

              {/* Kartu Radius Presensi */}
              <View style={s.card}>
                <Text style={s.cardTitle}>
                  {tx('Radius Presensi', 'Attendance Radius')}
                </Text>

                <View style={s.stepperRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      const parsed = parseInt(radiusInput, 10);
                      const cur = Number.isNaN(parsed)
                        ? DEFAULT_RADIUS
                        : parsed;
                      setRadiusInput(String(Math.max(0, cur - 10)));
                    }}
                    style={({ pressed }) => [
                      s.stepBtn,
                      pressed && s.pressed,
                    ]}
                  >
                    <Text style={s.stepBtnText}>- 10m</Text>
                  </Pressable>

                  <TextInput
                    value={radiusInput}
                    onChangeText={(txt) =>
                      setRadiusInput(txt.replace(/[^\d]/g, ''))
                    }
                    placeholder={String(DEFAULT_RADIUS)}
                    placeholderTextColor={tc.textMuted}
                    keyboardType="number-pad"
                    style={s.centerInput}
                  />

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      const parsed = parseInt(radiusInput, 10);
                      const cur = Number.isNaN(parsed)
                        ? DEFAULT_RADIUS
                        : parsed;
                      setRadiusInput(String(Math.max(0, cur + 10)));
                    }}
                    style={({ pressed }) => [
                      s.stepBtn,
                      pressed && s.pressed,
                    ]}
                  >
                    <Text style={s.stepBtnText}>+ 10m</Text>
                  </Pressable>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={mintaKonfirmasiSimpan}
                style={({ pressed }) => [
                  s.saveBtn,
                  saving && { opacity: 0.6 },
                  pressed && s.pressed,
                ]}
              >
                <Text style={s.saveBtnText}>
                  {saving
                    ? tx('Menyimpan…', 'Saving…')
                    : tx('Simpan Pengaturan Ruangan', 'Save Room Settings')}
                </Text>
              </Pressable>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialogModal
        visible={confirmSaveOpen}
        tone="confirm"
        loading={saving}
        title={tx(
          `Ubah Pengaturan ${activeRoom?.nama ?? 'Lab'}?`,
          `Update ${activeRoom?.nama ?? 'Lab'} Settings?`,
        )}
        message={tx(
          `Apakah Anda yakin ingin mengubah pengaturan ${activeRoom?.nama ?? ''} menjadi radius ${radiusInput || 0} meter?`,
          `Are you sure you want to update ${activeRoom?.nama ?? ''} with an attendance radius of ${radiusInput || 0} meters?`,
        )}
        confirmLabel={tx('Ya, Simpan', 'Yes, Save')}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => void handleSave()}
      />
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: w.background },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: layout.screenPadding,
      paddingVertical: spacing.s3,
    },
    backBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    topBarSide: { width: 44, height: 44 },
    topBarTitle: {
      ...tipe.h2,
      fontSize: 18,
      color: w.textPrimary,
      flex: 1,
      textAlign: 'center',
    },
    content: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: 540,
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s2,
      gap: 16,
    },
    sectionTitle: {
      ...tipe.cardTitle,
      color: w.textPrimary,
    },
    pillRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    roomPill: {
      flex: 1,
      minWidth: 72,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    roomPillActive: {
      backgroundColor: w.primarySoft,
      borderColor: w.primary,
    },
    roomPillText: {
      fontSize: 13,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    roomPillTextActive: {
      color: w.textPrimary,
      fontFamily: fontFamily.bold,
    },
    card: {
      width: '100%',
      overflow: 'hidden',
      backgroundColor: w.surface,
      borderColor: w.border,
      borderWidth: 1,
      borderRadius: 24,
      padding: 18,
      gap: 14,
    },
    roomHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    roomIcon: {
      width: 42,
      height: 42,
      borderRadius: 13,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      fontSize: 16,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    coordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    coordText: {
      ...tipe.micro,
      color: w.textMuted,
    },
    label: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
      marginLeft: 4,
    },
    input: {
      width: '100%',
      minWidth: 0,
      height: 48,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      paddingHorizontal: 14,
      fontSize: 14,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      width: '100%',
    },
    stepBtn: {
      flexShrink: 0,
      height: 46,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepBtnText: {
      fontSize: 13,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    centerInput: {
      flex: 1,
      minWidth: 0,
      height: 46,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      paddingHorizontal: 12,
      textAlign: 'center',
      fontSize: 18,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    saveBtn: {
      height: 54,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 4,
    },
    saveBtnText: {
      fontSize: 15,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
