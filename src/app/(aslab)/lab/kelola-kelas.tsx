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
  ArrowLeftRight,
  CalendarClock,
  Clock,
  Edit3,
  FileSpreadsheet,
  MapPin,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react-native';

import {
  ConfirmDialogModal,
  DropdownSelect,
  type DropdownOption,
} from '@/components/aslab/lab/AslabUi';
import {
  DAFTAR_HARI_EN,
  DAFTAR_HARI_ID,
  HARI_AKTIF_KAMPUS,
  useAslabStore,
  type IndeksHari,
  type KelasPraktikumItem,
} from '@/components/aslab/lab/aslabStore';
import { PickerJam } from '@/components/asisten/PickerJam';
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
import { inisialNama } from '@/utils/format';

const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

type RosterTab = 'asprak' | 'praktikan';

interface MoveMemberState {
  uid: string;
  nama: string;
  nim: string;
  peran: 'asprak' | 'praktikan';
  dariKelas: KelasPraktikumItem;
}

interface RemoveMemberState {
  uid: string;
  nama: string;
  peran: 'asprak' | 'praktikan';
  kelas: KelasPraktikumItem;
}

/**
 * Fitur 3: Kelola Kelas
 * - Kartu kelas hanya menampilkan badge profil/inisial 2 Asprak; nama lengkap muncul saat diklik.
 * - Pindah kelas hanya diizinkan antar kelas dalam Mata Kuliah yang sama (misal Basis Data B1 -> Basis Data B2/C1).
 * - Seluruh bottom modal otomatis menyesuaikan posisi saat keyboard muncul (KeyboardAvoidingView).
 */
export default function KelolaKelasScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    mk: mkParam,
    rosterId: rosterIdParam,
    tab: tabParam,
  } = useLocalSearchParams<{
    mk?: string;
    rosterId?: string;
    tab?: string;
  }>();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const { currentUser, users } = useSession();
  const {
    ruanganLabs,
    kelasList,
    keanggotaanAll,
    ubahJadwalDanInfoKelas,
    hapusKelas,
    pindahKelasAnggota,
    tambahAnggotaKelas,
    hapusAnggotaKelas,
  } = useAslabStore();

  const s = useMemo(() => buatGaya(tc), [tc]);

  const [filterMk, setFilterMk] = useState<string>(mkParam?.trim() || 'ALL');

  useEffect(() => {
    if (mkParam?.trim()) {
      setFilterMk(mkParam.trim());
    }
  }, [mkParam]);

  // Auto-buka modal Roster (Praktikan/Asprak) bila diarahkan dari selesai Bulk Insert
  useEffect(() => {
    if (!rosterIdParam?.trim()) return;
    if (tabParam === 'asprak' || tabParam === 'praktikan') {
      setRosterTab(tabParam);
    }
    setRosterTargetId(rosterIdParam.trim());
  }, [rosterIdParam, tabParam]);

  // Popup Detail Nama 2 Asprak (muncul saat badge inisial Asprak diklik)
  const [asprakPopupKelasId, setAsprakPopupKelasId] = useState<string | null>(
    null,
  );

  // Modal Edit Jadwal Rutin & Ruangan Kelas
  const [editTarget, setEditTarget] = useState<KelasPraktikumItem | null>(null);
  const [kodeEdit, setKodeEdit] = useState('');
  const [ruangEditId, setRuangEditId] = useState('');
  const [hariEdit, setHariEdit] = useState<IndeksHari>(5);
  const [jamMulaiEdit, setJamMulaiEdit] = useState('09:40');
  const [jamSelesaiEdit, setJamSelesaiEdit] = useState('11:40');
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Dialog Konfirmasi Hapus Kelas di Tengah Layar
  const [hapusTarget, setHapusTarget] = useState<KelasPraktikumItem | null>(
    null,
  );

  // Modal Anggota Kelas (Tab Asprak & Praktikan)
  const [rosterTargetId, setRosterTargetId] = useState<string | null>(null);
  const [rosterTab, setRosterTab] = useState<RosterTab>('praktikan');
  const [cariAnggota, setCariAnggota] = useState('');
  const [selectedTambahUid, setSelectedTambahUid] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Modal Pindah 1-klik (hanya ke kelas dengan Mata Kuliah yang SAMA)
  const [moveTarget, setMoveTarget] = useState<MoveMemberState | null>(null);
  const [keKelasId, setKeKelasId] = useState<string>('');
  const [movingMember, setMovingMember] = useState(false);

  // Dialog Konfirmasi Hapus Anggota
  const [removeTarget, setRemoveTarget] = useState<RemoveMemberState | null>(
    null,
  );
  const [removingMember, setRemovingMember] = useState(false);

  const rosterTarget = useMemo(
    () =>
      rosterTargetId
        ? kelasList.find((k) => k.id === rosterTargetId) ?? null
        : null,
    [rosterTargetId, kelasList],
  );

  const asprakPopupKelas = useMemo(
    () =>
      asprakPopupKelasId
        ? kelasList.find((k) => k.id === asprakPopupKelasId) ?? null
        : null,
    [asprakPopupKelasId, kelasList],
  );

  const userMap = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users],
  );

  const namaHari = (h: IndeksHari) =>
    isEn ? DAFTAR_HARI_EN[h] : DAFTAR_HARI_ID[h];

  const filterMkOptions = useMemo<DropdownOption[]>(() => {
    const daftarSet = new Set(kelasList.map((k) => k.mataKuliah));
    if (
      filterMk !== 'ALL' &&
      !Array.from(daftarSet).some(
        (m) => m.trim().toLowerCase() === filterMk.trim().toLowerCase(),
      )
    ) {
      daftarSet.add(filterMk);
    }
    const daftar = Array.from(daftarSet).sort((a, b) => a.localeCompare(b));
    return [
      {
        label: tx('Semua Mata Kuliah', 'All Courses'),
        value: 'ALL',
      },
      ...daftar.map((mk) => ({ label: mk, value: mk })),
    ];
  }, [kelasList, filterMk, isEn]);

  const kelasTampil = useMemo(
    () =>
      filterMk === 'ALL'
        ? kelasList
        : kelasList.filter(
            (k) =>
              k.mataKuliah.trim().toLowerCase() ===
              filterMk.trim().toLowerCase(),
          ),
    [kelasList, filterMk],
  );

  const hariOptions = useMemo<DropdownOption[]>(
    () =>
      HARI_AKTIF_KAMPUS.map((h) => ({
        label: namaHari(h),
        value: String(h),
      })),
    [isEn],
  );

  const ruangOptions = useMemo<DropdownOption[]>(
    () =>
      ruanganLabs.map((r) => ({
        label: r.nama,
        value: r.id,
        subtitle: `${r.alamat} · Radius ${r.radius} m`,
      })),
    [ruanganLabs],
  );

  const getRosterInfo = (kls: KelasPraktikumItem) => {
    const asprakDariAnggota = keanggotaanAll
      .filter((a) => a.labId === kls.id && a.peran === 'asprak')
      .map((a) => a.uid);
    const asprakUids =
      asprakDariAnggota.length > 0
        ? Array.from(new Set(asprakDariAnggota))
        : Array.from(new Set(kls.asprakIds));
    const aspraks = asprakUids.map((uid) => {
      const u = userMap.get(uid);
      return {
        uid,
        nama: u?.nama ?? uid,
        nim: u?.nim?.trim() || u?.email?.trim() || '-',
        email: u?.email ?? '',
      };
    });

    const praktikans = keanggotaanAll
      .filter((a) => a.labId === kls.id && a.peran === 'praktikan')
      .map((a) => {
        const u = userMap.get(a.uid);
        return {
          uid: a.uid,
          nama: u?.nama ?? a.uid,
          nim: u?.nim?.trim() || '-',
          email: u?.email ?? '',
        };
      })
      .sort((a, b) => a.nama.localeCompare(b.nama));

    return { aspraks, praktikans };
  };

  const activeRoster = useMemo(() => {
    if (!rosterTarget) return { aspraks: [], praktikans: [] };
    return getRosterInfo(rosterTarget);
  }, [rosterTarget, keanggotaanAll, userMap]);

  const popupAsprakList = useMemo(() => {
    if (!asprakPopupKelas) return [];
    return getRosterInfo(asprakPopupKelas).aspraks;
  }, [asprakPopupKelas, keanggotaanAll, userMap]);

  const filteredPraktikans = useMemo(() => {
    const q = cariAnggota.trim().toLowerCase();
    if (!q) return activeRoster.praktikans;
    return activeRoster.praktikans.filter(
      (p) =>
        p.nama.toLowerCase().includes(q) ||
        p.nim.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q),
    );
  }, [activeRoster.praktikans, cariAnggota]);

  const kandidatTambahOptions = useMemo<DropdownOption[]>(() => {
    if (!rosterTarget) return [];
    const peranAkun = rosterTab === 'asprak' ? 'asisten' : 'praktikan';
    const sudahDiKelas = new Set(
      rosterTab === 'asprak'
        ? activeRoster.aspraks.map((a) => a.uid)
        : activeRoster.praktikans.map((p) => p.uid),
    );
    const mkLower = rosterTarget.mataKuliah.trim().toLowerCase();
    const sudahDiMatkulLain = new Set(
      rosterTab === 'praktikan'
        ? keanggotaanAll
            .filter(
              (k) =>
                k.peran === 'praktikan' &&
                k.labId !== rosterTarget.id &&
                k.mataKuliah.trim().toLowerCase() === mkLower,
            )
            .map((k) => k.uid)
        : [],
    );

    return users
      .filter(
        (u) =>
          u.peran === peranAkun &&
          !sudahDiKelas.has(u.id) &&
          !sudahDiMatkulLain.has(u.id),
      )
      .sort((a, b) => a.nama.localeCompare(b.nama))
      .map((u) => ({
        label: u.nama,
        value: u.id,
        subtitle: [u.nim, u.kelas, u.email].filter(Boolean).join(' · '),
      }));
  }, [rosterTarget, rosterTab, activeRoster, users, keanggotaanAll]);

  // Business Rule Pindah Kelas: WAJIB pada Mata Kuliah yang SAMA (misal Basis Data B1 -> Basis Data B2/C1)
  const kelasTujuanOptions = useMemo<DropdownOption[]>(() => {
    if (!moveTarget) return [];
    const sudahIkutIds = new Set(
      keanggotaanAll
        .filter((k) => k.uid === moveTarget.uid)
        .map((k) => k.labId),
    );
    const mkAsal = moveTarget.dariKelas.mataKuliah.trim().toLowerCase();

    return kelasList
      .filter(
        (k) =>
          k.id !== moveTarget.dariKelas.id &&
          k.mataKuliah.trim().toLowerCase() === mkAsal &&
          !sudahIkutIds.has(k.id),
      )
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas))
      .map((k) => ({
        label: k.namaKelas,
        value: k.id,
        subtitle: `${k.ruanganLabNama} · ${namaHari(k.hariRutin)} ${k.jamMulai}–${k.jamSelesai}`,
      }));
  }, [moveTarget, kelasList, keanggotaanAll, isEn]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const bukaEditJadwal = (kls: KelasPraktikumItem) => {
    setEditTarget(kls);
    setKodeEdit(kls.kodeKelas);
    setRuangEditId(kls.ruanganLabId);
    setHariEdit(kls.hariRutin);
    setJamMulaiEdit(kls.jamMulai);
    setJamSelesaiEdit(kls.jamSelesai);
  };

  const validasiEditJadwal = () => {
    if (!editTarget) return false;
    if (!kodeEdit.trim()) {
      showToast(tx('Kode kelas wajib diisi.', 'Class code is required.'));
      return false;
    }
    if (
      !RE_JAM.test(jamMulaiEdit.trim()) ||
      !RE_JAM.test(jamSelesaiEdit.trim())
    ) {
      showToast(
        tx('Format jam wajib HH:mm (misal 09:40).', 'Use HH:mm format.'),
      );
      return false;
    }
    if (jamSelesaiEdit.trim() <= jamMulaiEdit.trim()) {
      showToast(
        tx(
          'Jam selesai harus setelah jam mulai.',
          'End time must be after start time.',
        ),
      );
      return false;
    }
    return true;
  };

  const eksekusiSimpanEdit = async () => {
    if (!editTarget || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await ubahJadwalDanInfoKelas(
        editTarget.id,
        {
          kodeKelas: kodeEdit.trim(),
          ruanganLabId: ruangEditId,
          hariRutin: hariEdit,
          jamMulai: jamMulaiEdit.trim(),
          jamSelesai: jamSelesaiEdit.trim(),
        },
        true,
      );
      setConfirmEditOpen(false);
      if (!res.ok) {
        showToast(res.alasan);
        return;
      }
      setEditTarget(null);
      showToast(
        tx(
          'Perubahan kelas & jadwal rutin berhasil disimpan.',
          'Class & weekly schedule changes saved.',
        ),
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const konfirmasiHapus = async () => {
    if (!hapusTarget) return;
    const nama = hapusTarget.namaKelas;
    const ok = await hapusKelas(hapusTarget.id);
    setHapusTarget(null);
    showToast(
      ok
        ? tx(`Kelas "${nama}" berhasil dihapus.`, `Class "${nama}" deleted.`)
        : tx(`Kelas "${nama}" gagal dihapus.`, `Failed to delete "${nama}".`),
    );
  };

  const handleTambahAnggotaDariDropdown = async () => {
    if (!rosterTarget || !selectedTambahUid || addingMember) return;
    setAddingMember(true);
    try {
      const jumlah = await tambahAnggotaKelas(rosterTarget.id, rosterTab, [
        selectedTambahUid,
      ]);
      const namaUser = userMap.get(selectedTambahUid)?.nama ?? 'Anggota';
      setSelectedTambahUid('');
      if (jumlah > 0) {
        showToast(
          tx(
            `${namaUser} ditambahkan ke ${rosterTarget.namaKelas}.`,
            `${namaUser} added to ${rosterTarget.namaKelas}.`,
          ),
        );
      } else {
        showToast(
          tx(
            'Gagal menambahkan anggota. Pastikan belum terdaftar di kelas lain pada matkul sama.',
            'Failed to add member. Make sure they are not enrolled in another class of this course.',
          ),
        );
      }
    } finally {
      setAddingMember(false);
    }
  };

  const bukaModalPindah = (
    item: { uid: string; nama: string; nim: string },
    peran: 'asprak' | 'praktikan',
    dariKelas: KelasPraktikumItem,
  ) => {
    const sudahIkutIds = new Set(
      keanggotaanAll.filter((k) => k.uid === item.uid).map((k) => k.labId),
    );
    const mkAsal = dariKelas.mataKuliah.trim().toLowerCase();
    const kandidatPertama = kelasList
      .filter(
        (k) =>
          k.id !== dariKelas.id &&
          k.mataKuliah.trim().toLowerCase() === mkAsal &&
          !sudahIkutIds.has(k.id),
      )
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas))[0];

    setMoveTarget({
      uid: item.uid,
      nama: item.nama,
      nim: item.nim,
      peran,
      dariKelas,
    });
    setKeKelasId(kandidatPertama?.id ?? '');
  };

  const eksekusiPindahAnggota = async () => {
    if (!moveTarget || !keKelasId || movingMember) return;
    setMovingMember(true);
    try {
      const res = await pindahKelasAnggota(
        moveTarget.uid,
        moveTarget.dariKelas.id,
        keKelasId,
      );
      if (!res.ok) {
        showToast(res.alasan);
        return;
      }
      const tujuan = kelasList.find((k) => k.id === keKelasId);
      const nama = moveTarget.nama;
      setMoveTarget(null);
      setKeKelasId('');
      showToast(
        tx(
          `${nama} berhasil dipindahkan ke ${tujuan?.namaKelas ?? 'kelas tujuan'}.`,
          `${nama} moved to ${tujuan?.namaKelas ?? 'destination class'}.`,
        ),
      );
    } finally {
      setMovingMember(false);
    }
  };

  const eksekusiHapusAnggota = async () => {
    if (!removeTarget || removingMember) return;
    setRemovingMember(true);
    try {
      const ok = await hapusAnggotaKelas(
        removeTarget.kelas.id,
        removeTarget.uid,
      );
      const nama = removeTarget.nama;
      setRemoveTarget(null);
      showToast(
        ok
          ? tx(`${nama} dihapus dari kelas.`, `${nama} removed from class.`)
          : tx('Gagal menghapus anggota.', 'Failed to remove member.'),
      );
    } finally {
      setRemovingMember(false);
    }
  };

  const namaRuangEditTerpilih =
    ruanganLabs.find((r) => r.id === ruangEditId)?.nama ?? '';

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(aslab)/(tabs)/lab' as any);
          }}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.topBarTitle} numberOfLines={1}>
          {tx('Kelola Kelas Praktikum', 'Manage Practicum Classes')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx('Buat kelas baru', 'Create new class')}
          onPress={() => router.push('/(aslab)/lab/form-kelas' as any)}
          style={({ pressed }) => [s.addIconBtn, pressed && s.pressed]}
        >
          <Plus size={20} color={tc.onPrimary} />
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          s.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        {/* Filter Mata Kuliah (Dropdown) + Pintasan CSV & Pindah Kelas */}
        <View style={s.topToolsWrap}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <DropdownSelect
              label={tx('Mata Kuliah', 'Course')}
              value={filterMk}
              options={filterMkOptions}
              onSelect={setFilterMk}
            />
          </View>

          <View style={s.quickPillGroup}>
            <Pressable
              onPress={() => router.push('/(aslab)/lab/bulk-lab' as any)}
              style={({ pressed }) => [s.transferPill, pressed && s.pressed]}
            >
              <FileSpreadsheet size={14} color={tc.textPrimary} />
              <Text style={s.transferPillText}>CSV</Text>
            </Pressable>

            {kelasList.length > 1 ? (
              <Pressable
                onPress={() => router.push('/(aslab)/lab/pindah-anggota' as any)}
                style={({ pressed }) => [s.transferPill, pressed && s.pressed]}
              >
                <ArrowLeftRight size={14} color={tc.textPrimary} />
                <Text style={s.transferPillText}>
                  {tx('Pindah', 'Transfer')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {kelasTampil.length === 0 ? (
          <EmptyState
            judul={tx('Belum ada kelas praktikum', 'No practicum classes yet')}
            pesan={tx(
              'Buat kelas praktikum baru beserta plotting anggota (manual / CSV) dan jadwal rutin mingguannya.',
              'Create a practicum class with its roster (manual / CSV) and weekly schedule.',
            )}
            aksi={{
              label: tx('Buat Kelas Baru', 'Create New Class'),
              onPress: () => router.push('/(aslab)/lab/form-kelas' as any),
            }}
          />
        ) : (
          kelasTampil.map((kls) => {
            const { aspraks, praktikans } = getRosterInfo(kls);
            return (
              <View key={kls.id} style={s.card}>
                <View style={s.cardTop}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.kickerMk}>
                      {kls.mataKuliah.toUpperCase()}
                    </Text>
                    <Text style={s.classTitle}>{kls.namaKelas}</Text>
                  </View>

                  {/* Klik inisial 2 Asprak untuk melihat nama lengkapnya */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={tx(
                      'Lihat nama asprak pengampu',
                      'View assigned assistants',
                    )}
                    onPress={() => setAsprakPopupKelasId(kls.id)}
                    style={({ pressed }) => [
                      s.asprakAvatarPill,
                      pressed && s.pressed,
                    ]}
                  >
                    {aspraks.length > 0 ? (
                      <View style={s.avatarStack}>
                        {aspraks.slice(0, 2).map((a, idx) => (
                          <View
                            key={a.uid}
                            style={[
                              s.asprakCircle,
                              idx === 1 && s.asprakCircleSecond,
                              idx > 0 && { marginLeft: -6 },
                            ]}
                          >
                            <Text style={s.asprakCircleText}>
                              {inisialNama(a.nama)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <View style={s.asprakEmptyCircle}>
                        <UserPlus size={12} color={tc.textMuted} />
                      </View>
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={tx('Hapus kelas', 'Delete class')}
                    onPress={() => setHapusTarget(kls)}
                    style={({ pressed }) => [s.deleteBtn, pressed && s.pressed]}
                  >
                    <Trash2 size={15} color={tc.errorFg} />
                  </Pressable>
                </View>

                <View style={s.scheduleStrip}>
                  <View style={s.scheduleRowBetween}>
                    <View style={s.scheduleItem}>
                      <Clock size={13} color={tc.sesiDibukaFg} />
                      <Text style={s.scheduleText}>
                        {tx('Setiap', 'Every')} {namaHari(kls.hariRutin)} ·{' '}
                        {kls.jamMulai}–{kls.jamSelesai}
                      </Text>
                    </View>

                    <View style={s.praktikanCountBadge}>
                      <Users size={12} color={tc.textSecondary} />
                      <Text style={s.praktikanCountText}>
                        {praktikans.length}
                      </Text>
                    </View>
                  </View>

                  <View style={s.scheduleItem}>
                    <MapPin size={13} color={tc.textSecondary} />
                    <Text style={s.roomText}>
                      {kls.ruanganLabNama} ({kls.jumlahPertemuan}x)
                    </Text>
                  </View>
                </View>

                <View style={s.cardActions}>
                  <Pressable
                    onPress={() => bukaEditJadwal(kls)}
                    style={({ pressed }) => [s.actionBtn, pressed && s.pressed]}
                  >
                    <Edit3 size={13} color={tc.textPrimary} />
                    <Text style={s.actionBtnText}>
                      {tx('Ubah Kelas', 'Edit Class')}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setRosterTargetId(kls.id);
                      setRosterTab('praktikan');
                      setCariAnggota('');
                      setSelectedTambahUid('');
                    }}
                    style={({ pressed }) => [s.actionBtn, pressed && s.pressed]}
                  >
                    <UserPlus size={13} color={tc.textPrimary} />
                    <Text style={s.actionBtnText}>
                      {tx('Anggota', 'Roster')}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/(aslab)/lab/kelola-sesi' as any,
                        params: { kelasId: kls.id },
                      })
                    }
                    style={({ pressed }) => [
                      s.actionBtnPrimary,
                      pressed && s.pressed,
                    ]}
                  >
                    <CalendarClock size={13} color={tc.onPrimary} />
                    <Text style={s.actionBtnPrimaryText}>
                      {tx('Sesi', 'Sessions')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Popup Detail Nama Asprak Pengampu (Muncul saat profil/inisial diklik) */}
      <Modal
        visible={Boolean(asprakPopupKelas)}
        transparent
        animationType="fade"
        onRequestClose={() => setAsprakPopupKelasId(null)}
      >
        <Pressable
          style={s.centerOverlay}
          onPress={() => setAsprakPopupKelasId(null)}
        >
          <Pressable
            style={s.centerDialog}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={s.modalTitle}>
              {tx('Asprak Pengampu', 'Assigned Assistants')}
            </Text>
            <Text style={s.popupSubtitle}>{asprakPopupKelas?.namaKelas}</Text>

            {popupAsprakList.length === 0 ? (
              <Text style={s.emptyRosterText}>
                {tx(
                  'Belum ada Asprak yang di-plotting pada kelas ini.',
                  'No assistants assigned to this class yet.',
                )}
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {popupAsprakList.map((a) => (
                  <View key={a.uid} style={s.memberRowCard}>
                    <View style={s.memberAvatar}>
                      <Text style={s.memberAvatarText}>
                        {inisialNama(a.nama)}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <Text style={s.rosterName}>{a.nama}</Text>
                      <Text style={s.rosterNim} numberOfLines={1}>
                        {a.nim}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View style={s.modalActions}>
              <Pressable
                onPress={() => setAsprakPopupKelasId(null)}
                style={s.cancelBtn}
              >
                <Text style={s.cancelBtnText}>{tx('Tutup', 'Close')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const id = asprakPopupKelas?.id ?? null;
                  setAsprakPopupKelasId(null);
                  if (id) {
                    setRosterTargetId(id);
                    setRosterTab('asprak');
                    setSelectedTambahUid('');
                  }
                }}
                style={s.saveBtn}
              >
                <Text style={s.saveBtnText}>
                  {tx('Kelola Asprak', 'Manage Asprak')}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal Ubah Kelas & Jadwal Rutin (DropdownSelect + PickerJam + KeyboardAvoiding) */}
      <Modal
        visible={Boolean(editTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditTarget(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable
            style={s.modalOverlay}
            onPress={() => setEditTarget(null)}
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
                {tx('Ubah Konfigurasi & Jadwal Kelas', 'Edit Class & Schedule')}
              </Text>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12 }}
                style={{ maxHeight: 460 }}
              >
                <View style={s.fieldWrap}>
                  <Text style={s.label}>
                    {tx('Kode / Nama Kelas (Manual)', 'Class Code (Manual)')}
                  </Text>
                  <TextInput
                    value={kodeEdit}
                    onChangeText={setKodeEdit}
                    style={s.input}
                  />
                </View>

                <DropdownSelect
                  label={tx('Ruangan Laboratorium', 'Laboratory Room')}
                  value={ruangEditId}
                  options={ruangOptions}
                  onSelect={setRuangEditId}
                />

                <DropdownSelect
                  label={tx('Hari Praktikum Rutin', 'Recurring Weekday')}
                  value={String(hariEdit)}
                  options={hariOptions}
                  onSelect={(val) => setHariEdit(Number(val) as IndeksHari)}
                />

                <View style={s.twoCol}>
                  <PickerJam
                    label={tx('Jam Mulai', 'Start Time')}
                    value={jamMulaiEdit}
                    onChange={setJamMulaiEdit}
                    minJam={7}
                    maxJam={20}
                  />
                  <PickerJam
                    label={tx('Jam Selesai', 'End Time')}
                    value={jamSelesaiEdit}
                    onChange={setJamSelesaiEdit}
                    minJam={7}
                    maxJam={20}
                  />
                </View>
              </ScrollView>

              <View style={s.modalActions}>
                <Pressable
                  onPress={() => setEditTarget(null)}
                  style={s.cancelBtn}
                >
                  <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (validasiEditJadwal()) setConfirmEditOpen(true);
                  }}
                  style={s.saveBtn}
                >
                  <Text style={s.saveBtnText}>
                    {tx('Simpan Perubahan', 'Save Changes')}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Anggota Kelas (Tab Asprak & Praktikan + KeyboardAvoiding) */}
      <Modal
        visible={Boolean(rosterTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRosterTargetId(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable
            style={s.modalOverlay}
            onPress={() => setRosterTargetId(null)}
          >
            <Pressable
              style={[
                s.modalSheet,
                { paddingBottom: Math.max(insets.bottom, 20) + 12 },
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={s.modalHandle} />
              <Text style={s.modalTitle} numberOfLines={1}>
                {rosterTarget?.namaKelas} — {tx('Anggota', 'Roster')}
              </Text>

              <View style={s.tabBar}>
                <Pressable
                  onPress={() => {
                    setRosterTab('praktikan');
                    setSelectedTambahUid('');
                  }}
                  style={[
                    s.tabItem,
                    rosterTab === 'praktikan' && s.tabItemActive,
                  ]}
                >
                  <Text
                    style={[
                      s.tabItemText,
                      rosterTab === 'praktikan' && s.tabItemTextActive,
                    ]}
                  >
                    {tx('Praktikan', 'Students')} (
                    {activeRoster.praktikans.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setRosterTab('asprak');
                    setSelectedTambahUid('');
                  }}
                  style={[
                    s.tabItem,
                    rosterTab === 'asprak' && s.tabItemActive,
                  ]}
                >
                  <Text
                    style={[
                      s.tabItemText,
                      rosterTab === 'asprak' && s.tabItemTextActive,
                    ]}
                  >
                    {tx('Asprak', 'Assistants')} ({activeRoster.aspraks.length})
                  </Text>
                </Pressable>
              </View>

              <View style={s.addBox}>
                <DropdownSelect
                  label={
                    rosterTab === 'asprak'
                      ? tx('Tambah Asprak ke Kelas', 'Add Assistant to Class')
                      : tx('Tambah Praktikan ke Kelas', 'Add Student to Class')
                  }
                  value={selectedTambahUid}
                  placeholder={
                    kandidatTambahOptions.length > 0
                      ? tx('Pilih nama…', 'Select person…')
                      : tx('Tidak ada kandidat tersisa', 'No candidates left')
                  }
                  options={kandidatTambahOptions}
                  onSelect={setSelectedTambahUid}
                />

                <View style={s.addBoxActions}>
                  <Pressable
                    disabled={!selectedTambahUid || addingMember}
                    onPress={() => void handleTambahAnggotaDariDropdown()}
                    style={({ pressed }) => [
                      s.inlineAddPrimary,
                      (!selectedTambahUid || addingMember) && { opacity: 0.45 },
                      pressed && s.pressed,
                    ]}
                  >
                    <Plus size={14} color={tc.onPrimary} />
                    <Text style={s.saveBtnText}>
                      {addingMember
                        ? tx('Menyimpan…', 'Adding…')
                        : tx('Tambahkan', 'Add')}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const targetId = rosterTarget?.id;
                      const targetMk = rosterTarget?.mataKuliah;
                      setRosterTargetId(null);
                      router.push({
                        pathname: (rosterTab === 'asprak'
                          ? '/(aslab)/lab/bulk-asprak'
                          : '/(aslab)/lab/bulk-praktikan') as any,
                        params: {
                          ...(targetId ? { kelasId: targetId } : {}),
                          ...(targetMk ? { mk: targetMk } : {}),
                        },
                      });
                    }}
                    style={({ pressed }) => [
                      s.csvInlineBtn,
                      pressed && s.pressed,
                    ]}
                  >
                    <FileSpreadsheet size={13} color={tc.textPrimary} />
                    <Text style={s.csvInlineText}>
                      {tx('Impor CSV', 'Import CSV')}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {rosterTab === 'praktikan' &&
              activeRoster.praktikans.length > 4 ? (
                <View style={s.searchWrap}>
                  <Search size={14} color={tc.textMuted} />
                  <TextInput
                    value={cariAnggota}
                    onChangeText={setCariAnggota}
                    placeholder={tx(
                      'Cari nama atau NIM…',
                      'Search name or NIM…',
                    )}
                    placeholderTextColor={tc.textMuted}
                    style={s.searchInput}
                  />
                </View>
              ) : null}

              <ScrollView
                style={{ maxHeight: 220 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {rosterTab === 'asprak' ? (
                  activeRoster.aspraks.length === 0 ? (
                    <Text style={s.emptyRosterText}>
                      {tx(
                        'Belum ada Asprak pengampu di kelas ini.',
                        'No assistants assigned to this class yet.',
                      )}
                    </Text>
                  ) : (
                    activeRoster.aspraks.map((a) => (
                      <View key={a.uid} style={s.memberRowCard}>
                        <View style={s.memberAvatar}>
                          <Text style={s.memberAvatarText}>
                            {inisialNama(a.nama)}
                          </Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                          <Text style={s.rosterName} numberOfLines={1}>
                            {a.nama}
                          </Text>
                          <Text style={s.rosterNim} numberOfLines={1}>
                            {a.nim}
                          </Text>
                        </View>
                        {rosterTarget ? (
                          <Pressable
                            onPress={() =>
                              bukaModalPindah(a, 'asprak', rosterTarget)
                            }
                            style={({ pressed }) => [
                              s.rowMoveBtn,
                              pressed && s.pressed,
                            ]}
                          >
                            <ArrowLeftRight size={12} color={tc.textPrimary} />
                            <Text style={s.rowMoveText}>
                              {tx('Pindah', 'Move')}
                            </Text>
                          </Pressable>
                        ) : null}
                        {rosterTarget ? (
                          <Pressable
                            accessibilityLabel={tx(
                              'Hapus asprak',
                              'Remove assistant',
                            )}
                            onPress={() =>
                              setRemoveTarget({
                                uid: a.uid,
                                nama: a.nama,
                                peran: 'asprak',
                                kelas: rosterTarget,
                              })
                            }
                            style={({ pressed }) => [
                              s.rowDelBtn,
                              pressed && s.pressed,
                            ]}
                          >
                            <Trash2 size={13} color={tc.errorFg} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))
                  )
                ) : filteredPraktikans.length === 0 ? (
                  <Text style={s.emptyRosterText}>
                    {tx(
                      'Belum ada praktikan di kelas ini.',
                      'No students in this class yet.',
                    )}
                  </Text>
                ) : (
                  filteredPraktikans.map((m) => (
                    <View key={m.uid} style={s.memberRowCard}>
                      <View style={s.memberAvatar}>
                        <Text style={s.memberAvatarText}>
                          {inisialNama(m.nama)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                        <Text style={s.rosterName} numberOfLines={1}>
                          {m.nama}
                        </Text>
                        <Text style={s.rosterNim} numberOfLines={1}>
                          {m.nim}
                        </Text>
                      </View>
                      {rosterTarget ? (
                        <Pressable
                          onPress={() =>
                            bukaModalPindah(m, 'praktikan', rosterTarget)
                          }
                          style={({ pressed }) => [
                            s.rowMoveBtn,
                            pressed && s.pressed,
                          ]}
                        >
                          <ArrowLeftRight size={12} color={tc.textPrimary} />
                          <Text style={s.rowMoveText}>
                            {tx('Pindah', 'Move')}
                          </Text>
                        </Pressable>
                      ) : null}
                      {rosterTarget ? (
                        <Pressable
                          accessibilityLabel={tx(
                            'Hapus praktikan',
                            'Remove student',
                          )}
                          onPress={() =>
                            setRemoveTarget({
                              uid: m.uid,
                              nama: m.nama,
                              peran: 'praktikan',
                              kelas: rosterTarget,
                            })
                          }
                          style={({ pressed }) => [
                            s.rowDelBtn,
                            pressed && s.pressed,
                          ]}
                        >
                          <Trash2 size={13} color={tc.errorFg} />
                        </Pressable>
                      ) : null}
                    </View>
                  ))
                )}
              </ScrollView>

              <Pressable
                onPress={() => setRosterTargetId(null)}
                style={s.closeBtnFull}
              >
                <Text style={s.cancelBtnText}>{tx('Tutup', 'Close')}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Pindah Kelas (Khusus Kelas dengan Mata Kuliah yang Sama) */}
      <Modal
        visible={Boolean(moveTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!movingMember) setMoveTarget(null);
        }}
      >
        <Pressable
          style={s.centerOverlay}
          onPress={() => {
            if (!movingMember) setMoveTarget(null);
          }}
        >
          <Pressable
            style={s.centerDialog}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={s.modalTitle}>
              {tx('Pindah Kelas Praktikum', 'Transfer Class')}
            </Text>

            {moveTarget ? (
              <View style={s.moveSummaryBox}>
                <Text style={s.rosterName}>{moveTarget.nama}</Text>
                <Text style={s.rosterNim}>
                  {moveTarget.nim} · {moveTarget.dariKelas.mataKuliah}
                </Text>
                <Text style={s.moveFromText}>
                  {tx('Kelas asal:', 'Current class:')}{' '}
                  <Text
                    style={{
                      fontFamily: fontFamily.bold,
                      color: tc.textPrimary,
                    }}
                  >
                    {moveTarget.dariKelas.namaKelas}
                  </Text>
                </Text>
              </View>
            ) : null}

            {kelasTujuanOptions.length === 0 ? (
              <Text style={s.emptyRosterText}>
                {tx(
                  `Belum ada kelas ${moveTarget?.dariKelas.mataKuliah ?? ''} lainnya. Pindah kelas hanya berlaku pada mata kuliah yang sama.`,
                  `No other ${moveTarget?.dariKelas.mataKuliah ?? ''} classes available. Transfers only apply within the same course.`,
                )}
              </Text>
            ) : (
              <DropdownSelect
                label={tx(
                  `Kelas Tujuan (${moveTarget?.dariKelas.mataKuliah ?? ''})`,
                  `Destination Class (${moveTarget?.dariKelas.mataKuliah ?? ''})`,
                )}
                value={keKelasId}
                options={kelasTujuanOptions}
                onSelect={setKeKelasId}
              />
            )}

            <View style={s.modalActions}>
              <Pressable
                disabled={movingMember}
                onPress={() => setMoveTarget(null)}
                style={s.cancelBtn}
              >
                <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
              </Pressable>
              <Pressable
                disabled={!keKelasId || movingMember}
                onPress={() => void eksekusiPindahAnggota()}
                style={[
                  s.saveBtn,
                  (!keKelasId || movingMember) && { opacity: 0.45 },
                ]}
              >
                <Text style={s.saveBtnText}>
                  {movingMember
                    ? tx('Memindahkan…', 'Moving…')
                    : tx('Pindahkan', 'Transfer')}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmDialogModal
        visible={Boolean(hapusTarget)}
        tone="danger"
        title={tx('Hapus Kelas Praktikum?', 'Delete Practicum Class?')}
        message={tx(
          `Apakah Anda yakin ingin menghapus kelas "${hapusTarget?.namaKelas ?? ''}" beserta sesi terjadwalnya?`,
          `Are you sure you want to delete "${hapusTarget?.namaKelas ?? ''}" and its scheduled sessions?`,
        )}
        confirmLabel={tx('Ya, Hapus Kelas', 'Yes, Delete')}
        onCancel={() => setHapusTarget(null)}
        onConfirm={() => void konfirmasiHapus()}
      />

      <ConfirmDialogModal
        visible={confirmEditOpen}
        tone="confirm"
        loading={savingEdit}
        title={tx('Simpan Perubahan Kelas?', 'Save Class Changes?')}
        message={tx(
          `Apakah Anda yakin ingin mengubah kelas ini menjadi ruangan ${namaRuangEditTerpilih} dengan jadwal setiap ${namaHari(hariEdit)} (${jamMulaiEdit}–${jamSelesaiEdit})?`,
          `Are you sure you want to update this class to ${namaRuangEditTerpilih} every ${namaHari(hariEdit)} (${jamMulaiEdit}–${jamSelesaiEdit})?`,
        )}
        confirmLabel={tx('Ya, Ubah', 'Yes, Update')}
        onCancel={() => setConfirmEditOpen(false)}
        onConfirm={() => void eksekusiSimpanEdit()}
      />

      <ConfirmDialogModal
        visible={Boolean(removeTarget)}
        tone="danger"
        loading={removingMember}
        title={tx('Keluarkan dari Kelas?', 'Remove from Class?')}
        message={tx(
          `Keluarkan ${removeTarget?.nama ?? ''} dari ${removeTarget?.kelas.namaKelas ?? ''}?`,
          `Remove ${removeTarget?.nama ?? ''} from ${removeTarget?.kelas.namaKelas ?? ''}?`,
        )}
        confirmLabel={tx('Ya, Keluarkan', 'Yes, Remove')}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void eksekusiHapusAnggota()}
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
      gap: 14,
    },
    topToolsWrap: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    quickPillGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingBottom: 2,
    },
    transferPill: {
      height: 46,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 13,
      borderRadius: 16,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    transferPillText: {
      fontSize: 12.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    card: {
      backgroundColor: w.surface,
      borderColor: w.border,
      borderWidth: 1,
      borderRadius: 24,
      padding: 16,
      gap: 12,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    kickerMk: {
      fontSize: 11,
      fontFamily: fontFamily.bold,
      color: w.textMuted,
      letterSpacing: 0.6,
    },
    classTitle: {
      fontSize: 17,
      fontFamily: fontFamily.extrabold,
      color: w.textPrimary,
    },
    asprakAvatarPill: {
      paddingVertical: 2,
      paddingHorizontal: 2,
    },
    avatarStack: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    asprakCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: w.graphite,
      borderWidth: 2,
      borderColor: w.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    asprakCircleSecond: {
      backgroundColor: w.graphiteSurface,
    },
    asprakCircleText: {
      fontSize: 10.5,
      fontFamily: fontFamily.bold,
      color: w.primary,
    },
    asprakEmptyCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: w.errorBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scheduleStrip: {
      backgroundColor: w.surfaceMuted,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 5,
    },
    scheduleRowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    scheduleItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 1,
    },
    scheduleText: {
      fontSize: 13,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    roomText: {
      fontSize: 12.5,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
    },
    praktikanCountBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: w.surface,
    },
    praktikanCountText: {
      fontSize: 11.5,
      fontFamily: fontFamily.bold,
      color: w.textSecondary,
    },
    cardActions: {
      flexDirection: 'row',
      gap: 8,
    },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
    },
    actionBtnText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    actionBtnPrimary: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
    },
    actionBtnPrimaryText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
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
      gap: 12,
    },
    popupSubtitle: {
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
      marginTop: -6,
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
    tabBar: {
      flexDirection: 'row',
      backgroundColor: w.surfaceMuted,
      borderRadius: radius.pill,
      padding: 4,
      gap: 4,
    },
    tabItem: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabItemActive: {
      backgroundColor: w.surface,
    },
    tabItemText: {
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    tabItemTextActive: {
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    addBox: {
      backgroundColor: w.background,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: w.border,
      padding: 12,
      gap: 10,
    },
    addBoxActions: {
      flexDirection: 'row',
      gap: 8,
    },
    inlineAddPrimary: {
      flex: 1,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    csvInlineBtn: {
      height: 40,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
    },
    csvInlineText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 42,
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
    memberRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: w.surfaceMuted,
    },
    memberAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: w.graphite,
      alignItems: 'center',
      justifyContent: 'center',
    },
    memberAvatarText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.primary,
    },
    rosterName: {
      fontSize: 13.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    rosterNim: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
    },
    rowMoveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    rowMoveText: {
      fontSize: 11.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    rowDelBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: w.errorBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    moveSummaryBox: {
      backgroundColor: w.surfaceMuted,
      borderRadius: 14,
      padding: 12,
      gap: 3,
    },
    moveFromText: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
      marginTop: 4,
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
    emptyRosterText: {
      ...tipe.caption,
      color: w.textMuted,
      textAlign: 'center',
      paddingVertical: 16,
    },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
    cancelBtn: {
      flex: 1,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeBtnFull: {
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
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
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.8 },
  });
