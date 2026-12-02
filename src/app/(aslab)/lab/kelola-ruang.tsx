import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  AlertTriangle,
  ArrowLeft,
  Building2,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react-native';

import { ConfirmDialogModal } from '@/components/aslab/lab/AslabUi';
import { useAslabStore } from '@/components/aslab/lab/aslabStore';
import { LokasiPicker } from '@/components/peta/LokasiPicker';
import { REGION_KAMPUS_FSM } from '@/components/peta/region';
import { EmptyState, useToast } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import { useLocation } from '@/hooks/useLocation';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';
import { koordinatValid, type Titik } from '@/utils/geo';

const DEFAULT_RADIUS = 100;
const TITIK_DEFAULT: Titik = {
  lat: REGION_KAMPUS_FSM.latitude,
  lng: REGION_KAMPUS_FSM.longitude,
};

/**
 * Fitur 1: Kelola Lab — Menambah, mengubah (alamat & radius presensi),
 * dan menghapus ruangan laboratorium fisik yang tidak sedang digunakan.
 */
export default function KelolaRuangLabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tambah } = useLocalSearchParams<{ tambah?: string }>();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const { currentUser } = useSession();
  const { ruanganLabs, simpanRadiusRuang, tambahRuangLab, hapusRuangLab } =
    useAslabStore();
  const lokasi = useLocation();
  const s = useMemo(() => buatGaya(tc), [tc]);

  const [selectedId, setSelectedId] = useState<string>('');
  const [radiusInput, setRadiusInput] = useState<string>(
    String(DEFAULT_RADIUS),
  );
  const [alamatInput, setAlamatInput] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // State Modal Tambah Ruangan Lab Baru
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [namaBaru, setNamaBaru] = useState('');
  const [alamatBaru, setAlamatBaru] = useState('');
  const [titikBaru, setTitikBaru] = useState<Titik>(TITIK_DEFAULT);
  const [radiusBaruTeks, setRadiusBaruTeks] = useState(String(DEFAULT_RADIUS));
  const [galatTambah, setGalatTambah] = useState<string | null>(null);
  const [menambah, setMenambah] = useState(false);
  const autoOpenRef = useRef(false);

  const activeId =
    (selectedId && ruanganLabs.some((r) => r.id === selectedId)
      ? selectedId
      : ruanganLabs[0]?.id) || '';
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

  const bukaModalTambah = () => {
    setNamaBaru('');
    setAlamatBaru('');
    setTitikBaru(
      lokasi.koordinat && koordinatValid(lokasi.koordinat)
        ? lokasi.koordinat
        : TITIK_DEFAULT,
    );
    setRadiusBaruTeks(String(DEFAULT_RADIUS));
    setGalatTambah(null);
    setAddModalOpen(true);
  };

  useEffect(() => {
    if (tambah === '1' && !autoOpenRef.current) {
      autoOpenRef.current = true;
      bukaModalTambah();
    }
  }, [tambah]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(aslab)/(tabs)/lab' as any);
    }
  };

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
    if (!Number.isSafeInteger(nilaiRadius) || nilaiRadius <= 0) {
      showToast(
        tx(
          'Radius presensi harus lebih dari 0 meter.',
          'Attendance radius must be greater than 0 meters.',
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

  const handleGunakanLokasiSekarang = () => {
    if (lokasi.koordinat && koordinatValid(lokasi.koordinat)) {
      setTitikBaru(lokasi.koordinat);
      setGalatTambah(null);
      showToast(
        tx(
          'Koordinat diisi dari lokasi perangkat saat ini.',
          'Coordinates filled from current device location.',
        ),
      );
      return;
    }
    if (lokasi.status === 'izin-ditolak') {
      void lokasi.mintaIzin();
    } else {
      void lokasi.coba();
    }
  };

  const handleTambahRuangan = async () => {
    if (menambah) return;
    const namaBersih = namaBaru.trim();
    const alamatBersih = alamatBaru.trim();
    const radiusAngka = Number(radiusBaruTeks.trim());

    if (!namaBersih) {
      setGalatTambah(
        tx(
          'Nama ruangan laboratorium wajib diisi.',
          'Laboratory room name is required.',
        ),
      );
      return;
    }
    if (!alamatBersih) {
      setGalatTambah(
        tx(
          'Gedung / detail ruangan wajib diisi.',
          'Building / room address is required.',
        ),
      );
      return;
    }
    if (!koordinatValid(titikBaru)) {
      setGalatTambah(
        tx(
          'Koordinat latitude / longitude tidak valid.',
          'Latitude / longitude coordinates are invalid.',
        ),
      );
      return;
    }
    if (!Number.isFinite(radiusAngka) || radiusAngka <= 0) {
      setGalatTambah(
        tx(
          'Radius presensi harus angka lebih dari 0 meter.',
          'Attendance radius must be greater than 0 meters.',
        ),
      );
      return;
    }

    setMenambah(true);
    setGalatTambah(null);
    try {
      const res = await tambahRuangLab({
        nama: namaBersih,
        alamat: alamatBersih,
        lat: titikBaru.lat,
        lng: titikBaru.lng,
        radius: Math.round(radiusAngka),
      });
      if (!res.ok) {
        setGalatTambah(res.alasan);
        return;
      }
      setSelectedId(res.ruangId);
      setAddModalOpen(false);
      showToast(
        tx(
          `Ruangan ${namaBersih} berhasil ditambahkan.`,
          `Room ${namaBersih} added successfully.`,
        ),
      );
    } finally {
      setMenambah(false);
    }
  };

  const handleHapusRuangan = async () => {
    if (!activeRoom || deleting) return;
    setDeleting(true);
    try {
      const res = await hapusRuangLab(activeRoom.id);
      setConfirmDeleteOpen(false);
      if (!res.ok) {
        showToast(res.alasan);
        return;
      }
      const namaHapus = activeRoom.nama;
      setSelectedId('');
      showToast(
        tx(
          `Ruangan ${namaHapus} berhasil dihapus.`,
          `Room ${namaHapus} deleted.`,
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  const radiusBaruNumerik = (() => {
    const n = Number(radiusBaruTeks.trim());
    return Number.isFinite(n) && n > 0 ? n : 0;
  })();

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={handleBack}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.topBarTitle} numberOfLines={1}>
          {tx('Kelola Ruangan Lab', 'Manage Lab Rooms')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx('Tambah ruangan lab', 'Add lab room')}
          onPress={bukaModalTambah}
          style={({ pressed }) => [s.addIconBtn, pressed && s.pressed]}
        >
          <Plus size={20} color={tc.onPrimary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            s.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
        >
          {ruanganLabs.length === 0 ? (
            <EmptyState
              judul={tx('Belum ada ruangan lab', 'No lab rooms yet')}
              pesan={tx(
                'Tambahkan ruangan laboratorium fisik beserta titik koordinat GPS dan radius presensi.',
                'Add a physical laboratory room with GPS coordinates and attendance radius.',
              )}
              aksi={{
                label: tx('Tambah Ruangan Lab', 'Add Lab Room'),
                onPress: bukaModalTambah,
              }}
            />
          ) : (
            <>
              <View style={s.sectionHeaderRow}>
                <Text style={s.sectionTitle}>
                  {tx('Pilih Ruangan Laboratorium', 'Select Laboratory Room')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={bukaModalTambah}
                  style={({ pressed }) => [s.addInlineBtn, pressed && s.pressed]}
                >
                  <Plus size={14} color={tc.onPrimary} />
                  <Text style={s.addInlineBtnText}>
                    {tx('Tambah Lab', 'Add Lab')}
                  </Text>
                </Pressable>
              </View>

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
                            {activeRoom.lat.toFixed(6)},{' '}
                            {activeRoom.lng.toFixed(6)}
                          </Text>
                        </View>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={tx(
                          'Hapus ruangan lab',
                          'Delete lab room',
                        )}
                        onPress={() => setConfirmDeleteOpen(true)}
                        style={({ pressed }) => [
                          s.deleteIconBtn,
                          pressed && s.pressed,
                        ]}
                      >
                        <Trash2 size={16} color={tc.errorFg} />
                      </Pressable>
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
                          setRadiusInput(String(Math.max(10, cur - 10)));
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
                          setRadiusInput(String(Math.max(10, cur + 10)));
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
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Tambah Ruangan Lab Baru */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!menambah) setAddModalOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable
            style={s.modalOverlay}
            onPress={() => {
              if (!menambah) setAddModalOpen(false);
            }}
          >
            <Pressable
              style={[
                s.modalSheet,
                { paddingBottom: Math.max(insets.bottom, 20) + 8 },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={s.modalHandle} />
              <View style={s.modalHeaderRow}>
                <Text style={s.modalTitle}>
                  {tx('Tambah Ruangan Lab Baru', 'Add New Lab Room')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={menambah}
                  onPress={() => setAddModalOpen(false)}
                  style={s.modalCloseBtn}
                >
                  <X size={18} color={tc.textSecondary} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 14, paddingBottom: 8 }}
                style={{ maxHeight: 520 }}
              >
                <View style={{ gap: 6 }}>
                  <Text style={s.label}>
                    {tx('Nama Ruangan Lab', 'Lab Room Name')}
                  </Text>
                  <TextInput
                    value={namaBaru}
                    onChangeText={(txt) => {
                      setNamaBaru(txt);
                      setGalatTambah(null);
                    }}
                    placeholder={tx('Contoh: Lab F atau Lab Jarkom', 'e.g. Lab F or Network Lab')}
                    placeholderTextColor={tc.textMuted}
                    style={s.input}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={s.label}>
                    {tx('Gedung / Detail Ruangan', 'Building / Room Address')}
                  </Text>
                  <TextInput
                    value={alamatBaru}
                    onChangeText={(txt) => {
                      setAlamatBaru(txt);
                      setGalatTambah(null);
                    }}
                    placeholder={tx(
                      'Contoh: Gedung E FSM UNDIP, Lantai 3',
                      'e.g. Building E FSM UNDIP, 3rd Floor',
                    )}
                    placeholderTextColor={tc.textMuted}
                    style={s.input}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={s.label}>
                    {tx('Titik Koordinat GPS & Radius', 'GPS Coordinates & Radius')}
                  </Text>
                  <LokasiPicker
                    titik={titikBaru}
                    radius={radiusBaruNumerik}
                    onTitikChange={(t) => {
                      setTitikBaru(t);
                      setGalatTambah(null);
                    }}
                    radiusTeks={radiusBaruTeks}
                    onRadiusTeksChange={(txt) => {
                      setRadiusBaruTeks(txt);
                      setGalatTambah(null);
                    }}
                    onGunakanLokasi={handleGunakanLokasiSekarang}
                    bisaGunakanLokasi={
                      lokasi.status === 'siap' ||
                      lokasi.status === 'izin-ditolak' ||
                      lokasi.status === 'gps-mati' ||
                      lokasi.status === 'error'
                    }
                    sedangMembacaLokasi={lokasi.status === 'memuat'}
                    pesanLokasi={lokasi.pesanError}
                    disabled={menambah}
                  />
                </View>

                {galatTambah ? (
                  <View style={s.errorBox}>
                    <AlertTriangle size={15} color={tc.errorFg} />
                    <Text style={s.errorText}>{galatTambah}</Text>
                  </View>
                ) : null}
              </ScrollView>

              <View style={s.modalActions}>
                <Pressable
                  accessibilityRole="button"
                  disabled={menambah}
                  onPress={() => setAddModalOpen(false)}
                  style={({ pressed }) => [
                    s.modalCancelBtn,
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.modalCancelText}>
                    {tx('Batal', 'Cancel')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={menambah}
                  onPress={() => void handleTambahRuangan()}
                  style={({ pressed }) => [
                    s.modalSaveBtn,
                    menambah && { opacity: 0.6 },
                    pressed && s.pressed,
                  ]}
                >
                  <Text style={s.modalSaveText}>
                    {menambah
                      ? tx('Menyimpan…', 'Saving…')
                      : tx('Simpan Lab', 'Save Lab')}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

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

      <ConfirmDialogModal
        visible={confirmDeleteOpen}
        tone="danger"
        loading={deleting}
        title={tx(
          `Hapus ${activeRoom?.nama ?? 'Ruangan'}?`,
          `Delete ${activeRoom?.nama ?? 'Room'}?`,
        )}
        message={tx(
          `Ruangan ${activeRoom?.nama ?? ''} akan dihapus dari daftar laboratorium. Ruangan yang masih dipakai kelas atau sesi tidak dapat dihapus.`,
          `Room ${activeRoom?.nama ?? ''} will be removed from the laboratory list. Rooms still used by classes or sessions cannot be deleted.`,
        )}
        confirmLabel={tx('Hapus', 'Delete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleHapusRuangan()}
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
    addIconBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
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
      gap: 16,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    sectionTitle: {
      ...tipe.cardTitle,
      color: w.textPrimary,
      flex: 1,
    },
    addInlineBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
    },
    addInlineBtnText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pillRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    roomPill: {
      flexGrow: 1,
      minWidth: 78,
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
    deleteIconBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: w.errorBg,
      borderWidth: 1,
      borderColor: w.dangerBorder,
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
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end',
      alignItems: 'center',
    },
    modalSheet: {
      width: '100%',
      maxWidth: 540,
      backgroundColor: w.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
      gap: 14,
    },
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: w.border,
      alignSelf: 'center',
    },
    modalHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    modalTitle: {
      fontSize: 17,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      flex: 1,
    },
    modalCloseBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 14,
      backgroundColor: w.errorBg,
      borderWidth: 1,
      borderColor: w.dangerBorder,
    },
    errorText: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: w.errorFg,
      flex: 1,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      paddingTop: 4,
    },
    modalCancelBtn: {
      flex: 1,
      height: 48,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalCancelText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    modalSaveBtn: {
      flex: 1.4,
      height: 48,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalSaveText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
