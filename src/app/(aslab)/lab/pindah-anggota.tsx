import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
import {
  ArrowLeft,
  ArrowLeftRight,
  Info,
  Search,
} from 'lucide-react-native';

import {
  ConfirmDialogModal,
  DropdownSelect,
  type DropdownOption,
} from '@/components/aslab/lab/AslabUi';
import {
  DAFTAR_HARI_EN,
  DAFTAR_HARI_ID,
  useAslabStore,
  type IndeksHari,
} from '@/components/aslab/lab/aslabStore';
import { EmptyState, FilterChip, useToast } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { Keanggotaan } from '@/data/dummy';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';
import { inisialNama } from '@/utils/format';

/**
 * Layar Pindah Kelas Praktikan / Asprak (FR-32).
 * Business Rule Ketat:
 * - Anggota harus sudah terdaftar di kelas suatu mata kuliah.
 * - Perpindahan HANYA dapat dilakukan ke kelas lain dalam Mata Kuliah yang SAMA
 *   (contoh: Basis Data B1 -> Basis Data B2 / C1 / C2).
 */
export default function PindahAnggotaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);
  const s = useMemo(() => buatGaya(tc), [tc]);

  const { currentUser, users } = useSession();
  const { kelasList, keanggotaanAll, pindahKelasAnggota } = useAslabStore();

  const [filterMk, setFilterMk] = useState<string>('ALL');
  const [filterKelasId, setFilterKelasId] = useState<string>('ALL');
  const [filterPeran, setFilterPeran] = useState<'praktikan' | 'asprak'>(
    'praktikan',
  );
  const [queryCari, setQueryCari] = useState('');

  // Modal pilih tujuan & konfirmasi
  const [selectedItem, setSelectedItem] = useState<Keanggotaan | null>(null);
  const [tujuanKelasId, setTujuanKelasId] = useState<string>('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [memindahkan, setMemindahkan] = useState(false);

  const userMap = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users],
  );
  const kelasMap = useMemo(
    () => new Map(kelasList.map((k) => [k.id, k])),
    [kelasList],
  );

  const namaHari = (h: IndeksHari) =>
    isEn ? DAFTAR_HARI_EN[h] : DAFTAR_HARI_ID[h];

  const filterMkOptions = useMemo<DropdownOption[]>(() => {
    const daftar = Array.from(new Set(kelasList.map((k) => k.mataKuliah))).sort(
      (a, b) => a.localeCompare(b),
    );
    return [
      { label: tx('Semua Mata Kuliah', 'All Courses'), value: 'ALL' },
      ...daftar.map((mk) => ({ label: mk, value: mk })),
    ];
  }, [kelasList, isEn]);

  const filterKelasOptions = useMemo<DropdownOption[]>(() => {
    const subset =
      filterMk === 'ALL'
        ? kelasList
        : kelasList.filter((k) => k.mataKuliah === filterMk);
    return [
      {
        label: tx('Semua Kelas Asal', 'All Source Classes'),
        value: 'ALL',
      },
      ...subset.map((k) => ({
        label: k.namaKelas,
        value: k.id,
        subtitle: `${k.ruanganLabNama} · ${namaHari(k.hariRutin)} ${k.jamMulai}`,
      })),
    ];
  }, [kelasList, filterMk, isEn]);

  const daftarAnggota = useMemo(() => {
    const q = queryCari.trim().toLowerCase();
    return keanggotaanAll
      .filter((k) => {
        const kls = kelasMap.get(k.labId);
        if (!kls) return false;
        if (filterMk !== 'ALL' && kls.mataKuliah !== filterMk) return false;
        if (filterKelasId !== 'ALL' && k.labId !== filterKelasId) return false;
        if (k.peran !== filterPeran) return false;
        if (!q) return true;
        const u = userMap.get(k.uid);
        return (
          (u?.nama ?? '').toLowerCase().includes(q) ||
          (u?.nim ?? '').toLowerCase().includes(q) ||
          (u?.email ?? '').toLowerCase().includes(q) ||
          kls.namaKelas.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const na = userMap.get(a.uid)?.nama ?? a.uid;
        const nb = userMap.get(b.uid)?.nama ?? b.uid;
        return na.localeCompare(nb);
      });
  }, [
    keanggotaanAll,
    kelasMap,
    filterMk,
    filterKelasId,
    filterPeran,
    queryCari,
    userMap,
  ]);

  // Business Rule: HANYA kelas pada Mata Kuliah yang SAMA
  const tujuanOptions = useMemo<DropdownOption[]>(() => {
    if (!selectedItem) return [];
    const sudahIkutIds = new Set(
      keanggotaanAll
        .filter((k) => k.uid === selectedItem.uid)
        .map((k) => k.labId),
    );
    const klsAsal = kelasMap.get(selectedItem.labId);
    if (!klsAsal) return [];
    const mkAsal = klsAsal.mataKuliah.trim().toLowerCase();

    return kelasList
      .filter(
        (k) =>
          k.id !== selectedItem.labId &&
          k.mataKuliah.trim().toLowerCase() === mkAsal &&
          !sudahIkutIds.has(k.id),
      )
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas))
      .map((k) => ({
        label: k.namaKelas,
        value: k.id,
        subtitle: `${k.ruanganLabNama} · ${namaHari(k.hariRutin)} ${k.jamMulai}–${k.jamSelesai}`,
      }));
  }, [selectedItem, keanggotaanAll, kelasList, kelasMap, isEn]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const handlePilihMk = (mk: string) => {
    setFilterMk(mk);
    setFilterKelasId('ALL');
  };

  const bukaPilihTujuan = (item: Keanggotaan) => {
    const klsAsal = kelasMap.get(item.labId);
    if (!klsAsal) return;
    const sudahIkutIds = new Set(
      keanggotaanAll.filter((k) => k.uid === item.uid).map((k) => k.labId),
    );
    const mkAsal = klsAsal.mataKuliah.trim().toLowerCase();
    const kandidat = kelasList
      .filter(
        (k) =>
          k.id !== item.labId &&
          k.mataKuliah.trim().toLowerCase() === mkAsal &&
          !sudahIkutIds.has(k.id),
      )
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas))[0];

    setSelectedItem(item);
    setTujuanKelasId(kandidat?.id ?? '');
  };

  const eksekusiPindah = async () => {
    if (!selectedItem || !tujuanKelasId || memindahkan) return;
    setMemindahkan(true);
    try {
      const res = await pindahKelasAnggota(
        selectedItem.uid,
        selectedItem.labId,
        tujuanKelasId,
      );
      setConfirmOpen(false);
      if (!res.ok) {
        showToast(res.alasan);
        return;
      }
      const nama = userMap.get(selectedItem.uid)?.nama ?? selectedItem.uid;
      const tujuan = kelasMap.get(tujuanKelasId)?.namaKelas ?? tujuanKelasId;
      setSelectedItem(null);
      setTujuanKelasId('');
      showToast(
        tx(
          `${nama} dipindahkan ke ${tujuan}.`,
          `${nama} transferred to ${tujuan}.`,
        ),
      );
    } finally {
      setMemindahkan(false);
    }
  };

  const namaTerpilih = selectedItem
    ? userMap.get(selectedItem.uid)?.nama ?? selectedItem.uid
    : '';
  const klsAsalObj = selectedItem ? kelasMap.get(selectedItem.labId) : undefined;
  const namaAsal = klsAsalObj?.namaKelas ?? selectedItem?.labId ?? '';
  const namaTujuan = tujuanKelasId
    ? kelasMap.get(tujuanKelasId)?.namaKelas ?? tujuanKelasId
    : '';

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx('Kembali', 'Back')}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(aslab)/lab/kelola-kelas' as any);
          }}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.topBarTitle} numberOfLines={1}>
          {tx('Pindah Kelas Praktikum', 'Transfer Practicum Class')}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            s.content,
            { paddingBottom: Math.max(insets.bottom, 24) + 24 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.infoNotice}>
            <Info size={15} color={tc.sesiDibukaFg} />
            <Text style={s.infoNoticeText}>
              {tx(
                'Pindah kelas hanya berlaku bagi anggota terdaftar ke kelas lain pada mata kuliah yang sama.',
                'Transfers only apply to enrolled members moving to another class in the same course.',
              )}
            </Text>
          </View>

          {/* 2 Dropdown Filter (Mata Kuliah & Kelas Asal) + Cari + Peran */}
          <View style={s.filterCard}>
            <DropdownSelect
              label={tx('Mata Kuliah', 'Course')}
              value={filterMk}
              options={filterMkOptions}
              onSelect={handlePilihMk}
            />

            <DropdownSelect
              label={tx('Kelas Asal', 'Source Class')}
              value={filterKelasId}
              options={filterKelasOptions}
              onSelect={setFilterKelasId}
            />

            <View style={s.searchWrap}>
              <Search size={15} color={tc.textMuted} />
              <TextInput
                value={queryCari}
                onChangeText={setQueryCari}
                placeholder={tx(
                  'Cari nama atau NIM…',
                  'Search name or NIM…',
                )}
                placeholderTextColor={tc.textMuted}
                style={s.searchInput}
              />
            </View>

            <View style={s.roleFilterRow}>
              <FilterChip
                label={tx('Praktikan', 'Students')}
                aktif={filterPeran === 'praktikan'}
                onPress={() => setFilterPeran('praktikan')}
              />
              <FilterChip
                label={tx('Asprak', 'Assistants')}
                aktif={filterPeran === 'asprak'}
                onPress={() => setFilterPeran('asprak')}
              />
            </View>
          </View>

          {daftarAnggota.length === 0 ? (
            <EmptyState
              judul={tx('Tidak ada anggota terdaftar', 'No enrolled members')}
              pesan={tx(
                'Belum ada anggota terdaftar yang sesuai dengan filter mata kuliah dan kelas asal.',
                'No enrolled members match the selected course and class filter.',
              )}
            />
          ) : (
            <View style={s.list}>
              {daftarAnggota.map((item) => {
                const user = userMap.get(item.uid);
                const kelasAsal = kelasMap.get(item.labId);
                const nama = user?.nama ?? item.uid;
                return (
                  <View key={item.id} style={s.memberCard}>
                    <View style={s.avatar}>
                      <Text style={s.avatarText}>{inisialNama(nama)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={s.memberName} numberOfLines={1}>
                        {nama}
                      </Text>
                      <Text style={s.memberMeta} numberOfLines={1}>
                        {user?.nim || user?.email || '-'}
                      </Text>
                      <Text style={s.memberClass} numberOfLines={1}>
                        {kelasAsal?.namaKelas ?? item.labId}
                      </Text>
                    </View>

                    <Pressable
                      onPress={() => bukaPilihTujuan(item)}
                      style={({ pressed }) => [s.moveBtn, pressed && s.pressed]}
                    >
                      <ArrowLeftRight size={13} color={tc.onPrimary} />
                      <Text style={s.moveBtnText}>{tx('Pindah', 'Move')}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Dialog Pilih Kelas Tujuan (Khusus Mata Kuliah yang Sama) */}
      <Modal
        visible={Boolean(selectedItem) && !confirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedItem(null)}
      >
        <Pressable
          style={s.centerOverlay}
          onPress={() => setSelectedItem(null)}
        >
          <Pressable
            style={s.centerDialog}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={s.dialogTitle}>
              {tx('Pilih Kelas Tujuan', 'Select Destination Class')}
            </Text>

            <View style={s.summaryBox}>
              <Text style={s.memberName}>{namaTerpilih}</Text>
              <Text style={s.memberMeta}>
                {tx('Kelas asal:', 'Current class:')}{' '}
                <Text
                  style={{ fontFamily: fontFamily.bold, color: tc.textPrimary }}
                >
                  {namaAsal}
                </Text>
              </Text>
            </View>

            {tujuanOptions.length === 0 ? (
              <Text style={s.emptyText}>
                {tx(
                  `Belum ada kelas ${klsAsalObj?.mataKuliah ?? ''} lainnya. Buat kelas ${klsAsalObj?.mataKuliah ?? ''} baru terlebih dahulu.`,
                  `No other ${klsAsalObj?.mataKuliah ?? ''} classes available. Create another class in this course first.`,
                )}
              </Text>
            ) : (
              <DropdownSelect
                label={tx(
                  `Kelas Tujuan (${klsAsalObj?.mataKuliah ?? ''})`,
                  `Destination Class (${klsAsalObj?.mataKuliah ?? ''})`,
                )}
                value={tujuanKelasId}
                options={tujuanOptions}
                onSelect={setTujuanKelasId}
              />
            )}

            <View style={s.dialogActions}>
              <Pressable
                onPress={() => setSelectedItem(null)}
                style={s.cancelBtn}
              >
                <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                disabled={!tujuanKelasId}
                onPress={() => setConfirmOpen(true)}
                style={[s.confirmBtn, !tujuanKelasId && { opacity: 0.45 }]}
              >
                <Text style={s.confirmBtnText}>
                  {tx('Lanjut Pindah', 'Continue')}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmDialogModal
        visible={confirmOpen}
        tone="confirm"
        loading={memindahkan}
        title={tx('Konfirmasi Pindah Kelas?', 'Confirm Class Transfer?')}
        message={tx(
          `Pindahkan ${namaTerpilih} dari ${namaAsal} ke ${namaTujuan}? Jadwal dan sesi tidak ikut berubah.`,
          `Move ${namaTerpilih} from ${namaAsal} to ${namaTujuan}? Schedules and sessions remain unchanged.`,
        )}
        confirmLabel={tx('Ya, Pindahkan', 'Yes, Transfer')}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void eksekusiPindah()}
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
      backgroundColor: w.background,
      borderBottomWidth: 1,
      borderBottomColor: w.border,
      zIndex: 10,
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
      gap: 14,
    },
    infoNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: 16,
      backgroundColor: w.sesiDibukaBg,
      borderWidth: 1,
      borderColor: w.radiusInsideBorder,
    },
    infoNoticeText: {
      ...tipe.caption,
      color: w.sesiDibukaFg,
      flex: 1,
      lineHeight: 18,
    },
    filterCard: {
      backgroundColor: w.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: w.border,
      padding: 14,
      gap: 10,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 44,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      paddingHorizontal: 12,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      fontSize: 13.5,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    roleFilterRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    list: { gap: 10 },
    memberCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: w.graphite,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: 13,
      fontFamily: fontFamily.bold,
      color: w.primary,
    },
    memberName: {
      fontSize: 14.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    memberMeta: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
    },
    memberClass: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.sesiDibukaFg,
    },
    moveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
    },
    moveBtnText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    centerOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 20, 0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
    },
    centerDialog: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: w.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: w.border,
      padding: 20,
      gap: 14,
    },
    dialogTitle: {
      fontSize: 17,
      fontFamily: fontFamily.extrabold,
      color: w.textPrimary,
    },
    summaryBox: {
      backgroundColor: w.surfaceMuted,
      borderRadius: 14,
      padding: 12,
      gap: 4,
    },
    emptyText: {
      ...tipe.caption,
      color: w.textMuted,
      textAlign: 'center',
      paddingVertical: 10,
    },
    dialogActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
    cancelBtn: {
      flex: 1,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    confirmBtn: {
      flex: 1.3,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmBtnText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
