import React, { useEffect, useMemo, useState } from 'react';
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
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  Edit3,
  MapPin,
  RefreshCw,
} from 'lucide-react-native';

import {
  ConfirmDialogModal,
  DropdownSelect,
  type DropdownOption,
} from '@/components/aslab/lab/AslabUi';
import {
  cariBentrokJadwalSesi,
  DAFTAR_HARI_EN,
  DAFTAR_HARI_ID,
  parseYmd,
  useAslabStore,
  type IndeksHari,
  type SesiPertemuan,
} from '@/components/aslab/lab/aslabStore';
import { PickerJam } from '@/components/asisten/PickerJam';
import { PickerTanggal } from '@/components/asisten/PickerTanggal';
import { EmptyState, useToast } from '@/components/ui';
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
import { formatTanggalSingkat } from '@/utils/format';

const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;
const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Fitur 4: Kelola Sesi
 * - Filter bersih memakai 2 Dropdown: Mata Kuliah & Kelas Praktikum.
 * - Bar Auto-Set ringkas & clean tanpa elemen ramai.
 * - Pemilih tanggal memakai kalender (PickerTanggal) & jam memakai PickerJam, modal otomatis menyesuaikan keyboard.
 */
export default function KelolaSesiScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kelasId: paramKelasId } = useLocalSearchParams<{ kelasId?: string }>();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const { currentUser } = useSession();
  const {
    ruanganLabs,
    kelasList,
    sesiAll,
    generateSesiOtomatisKelas,
    simpanSesiPertemuan,
  } = useAslabStore();

  const s = useMemo(() => buatGaya(tc), [tc]);

  const initialKelas = useMemo(
    () =>
      (paramKelasId ? kelasList.find((k) => k.id === paramKelasId) : null) ??
      kelasList[0] ??
      null,
    [paramKelasId, kelasList],
  );

  const [selectedMk, setSelectedMk] = useState<string>(
    initialKelas?.mataKuliah ?? '',
  );
  const [selectedKelasId, setSelectedKelasId] = useState<string>(
    initialKelas?.id ?? '',
  );

  // Sinkronkan pilihan awal saat daftar kelas baru dimuat dari Firestore
  useEffect(() => {
    if (kelasList.length === 0) return;
    if (paramKelasId) {
      const target = kelasList.find((k) => k.id === paramKelasId);
      if (target) {
        setSelectedMk(target.mataKuliah);
        setSelectedKelasId(target.id);
        return;
      }
    }
    if (!selectedMk || !kelasList.some((k) => k.mataKuliah === selectedMk)) {
      const first = kelasList[0];
      setSelectedMk(first.mataKuliah);
      setSelectedKelasId(first.id);
    }
  }, [paramKelasId, kelasList]);

  const mkOptions = useMemo<DropdownOption[]>(() => {
    const unik = Array.from(new Set(kelasList.map((k) => k.mataKuliah))).sort(
      (a, b) => a.localeCompare(b),
    );
    return unik.map((mk) => ({ label: mk, value: mk }));
  }, [kelasList]);

  const kelasByMk = useMemo(
    () =>
      selectedMk
        ? kelasList.filter((k) => k.mataKuliah === selectedMk)
        : kelasList,
    [kelasList, selectedMk],
  );

  const activeKelasId =
    kelasByMk.some((k) => k.id === selectedKelasId)
      ? selectedKelasId
      : kelasByMk[0]?.id ?? '';
  const activeKelas = kelasList.find((k) => k.id === activeKelasId) ?? null;

  const namaHari = (h: IndeksHari) =>
    isEn ? DAFTAR_HARI_EN[h] : DAFTAR_HARI_ID[h];

  const kelasOptions = useMemo<DropdownOption[]>(
    () =>
      kelasByMk.map((k) => ({
        label: k.namaKelas,
        value: k.id,
        subtitle: `${namaHari(k.hariRutin)} ${k.jamMulai}–${k.jamSelesai} · ${k.ruanganLabNama}`,
      })),
    [kelasByMk, isEn],
  );

  // Modal Auto-Set dari tanggal acuan
  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [tglAcuan, setTglAcuan] = useState('');

  // Modal Edit Sesi Individual
  const [editSesi, setEditSesi] = useState<SesiPertemuan | null>(null);
  const [topikInput, setTopikInput] = useState('');
  const [tanggalInput, setTanggalInput] = useState('');
  const [jamMulaiInput, setJamMulaiInput] = useState('');
  const [jamSelesaiInput, setJamSelesaiInput] = useState('');
  const [ruangInputId, setRuangInputId] = useState('');
  const [confirmSaveSesiOpen, setConfirmSaveSesiOpen] = useState(false);

  const sesiKelasIni = useMemo(() => {
    if (!activeKelas) return [];
    const byKelas = sesiAll.filter(
      (item) =>
        item.kelasId === activeKelas.id ||
        (item.namaPraktikum.toLowerCase() ===
          activeKelas.mataKuliah.toLowerCase() &&
          item.kelas.toLowerCase() === activeKelas.kodeKelas.toLowerCase()),
    );
    return [...byKelas].sort(
      (a, b) =>
        (a.pertemuanKe ?? 99) - (b.pertemuanKe ?? 99) ||
        a.tanggal.localeCompare(b.tanggal),
    );
  }, [activeKelas, sesiAll]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const handlePilihMk = (mk: string) => {
    setSelectedMk(mk);
    const firstKelas = kelasList.find((k) => k.mataKuliah === mk);
    if (firstKelas) {
      setSelectedKelasId(firstKelas.id);
    }
  };

  const bukaEditPertemuan = (item: SesiPertemuan) => {
    setEditSesi(item);
    setTopikInput(
      item.topik ||
        (item.pertemuanKe ? `Pertemuan ${item.pertemuanKe}` : 'Sesi Praktikum'),
    );
    setTanggalInput(item.tanggal);
    setJamMulaiInput(item.jamMulai);
    setJamSelesaiInput(item.jamSelesai);
    setRuangInputId(item.labId || activeKelas?.ruanganLabId || '');
  };

  const validasiInputSesi = () => {
    if (!editSesi || !activeKelas) return false;
    if (!RE_YMD.test(tanggalInput.trim())) {
      showToast(
        tx('Format tanggal wajib YYYY-MM-DD.', 'Date format must be YYYY-MM-DD.'),
      );
      return false;
    }
    if (
      !RE_JAM.test(jamMulaiInput.trim()) ||
      !RE_JAM.test(jamSelesaiInput.trim())
    ) {
      showToast(tx('Format jam wajib HH:mm.', 'Time format must be HH:mm.'));
      return false;
    }
    if (jamSelesaiInput.trim() <= jamMulaiInput.trim()) {
      showToast(
        tx(
          'Jam selesai harus setelah jam mulai.',
          'End time must be after start time.',
        ),
      );
      return false;
    }
    const targetLabId = ruangInputId || activeKelas.ruanganLabId;
    const targetLabNama =
      ruanganLabs.find((r) => r.id === targetLabId)?.nama ??
      activeKelas.ruanganLabNama;
    const bentrok = cariBentrokJadwalSesi(sesiAll, {
      id: editSesi.id,
      tanggal: tanggalInput.trim(),
      jamMulai: jamMulaiInput.trim(),
      jamSelesai: jamSelesaiInput.trim(),
      ruanganLabId: targetLabId,
      ruanganLabNama: targetLabNama,
    });
    if (bentrok) {
      const labelP = bentrok.pertemuanKe ? ` · P${bentrok.pertemuanKe}` : '';
      showToast(
        tx(
          `Jadwal bentrok di ${targetLabNama} dengan ${bentrok.namaPraktikum} ${bentrok.kelas}${labelP} (${bentrok.jamMulai}–${bentrok.jamSelesai}). Pilih jam, hari, atau lab lain.`,
          `Schedule conflicts in ${targetLabNama} with ${bentrok.namaPraktikum} ${bentrok.kelas}${labelP} (${bentrok.jamMulai}–${bentrok.jamSelesai}). Choose another time, day, or lab.`,
        ),
      );
      return false;
    }
    return true;
  };

  const handleSimpanSesi = async () => {
    if (!editSesi || !activeKelas) return;
    const hasil = await simpanSesiPertemuan({
      id: editSesi.id,
      kelasId: activeKelas.id,
      pertemuanKe: editSesi.pertemuanKe,
      namaPraktikum: activeKelas.mataKuliah,
      kelas: activeKelas.kodeKelas,
      ruanganLabId: ruangInputId || activeKelas.ruanganLabId,
      topik: topikInput.trim(),
      tanggal: tanggalInput.trim(),
      jamMulai: jamMulaiInput.trim(),
      jamSelesai: jamSelesaiInput.trim(),
    });
    setConfirmSaveSesiOpen(false);
    if (hasil.gagalSimpan) {
      showToast(
        tx(
          `Jadwal gagal disimpan: ${hasil.gagalSimpan}`,
          `Failed to save schedule: ${hasil.gagalSimpan}`,
        ),
      );
      return;
    }
    setEditSesi(null);
    showToast(
      tx('Jadwal pertemuan berhasil diperbarui.', 'Session date updated.'),
    );
  };

  const handleAutoSetRutin = async () => {
    if (!activeKelas) return;
    const acuan = tglAcuan.trim() || activeKelas.tanggalMulai;
    if (!RE_YMD.test(acuan)) {
      showToast(
        tx('Format tanggal wajib YYYY-MM-DD.', 'Date format must be YYYY-MM-DD.'),
      );
      return;
    }
    setAutoModalOpen(false);
    const hasil = await generateSesiOtomatisKelas(activeKelas.id, acuan);
    if (!hasil.ok) {
      showToast(hasil.alasan);
      return;
    }
    showToast(
      tx(
        `Seluruh ${activeKelas.jumlahPertemuan} pertemuan diatur otomatis setiap ${namaHari(activeKelas.hariRutin)}.`,
        `All ${activeKelas.jumlahPertemuan} meetings auto-set to every ${namaHari(activeKelas.hariRutin)}.`,
      ),
    );
  };

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx('Kembali', 'Back')}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(aslab)/(tabs)/lab' as any);
          }}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.topBarTitle} numberOfLines={1}>
          {tx('Kelola Sesi Pertemuan', 'Manage Class Sessions')}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          s.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        {kelasList.length === 0 ? (
          <EmptyState
            judul={tx('Belum ada kelas praktikum', 'No practicum classes yet')}
            pesan={tx(
              'Buat kelas praktikum terlebih dahulu di menu Kelola Kelas untuk mengatur sesi pertemuan.',
              'Create a practicum class first to configure its session dates.',
            )}
            aksi={{
              label: tx('Buka Kelola Kelas', 'Open Manage Classes'),
              onPress: () => router.push('/(aslab)/lab/kelola-kelas' as any),
            }}
          />
        ) : (
          <>
            {/* 2 Dropdown Filter Clean: Mata Kuliah & Kelas Praktikum */}
            <View style={s.filterCard}>
              <DropdownSelect
                label={tx('Mata Kuliah', 'Course')}
                value={selectedMk}
                options={mkOptions}
                onSelect={handlePilihMk}
              />
              <DropdownSelect
                label={tx('Kelas Praktikum', 'Practicum Class')}
                value={activeKelasId}
                options={kelasOptions}
                onSelect={setSelectedKelasId}
              />
            </View>

            {activeKelas ? (
              <>
                {/* Bar Auto-Set Minimalis & Clean */}
                <View style={s.autoSetBar}>
                  <View style={s.autoSetInfo}>
                    <Clock size={14} color={tc.sesiDibukaFg} />
                    <Text style={s.autoSetText} numberOfLines={1}>
                      {tx('Setiap', 'Every')} {namaHari(activeKelas.hariRutin)} ·{' '}
                      {activeKelas.jamMulai}–{activeKelas.jamSelesai} ·{' '}
                      {activeKelas.ruanganLabNama}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      setTglAcuan(activeKelas.tanggalMulai);
                      setAutoModalOpen(true);
                    }}
                    style={({ pressed }) => [
                      s.autoBtn,
                      pressed && s.pressed,
                    ]}
                  >
                    <RefreshCw size={13} color={tc.textPrimary} />
                    <Text style={s.autoBtnText}>Auto-Set</Text>
                  </Pressable>
                </View>

                {sesiKelasIni.length === 0 ? (
                  <EmptyState
                    judul={tx(
                      'Sesi pertemuan belum digenerate',
                      'Sessions not generated yet',
                    )}
                    pesan={tx(
                      `Generate otomatis ${activeKelas.jumlahPertemuan} pertemuan di setiap hari ${namaHari(activeKelas.hariRutin)}.`,
                      `Generate all ${activeKelas.jumlahPertemuan} sessions automatically.`,
                    )}
                    aksi={{
                      label: tx(
                        `Generate Setiap ${namaHari(activeKelas.hariRutin)}`,
                        `Generate Every ${namaHari(activeKelas.hariRutin)}`,
                      ),
                      onPress: async () => {
                        const hasil = await generateSesiOtomatisKelas(
                          activeKelas.id,
                          activeKelas.tanggalMulai,
                        );
                        if (!hasil.ok) showToast(hasil.alasan);
                      },
                    }}
                  />
                ) : (
                  <View style={s.listWrap}>
                    {sesiKelasIni.map((item, index) => {
                      const d = parseYmd(item.tanggal);
                      const hariSesi = namaHari(d.getDay() as IndeksHari);
                      const tanggalTanpaHari = formatTanggalSingkat(
                        item.tanggal,
                      ).replace(/^[^,]+,\s*/, '');
                      const ke = item.pertemuanKe ?? index + 1;

                      return (
                        <View key={item.id} style={s.sesiCard}>
                          <View style={s.numCircle}>
                            <Text style={s.numText}>P{ke}</Text>
                          </View>

                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={s.sesiTitle}>
                              {item.topik || `Pertemuan ${ke}`}
                            </Text>
                            <Text style={s.sesiDate}>
                              {hariSesi}, {tanggalTanpaHari} ·{' '}
                              {item.jamMulai}–{item.jamSelesai}
                            </Text>
                            <View style={s.roomRow}>
                              <MapPin size={11} color={tc.textMuted} />
                              <Text style={s.roomName}>{item.lab}</Text>
                            </View>
                          </View>

                          <Pressable
                            onPress={() => bukaEditPertemuan(item)}
                            style={({ pressed }) => [
                              s.editBtn,
                              pressed && s.pressed,
                            ]}
                          >
                            <Edit3 size={14} color={tc.textPrimary} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Modal Auto-Set Setiap Hari Jadwal (Clean + Kalender + KeyboardAvoiding) */}
      <Modal
        visible={autoModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAutoModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable
            style={s.modalOverlay}
            onPress={() => setAutoModalOpen(false)}
          >
            <Pressable
              style={[
                s.modalSheet,
                { paddingBottom: Math.max(insets.bottom, 20) + 12 },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={s.modalHandle} />
              <Text style={s.modalTitle}>
                {tx('Auto-Set Jadwal Pertemuan', 'Auto-Set Session Dates')}
              </Text>
              {activeKelas ? (
                <Text style={s.modalSub}>
                  {activeKelas.jumlahPertemuan} {tx('pertemuan', 'sessions')} ·{' '}
                  {tx('Setiap', 'Every')} {namaHari(activeKelas.hariRutin)} (
                  {activeKelas.jamMulai}–{activeKelas.jamSelesai})
                </Text>
              ) : null}

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 420 }}
              >
                <PickerTanggal
                  label={tx('Tanggal Mulai Semester', 'Semester Start Date')}
                  value={tglAcuan}
                  onChange={setTglAcuan}
                  minTanggal="2020-01-01"
                />
              </ScrollView>

              <View style={s.modalActions}>
                <Pressable
                  onPress={() => setAutoModalOpen(false)}
                  style={s.cancelBtn}
                >
                  <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
                </Pressable>
                <Pressable onPress={handleAutoSetRutin} style={s.saveBtn}>
                  <CalendarClock size={15} color={tc.onPrimary} />
                  <Text style={s.saveBtnText}>
                    {tx('Terapkan', 'Apply')}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Ubah Tanggal / Jam 1 Pertemuan (Kalender + PickerJam + KeyboardAvoiding) */}
      <Modal
        visible={Boolean(editSesi)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditSesi(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable style={s.modalOverlay} onPress={() => setEditSesi(null)}>
            <Pressable
              style={[
                s.modalSheet,
                { paddingBottom: Math.max(insets.bottom, 20) + 12 },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={s.modalHandle} />
              <Text style={s.modalTitle}>
                {tx('Ubah Jadwal Pertemuan', 'Edit Session Date & Time')}
              </Text>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12 }}
                style={{ maxHeight: 480 }}
              >
                <View style={s.fieldWrap}>
                  <Text style={s.label}>
                    {tx('Judul / Topik Pertemuan', 'Meeting Title / Topic')}
                  </Text>
                  <TextInput
                    value={topikInput}
                    onChangeText={setTopikInput}
                    style={s.input}
                  />
                </View>

                <PickerTanggal
                  label={tx('Tanggal Pelaksanaan', 'Session Date')}
                  value={tanggalInput}
                  onChange={setTanggalInput}
                  minTanggal="2020-01-01"
                />

                <View style={s.twoCol}>
                  <PickerJam
                    label={tx('Jam Mulai', 'Start Time')}
                    value={jamMulaiInput}
                    onChange={setJamMulaiInput}
                    minJam={7}
                    maxJam={20}
                  />
                  <PickerJam
                    label={tx('Jam Selesai', 'End Time')}
                    value={jamSelesaiInput}
                    onChange={setJamSelesaiInput}
                    minJam={7}
                    maxJam={20}
                  />
                </View>

                <DropdownSelect
                  label={tx('Ruangan Lab', 'Laboratory Room')}
                  value={ruangInputId}
                  options={ruanganLabs.map((r) => ({
                    label: r.nama,
                    value: r.id,
                    subtitle: `${r.alamat} · Radius ${r.radius} m`,
                  }))}
                  onSelect={setRuangInputId}
                />
              </ScrollView>

              <View style={s.modalActions}>
                <Pressable
                  onPress={() => setEditSesi(null)}
                  style={s.cancelBtn}
                >
                  <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (validasiInputSesi()) setConfirmSaveSesiOpen(true);
                  }}
                  style={s.saveBtn}
                >
                  <Text style={s.saveBtnText}>{tx('Simpan', 'Save')}</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <ConfirmDialogModal
        visible={confirmSaveSesiOpen}
        tone="confirm"
        title={tx('Simpan Perubahan Pertemuan?', 'Save Session Changes?')}
        message={tx(
          `Apakah Anda yakin ingin mengubah jadwal pertemuan ini ke tanggal ${tanggalInput} (${jamMulaiInput}–${jamSelesaiInput})?`,
          `Update this session to ${tanggalInput} (${jamMulaiInput}–${jamSelesaiInput})?`,
        )}
        confirmLabel={tx('Ya, Simpan', 'Yes, Save')}
        onCancel={() => setConfirmSaveSesiOpen(false)}
        onConfirm={() => void handleSimpanSesi()}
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
      gap: 12,
    },
    filterCard: {
      backgroundColor: w.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: w.border,
      padding: 14,
      gap: 10,
    },
    autoSetBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: w.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: w.border,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    autoSetInfo: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    autoSetText: {
      flex: 1,
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    autoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
    },
    autoBtnText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    listWrap: { gap: 10 },
    sesiCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: w.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: w.border,
      padding: 14,
    },
    numCircle: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numText: {
      fontSize: 13,
      fontFamily: fontFamily.extrabold,
      color: w.textPrimary,
    },
    sesiTitle: {
      fontSize: 14.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    sesiDate: {
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: w.sesiDibukaFg,
    },
    roomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 1,
    },
    roomName: {
      fontSize: 11.5,
      fontFamily: fontFamily.medium,
      color: w.textMuted,
    },
    editBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 20, 0.55)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: w.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
      gap: 12,
    },
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: 99,
      backgroundColor: w.border,
      alignSelf: 'center',
      marginBottom: 2,
    },
    modalTitle: {
      fontSize: 17,
      fontFamily: fontFamily.extrabold,
      color: w.textPrimary,
    },
    modalSub: {
      fontSize: 12.5,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
      marginTop: -6,
    },
    fieldWrap: { gap: 6 },
    label: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
      marginLeft: 4,
    },
    input: {
      height: 46,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      paddingHorizontal: 14,
      fontSize: 14,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    twoCol: { flexDirection: 'row', gap: 10 },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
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
    saveBtn: {
      flex: 1.3,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    saveBtnText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
