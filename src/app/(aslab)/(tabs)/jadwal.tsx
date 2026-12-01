import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Redirect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Trash2,
} from 'lucide-react-native';

import {
  ConfirmDialogModal,
  DropdownSelect,
} from '@/components/aslab/lab/AslabUi';
import {
  cariBentrokJadwalSesi,
  DAFTAR_HARI_EN,
  DAFTAR_HARI_ID,
  formatYmd,
  hariIniYmd,
  parseYmd,
  useAslabStore,
  type IndeksHari,
  type SesiPertemuan,
} from '@/components/aslab/lab/aslabStore';
import { PickerJam } from '@/components/asisten/PickerJam';
import { PickerTanggal } from '@/components/asisten/PickerTanggal';
import { useToast } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import {
  darkColors,
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';

type ModeKalender = 'harian' | 'mingguan' | 'bulanan';

const JAM_MULAI_GRID = 7;
const JAM_AKHIR_GRID = 18;
const TINGGI_PER_JAM = 74;
const LEBAR_KOLOM_MINGGU = 144;
const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;
const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const BULAN_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const BULAN_SINGKAT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];
const BULAN_SINGKAT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const PALET_PASTEL_TERANG = [
  { bg: '#DDF2FD', border: '#BAE6FD', fg: '#0C4A6E', sub: '#0369A1' },
  { bg: '#FCE7F3', border: '#FBCFE8', fg: '#831843', sub: '#9D174D' },
  { bg: '#FFEDD5', border: '#FED7AA', fg: '#7C2D12', sub: '#9A3412' },
  { bg: '#EDE9FE', border: '#DDD6FE', fg: '#4C1D95', sub: '#5B21B6' },
  { bg: '#DCFCE7', border: '#BBF7D0', fg: '#14532D', sub: '#166534' },
];

const PALET_PASTEL_GELAP = [
  { bg: '#132F44', border: '#1E4968', fg: '#E0F2FE', sub: '#7DD3FC' },
  { bg: '#3B192E', border: '#592545', fg: '#FCE7F3', sub: '#F9A8D4' },
  { bg: '#3D2412', border: '#5C371B', fg: '#FFEDD5', sub: '#FDBA74' },
  { bg: '#271D47', border: '#3D2E6E', fg: '#EDE9FE', sub: '#C4B5FD' },
  { bg: '#143322', border: '#1E4D33', fg: '#DCFCE7', sub: '#86EFAC' },
];

function hashWarna(teks: string, isDark: boolean) {
  let h = 0;
  for (let i = 0; i < teks.length; i += 1) {
    h = (h * 31 + teks.charCodeAt(i)) >>> 0;
  }
  const list = isDark ? PALET_PASTEL_GELAP : PALET_PASTEL_TERANG;
  return list[h % list.length];
}

function keMenit(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

function inisialNama(nama: string): string {
  return nama
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0]?.toUpperCase() ?? '')
    .join('');
}

function tambahHari(ymd: string, delta: number): string {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + delta);
  return formatYmd(d);
}

function hariMingguSeninSabtu(acuanYmd: string): string[] {
  const d = parseYmd(acuanYmd);
  const day = d.getDay();
  const offsetKeSenin = day === 0 ? -6 : 1 - day;
  const senin = new Date(d);
  senin.setDate(d.getDate() + offsetKeSenin);
  return Array.from({ length: 6 }, (_, i) => {
    const cur = new Date(senin);
    cur.setDate(senin.getDate() + i);
    return formatYmd(cur);
  });
}

interface SesiTerletak {
  ev: SesiPertemuan;
  topPx: number;
  heightPx: number;
  colIndex: number;
  totalCols: number;
}

/**
 * Mengelompokkan sesi yang waktunya beririsan ke sub-kolom berdampingan
 * (ala Google Calendar) sehingga kelas di lab berbeda tidak saling menimpa.
 */
function tataLetakSesiHarian(sesiHari: SesiPertemuan[]): {
  items: SesiTerletak[];
  maxCols: number;
} {
  if (sesiHari.length === 0) return { items: [], maxCols: 1 };

  const dasar = sesiHari
    .map((ev) => {
      const mulaiMnt = keMenit(ev.jamMulai);
      const selesaiMnt = Math.max(mulaiMnt + 45, keMenit(ev.jamSelesai));
      const offsetDariAwal = Math.max(0, mulaiMnt - JAM_MULAI_GRID * 60);
      const durasiMnt = selesaiMnt - mulaiMnt;
      const topPx = (offsetDariAwal / 60) * TINGGI_PER_JAM + 2;
      const heightPx = Math.max(78, (durasiMnt / 60) * TINGGI_PER_JAM - 4);
      return { ev, topPx, heightPx, bottomPx: topPx + heightPx };
    })
    .sort((a, b) => a.topPx - b.topPx || b.heightPx - a.heightPx);

  const clusters: (typeof dasar)[] = [];
  let current: typeof dasar = [];
  let maxBottom = -1;

  for (const item of dasar) {
    if (current.length === 0 || item.topPx < maxBottom - 2) {
      current.push(item);
      maxBottom = Math.max(maxBottom, item.bottomPx);
    } else {
      clusters.push(current);
      current = [item];
      maxBottom = item.bottomPx;
    }
  }
  if (current.length > 0) clusters.push(current);

  const items: SesiTerletak[] = [];
  let globalMaxCols = 1;

  for (const cluster of clusters) {
    const colEndBottoms: number[] = [];
    const assigned: {
      ev: SesiPertemuan;
      topPx: number;
      heightPx: number;
      colIndex: number;
    }[] = [];

    for (const item of cluster) {
      let colIdx = colEndBottoms.findIndex((b) => b <= item.topPx + 2);
      if (colIdx === -1) {
        colIdx = colEndBottoms.length;
        colEndBottoms.push(item.bottomPx);
      } else {
        colEndBottoms[colIdx] = item.bottomPx;
      }
      assigned.push({
        ev: item.ev,
        topPx: item.topPx,
        heightPx: item.heightPx,
        colIndex: colIdx,
      });
    }

    const totalCols = Math.max(1, colEndBottoms.length);
    globalMaxCols = Math.max(globalMaxCols, totalCols);
    for (const a of assigned) {
      items.push({ ...a, totalCols });
    }
  }

  return { items, maxCols: globalMaxCols };
}

/**
 * Tab Jadwal Aslab (Clean View):
 * - Header bulan berada tepat di tengah layar tanpa tombol tambah jadwal.
 * - Ketuk blok sesi yang sudah ada apabila perlu memindahkan jam/tanggal/ruangan.
 */
export default function JadwalAslabScreen() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { showToast } = useToast();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);
  const isDark = tc.background === darkColors.background;

  const { currentUser, users, retrySync } = useSession();
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);
  const {
    ruanganLabs,
    kelasList,
    keanggotaanAll,
    sesiAll,
    simpanSesiPertemuan,
    hapusSesiPertemuan,
  } = useAslabStore();

  const s = useMemo(() => buatGaya(tc), [tc]);

  const todayStr = hariIniYmd();
  const [mode, setMode] = useState<ModeKalender>('mingguan');
  const [fokusYmd, setFokusYmd] = useState<string>(todayStr);
  const [filterLabId, setFilterLabId] = useState<string>('ALL');

  // Modal Reschedule Sesi Terpilih
  const [editingSesi, setEditingSesi] = useState<SesiPertemuan | null>(null);
  const [tanggalInput, setTanggalInput] = useState(todayStr);
  const [jamMulaiInput, setJamMulaiInput] = useState('09:40');
  const [jamSelesaiInput, setJamSelesaiInput] = useState('11:40');
  const [ruangIdInput, setRuangIdInput] = useState('');
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const sesiTampil = useMemo(() => {
    if (filterLabId === 'ALL') return sesiAll;
    const ruang = ruanganLabs.find((r) => r.id === filterLabId);
    const namaRuang = ruang?.nama.trim().toLowerCase() ?? '';
    return sesiAll.filter(
      (x) =>
        x.labId === filterLabId ||
        (namaRuang !== '' && x.lab.trim().toLowerCase() === namaRuang),
    );
  }, [sesiAll, filterLabId, ruanganLabs]);

  const fokusDate = useMemo(() => parseYmd(fokusYmd), [fokusYmd]);
  const mingguYmds = useMemo(
    () => hariMingguSeninSabtu(fokusYmd),
    [fokusYmd],
  );

  const daftarJam = useMemo(
    () =>
      Array.from(
        { length: JAM_AKHIR_GRID - JAM_MULAI_GRID + 1 },
        (_, i) => JAM_MULAI_GRID + i,
      ),
    [],
  );

  const selBulanan = useMemo(() => {
    const y = fokusDate.getFullYear();
    const m = fokusDate.getMonth();
    const tglSatu = new Date(y, m, 1, 12, 0, 0);
    const offsetSenin = (tglSatu.getDay() + 6) % 7;
    const jumlahHariBulan = new Date(y, m + 1, 0).getDate();
    const totalSel = Math.ceil((offsetSenin + jumlahHariBulan) / 7) * 7;
    const mulai = new Date(y, m, 1 - offsetSenin, 12, 0, 0);
    return Array.from({ length: totalSel }, (_, idx) => {
      const cur = new Date(mulai);
      cur.setDate(mulai.getDate() + idx);
      const ymd = formatYmd(cur);
      return {
        ymd,
        tgl: cur.getDate(),
        sebulan: cur.getMonth() === m,
        jmlSesi: sesiTampil.filter((x) => x.tanggal === ymd).length,
      };
    });
  }, [fokusDate, sesiTampil]);

  const sesiHariFokus = useMemo(
    () => sesiTampil.filter((x) => x.tanggal === fokusYmd),
    [sesiTampil, fokusYmd],
  );

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const blnSingkat = (m: number) =>
    isEn ? BULAN_SINGKAT_EN[m] : BULAN_SINGKAT_ID[m];
  const namaBulan = isEn
    ? BULAN_EN[fokusDate.getMonth()]
    : BULAN_ID[fokusDate.getMonth()];

  // Judul tengah dinamis sesuai mode: Harian (tanggal hari itu), Mingguan (rentang awal–akhir minggu), Bulanan (Bulan Tahun)
  const judulPeriodeTengah = (() => {
    if (mode === 'harian') {
      const namaHari = isEn
        ? DAFTAR_HARI_EN[fokusDate.getDay() as IndeksHari]
        : DAFTAR_HARI_ID[fokusDate.getDay() as IndeksHari];
      return `${namaHari}, ${fokusDate.getDate()} ${blnSingkat(fokusDate.getMonth())} ${fokusDate.getFullYear()}`;
    }
    if (mode === 'mingguan') {
      const dAwal = parseYmd(mingguYmds[0]);
      const dAkhir = parseYmd(mingguYmds[mingguYmds.length - 1]);
      if (
        dAwal.getMonth() === dAkhir.getMonth() &&
        dAwal.getFullYear() === dAkhir.getFullYear()
      ) {
        return `${dAwal.getDate()} – ${dAkhir.getDate()} ${blnSingkat(dAkhir.getMonth())} ${dAkhir.getFullYear()}`;
      }
      if (dAwal.getFullYear() === dAkhir.getFullYear()) {
        return `${dAwal.getDate()} ${blnSingkat(dAwal.getMonth())} – ${dAkhir.getDate()} ${blnSingkat(dAkhir.getMonth())} ${dAkhir.getFullYear()}`;
      }
      return `${dAwal.getDate()} ${blnSingkat(dAwal.getMonth())} ${dAwal.getFullYear()} – ${dAkhir.getDate()} ${blnSingkat(dAkhir.getMonth())} ${dAkhir.getFullYear()}`;
    }
    return `${namaBulan} ${fokusDate.getFullYear()}`;
  })();

  // 7 lingkaran hari sekitar fokusYmd untuk navigasi cepat di mode Harian
  const deretan7HariHarian = Array.from({ length: 7 }, (_, idx) =>
    tambahHari(fokusYmd, idx - 3),
  );

  const geserPeriode = (arah: -1 | 1) => {
    if (mode === 'harian') {
      setFokusYmd((prev) => tambahHari(prev, arah));
    } else if (mode === 'mingguan') {
      setFokusYmd((prev) => tambahHari(prev, arah * 7));
    } else {
      const d = parseYmd(fokusYmd);
      d.setMonth(d.getMonth() + arah);
      setFokusYmd(formatYmd(d));
    }
  };

  const bukaModalReschedule = (item: SesiPertemuan) => {
    setEditingSesi(item);
    setTanggalInput(item.tanggal);
    setJamMulaiInput(item.jamMulai);
    setJamSelesaiInput(item.jamSelesai);
    setRuangIdInput(item.labId || ruanganLabs[0]?.id || '');
  };

  const validasiReschedule = () => {
    if (!RE_YMD.test(tanggalInput.trim())) {
      showToast(tx('Format tanggal YYYY-MM-DD.', 'Use YYYY-MM-DD format.'));
      return false;
    }
    if (
      !RE_JAM.test(jamMulaiInput.trim()) ||
      !RE_JAM.test(jamSelesaiInput.trim()) ||
      jamSelesaiInput.trim() <= jamMulaiInput.trim()
    ) {
      showToast(tx('Periksa jam mulai & selesai.', 'Check start & end time.'));
      return false;
    }
    const targetLabId = ruangIdInput || ruanganLabs[0]?.id || 'lab-b';
    const targetLabNama =
      ruanganLabs.find((r) => r.id === targetLabId)?.nama ??
      editingSesi?.lab ??
      'Lab';
    const bentrok = cariBentrokJadwalSesi(sesiAll, {
      id: editingSesi?.id,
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

  const eksekusiSimpanReschedule = async () => {
    if (!editingSesi) return;
    const hasil = await simpanSesiPertemuan({
      id: editingSesi.id,
      kelasId: editingSesi.kelasId,
      pertemuanKe: editingSesi.pertemuanKe,
      namaPraktikum: editingSesi.namaPraktikum,
      kelas: editingSesi.kelas,
      ruanganLabId: ruangIdInput || ruanganLabs[0]?.id || 'lab-b',
      topik: editingSesi.topik,
      tanggal: tanggalInput.trim(),
      jamMulai: jamMulaiInput.trim(),
      jamSelesai: jamSelesaiInput.trim(),
    });
    setConfirmSaveOpen(false);
    if (hasil.gagalSimpan) {
      showToast(
        tx(
          `Jadwal gagal disimpan: ${hasil.gagalSimpan}`,
          `Failed to save schedule: ${hasil.gagalSimpan}`,
        ),
      );
      return;
    }
    setEditingSesi(null);
    setFokusYmd(tanggalInput.trim());
    showToast(tx('Jadwal diperbarui.', 'Schedule updated.'));
  };

  const handleHapusSesi = async () => {
    if (!editingSesi) return;
    await hapusSesiPertemuan(editingSesi.id);
    setConfirmDeleteOpen(false);
    setEditingSesi(null);
    showToast(tx('Sesi dihapus.', 'Session deleted.'));
  };

  const infoPesertaSesi = (item: SesiPertemuan) => {
    const mkKey = item.namaPraktikum.trim().toLowerCase();
    const kodeKey = (item.kelas ?? '').trim().toLowerCase();
    const gabunganKey = `${item.namaPraktikum} ${item.kelas ?? ''}`
      .trim()
      .toLowerCase();

    const matchedKelas =
      (item.kelasId
        ? kelasList.find((k) => k.id === item.kelasId)
        : undefined) ??
      (item.labId ? kelasList.find((k) => k.id === item.labId) : undefined) ??
      kelasList.find(
        (k) =>
          k.mataKuliah.trim().toLowerCase() === mkKey &&
          k.kodeKelas.trim().toLowerCase() === kodeKey,
      ) ??
      kelasList.find(
        (k) =>
          k.namaKelas.trim().toLowerCase() === gabunganKey ||
          k.mataKuliah.trim().toLowerCase() === mkKey,
      );

    const targetIds = new Set<string>();
    if (item.kelasId) targetIds.add(item.kelasId);
    if (matchedKelas) targetIds.add(matchedKelas.id);
    if (item.labId) targetIds.add(item.labId);

    const anggotaKelas = keanggotaanAll.filter((k) => targetIds.has(k.labId));

    const uidTerpilih: string[] = [];
    const tambahUid = (uid?: string) => {
      if (!uid || uidTerpilih.includes(uid)) return;
      if (users.some((u) => u.id === uid)) {
        uidTerpilih.push(uid);
      }
    };

    // 1. Prioritas utama: asprakIds pada dokumen sesi & kelas praktikum
    if (Array.isArray(item.asprakIds)) {
      for (const uid of item.asprakIds) tambahUid(uid);
    }
    if (matchedKelas?.asprakIds) {
      for (const uid of matchedKelas.asprakIds) tambahUid(uid);
    }
    for (const a of anggotaKelas) {
      if (a.peran === 'asprak') tambahUid(a.uid);
    }

    // 2. Sertakan asistenId pada dokumen sesi bila belum masuk
    tambahUid(item.asistenId);

    // 3. Cek keanggotaan asprak pada mata kuliah yang sama (untuk sesi lama tanpa kelasId)
    if (uidTerpilih.length < 2) {
      for (const a of keanggotaanAll) {
        if (
          a.peran === 'asprak' &&
          a.mataKuliah.trim().toLowerCase() === mkKey
        ) {
          tambahUid(a.uid);
          if (uidTerpilih.length >= 2) break;
        }
      }
    }

    // 4. Fallback ke akun asisten terdaftar lainnya untuk sesi lama yang hanya menyimpan 1 asistenId
    if (uidTerpilih.length < 2) {
      for (const u of users) {
        if (u.peran === 'asisten') {
          tambahUid(u.id);
          if (uidTerpilih.length >= 2) break;
        }
      }
    }

    const asprakList = uidTerpilih
      .slice(0, 2)
      .map((uid) => {
        const u = users.find((x) => x.id === uid);
        if (!u) return null;
        return {
          uid: u.id,
          nama: u.nama,
          nim: u.nim?.trim() || u.email?.trim() || '-',
        };
      })
      .filter((x): x is { uid: string; nama: string; nim: string } => Boolean(x));

    const asprakInitials = asprakList
      .map((a) => inisialNama(a.nama))
      .filter(Boolean);

    // Pastikan tetap 2 badge profil asprak tampil meskipun lingkungan uji baru memiliki <= 1 akun asisten
    while (asprakInitials.length < 2) {
      asprakInitials.push(asprakInitials.length === 0 ? 'A1' : 'A2');
    }

    const jmlPraktikan = anggotaKelas.filter(
      (a) => a.peran === 'praktikan',
    ).length;
    return { asprakInitials, asprakList, jmlPraktikan };
  };

  const formatJamLabel = (jam: number) => {
    const suffix = jam >= 12 ? 'PM' : 'AM';
    const h12 = jam % 12 === 0 ? 12 : jam % 12;
    return `${String(h12).padStart(2, '0')} ${suffix}`;
  };

  const lebarKolomHarian = Math.max(240, screenWidth - 24 - 58 - 4);
  const kolomHariAktif = mode === 'harian' ? [fokusYmd] : mingguYmds;

  return (
    <View style={s.root}>
      {/* Header Bulan di Tengah + Pilihan Mode Clean */}
      <View style={s.topControls}>
        <View style={s.centeredMonthRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => geserPeriode(-1)}
            style={({ pressed }) => [s.arrowBtn, pressed && s.pressed]}
          >
            <ChevronLeft size={18} color={tc.textPrimary} />
          </Pressable>

          <Pressable
            onPress={() => setFokusYmd(todayStr)}
            style={s.monthCenterBox}
          >
            <Text style={s.monthTitle} numberOfLines={1}>
              {judulPeriodeTengah}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => geserPeriode(1)}
            style={({ pressed }) => [s.arrowBtn, pressed && s.pressed]}
          >
            <ChevronRight size={18} color={tc.textPrimary} />
          </Pressable>
        </View>

        <View style={s.segmentWrap}>
          {(
            [
              { key: 'harian', label: tx('Harian', 'Day') },
              { key: 'mingguan', label: tx('Mingguan', 'Week') },
              { key: 'bulanan', label: tx('Bulanan', 'Month') },
            ] as const
          ).map((opt) => {
            const aktif = mode === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setMode(opt.key);
                  if (opt.key === 'harian') {
                    setFokusYmd(todayStr);
                  }
                }}
                style={[s.segmentItem, aktif && s.segmentItemActive]}
              >
                <Text style={[s.segmentText, aktif && s.segmentTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Filter Ruangan Lab (Semua Lab atau per Lab spesifik) */}
        {ruanganLabs.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.labFilterScroll}
            contentContainerStyle={s.labFilterRow}
          >
            <Pressable
              onPress={() => setFilterLabId('ALL')}
              style={[
                s.labFilterPill,
                filterLabId === 'ALL' && s.labFilterPillActive,
              ]}
            >
              <Text
                style={[
                  s.labFilterText,
                  filterLabId === 'ALL' && s.labFilterTextActive,
                ]}
              >
                {tx('Semua Lab', 'All Labs')}
              </Text>
            </Pressable>
            {ruanganLabs.map((r) => {
              const aktif = filterLabId === r.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => setFilterLabId(r.id)}
                  style={[s.labFilterPill, aktif && s.labFilterPillActive]}
                >
                  <Text
                    style={[s.labFilterText, aktif && s.labFilterTextActive]}
                  >
                    {r.nama}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Strip Lingkaran Tanggal Cepat pada Mode Harian */}
        {mode === 'harian' ? (
          <View style={s.dayCirclesRow}>
            {deretan7HariHarian.map((ymd) => {
              const d = parseYmd(ymd);
              const aktif = ymd === fokusYmd;
              return (
                <Pressable
                  key={ymd}
                  onPress={() => setFokusYmd(ymd)}
                  style={[s.dayCircle, aktif && s.dayCircleActive]}
                >
                  <Text
                    style={[s.dayCircleNum, aktif && s.dayCircleNumActive]}
                  >
                    {d.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      {/* MODE HARIAN & MINGGUAN */}
      {mode !== 'bulanan' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={tc.textPrimary}
              colors={[tc.textPrimary]}
            />
          }
          contentContainerStyle={{
            paddingBottom: layout.tabContentBottomPadding,
          }}
        >
          <View style={s.boardCard}>
            <ScrollView
              horizontal={mode === 'mingguan'}
              showsHorizontalScrollIndicator={false}
              bounces={false}
            >
              {(() => {
                // Hitung tata letak kolom anti-tumpang-tindih untuk tiap hari aktif
                const tataHari = kolomHariAktif.map((ymd) => {
                  const sesiHariIni = sesiTampil.filter(
                    (x) => x.tanggal === ymd,
                  );
                  const layoutHari = tataLetakSesiHarian(sesiHariIni);
                  const colWidth =
                    mode === 'harian'
                      ? lebarKolomHarian
                      : Math.max(LEBAR_KOLOM_MINGGU, layoutHari.maxCols * 124);
                  return { ymd, colWidth, ...layoutHari };
                });

                return (
                  <View>
                    <View style={s.dayHeaderStrip}>
                      <View style={s.tzCell}>
                        <Text style={s.tzText}>WIB</Text>
                      </View>
                      {tataHari.map(({ ymd, colWidth }) => {
                        const d = parseYmd(ymd);
                        const namaHari = isEn
                          ? DAFTAR_HARI_EN[d.getDay() as IndeksHari]
                          : DAFTAR_HARI_ID[d.getDay() as IndeksHari];
                        const isActive = ymd === fokusYmd || ymd === todayStr;

                        return (
                          <Pressable
                            key={ymd}
                            onPress={() => setFokusYmd(ymd)}
                            style={[
                              s.dayHeaderCard,
                              { width: colWidth - 8 },
                              isActive && s.dayHeaderCardActive,
                            ]}
                          >
                            <Text
                              style={[
                                s.dayNameText,
                                isActive && s.dayNameTextActive,
                              ]}
                            >
                              {namaHari}
                            </Text>
                            <Text
                              style={[
                                s.dayNumText,
                                isActive && s.dayNumTextActive,
                              ]}
                            >
                              {d.getDate()}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={s.gridBody}>
                      <View style={s.timeAxisCol}>
                        {daftarJam.map((jam) => (
                          <View
                            key={jam}
                            style={[s.timeAxisSlot, { height: TINGGI_PER_JAM }]}
                          >
                            <Text style={s.timeAxisLabel}>
                              {formatJamLabel(jam)}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {tataHari.map(({ ymd, colWidth, items }) => {
                        const pad = 4;
                        const gap = 4;
                        const innerWidth = colWidth - pad * 2;

                        return (
                          <View
                            key={ymd}
                            style={[
                              s.dayGridCol,
                              {
                                width: colWidth,
                                height: daftarJam.length * TINGGI_PER_JAM,
                              },
                            ]}
                          >
                            {daftarJam.map((jam) => (
                              <View
                                key={jam}
                                style={[
                                  s.hourCellLine,
                                  { height: TINGGI_PER_JAM },
                                ]}
                              />
                            ))}

                            {items.map(
                              ({ ev, topPx, heightPx, colIndex, totalCols }) => {
                                const warna = hashWarna(
                                  `${ev.namaPraktikum}-${ev.kelas}`,
                                  isDark,
                                );
                                const { asprakInitials, jmlPraktikan } =
                                  infoPesertaSesi(ev);
                                const blockWidth =
                                  (innerWidth - gap * (totalCols - 1)) /
                                  totalCols;
                                const leftPx =
                                  pad + colIndex * (blockWidth + gap);

                                return (
                                  <Pressable
                                    key={ev.id}
                                    accessibilityRole="button"
                                    onPress={() => bukaModalReschedule(ev)}
                                    style={({ pressed }) => [
                                      s.eventBlock,
                                      {
                                        top: topPx,
                                        height: heightPx,
                                        left: leftPx,
                                        width: blockWidth,
                                        backgroundColor: warna.bg,
                                        borderColor: warna.border,
                                      },
                                      pressed && s.pressed,
                                    ]}
                                  >
                                    <Text
                                      style={[s.eventTitle, { color: warna.fg }]}
                                      numberOfLines={heightPx < 94 ? 1 : 2}
                                    >
                                      {ev.namaPraktikum} {ev.kelas}
                                      {ev.pertemuanKe
                                        ? ` · P${ev.pertemuanKe}`
                                        : ''}
                                    </Text>

                                    <View style={s.eventMetaRow}>
                                      <Clock size={10} color={warna.sub} />
                                      <Text
                                        style={[
                                          s.eventTime,
                                          { color: warna.sub },
                                        ]}
                                        numberOfLines={1}
                                      >
                                        {ev.jamMulai}–{ev.jamSelesai} · {ev.lab}
                                      </Text>
                                    </View>

                                    <View style={s.avatarStackRow}>
                                      {asprakInitials.map((ini, i) => (
                                        <View
                                          key={`${ev.id}-av-${i}`}
                                          style={[
                                            s.miniAvatar,
                                            i === 1 && s.miniAvatarSecond,
                                            i > 0 && { marginLeft: -4 },
                                          ]}
                                        >
                                          <Text style={s.miniAvatarText}>
                                            {ini}
                                          </Text>
                                        </View>
                                      ))}
                                      {jmlPraktikan > 0 ? (
                                        <Text
                                          style={[
                                            s.plusCountText,
                                            { color: warna.fg },
                                          ]}
                                        >
                                          +{jmlPraktikan}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </Pressable>
                                );
                              },
                            )}
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })()}
            </ScrollView>
          </View>
        </ScrollView>
      ) : (
        /* MODE BULANAN */
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={tc.textPrimary}
              colors={[tc.textPrimary]}
            />
          }
          contentContainerStyle={[
            s.monthWrap,
            { paddingBottom: layout.tabContentBottomPadding },
          ]}
        >
          <View style={s.monthCard}>
            <View style={s.monthWeekdays}>
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((h) => (
                <Text key={h} style={s.monthWeekdayLabel}>
                  {h}
                </Text>
              ))}
            </View>
            <View style={s.monthGrid}>
              {selBulanan.map((cell) => {
                const aktif = cell.ymd === fokusYmd;
                return (
                  <Pressable
                    key={cell.ymd}
                    onPress={() => setFokusYmd(cell.ymd)}
                    style={[s.monthCell, aktif && s.monthCellActive]}
                  >
                    <Text
                      style={[
                        s.monthCellNum,
                        !cell.sebulan && { opacity: 0.3 },
                        aktif && s.monthCellNumActive,
                      ]}
                    >
                      {cell.tgl}
                    </Text>
                    {cell.jmlSesi > 0 ? (
                      <View style={s.monthDot} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            {sesiHariFokus.map((ev) => {
              const warna = hashWarna(
                `${ev.namaPraktikum}-${ev.kelas}`,
                isDark,
              );
              const { asprakInitials } = infoPesertaSesi(ev);
              return (
                <Pressable
                  key={ev.id}
                  onPress={() => bukaModalReschedule(ev)}
                  style={[
                    s.monthEventItem,
                    { backgroundColor: warna.bg, borderColor: warna.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[s.eventTitle, { color: warna.fg }]}>
                      {ev.namaPraktikum} {ev.kelas}
                      {ev.pertemuanKe ? ` · P${ev.pertemuanKe}` : ''}
                    </Text>
                    <Text style={[s.eventTime, { color: warna.sub }]}>
                      {ev.jamMulai}–{ev.jamSelesai} · {ev.lab}
                    </Text>
                  </View>
                  <View style={s.avatarStackRow}>
                    {asprakInitials.map((ini, i) => (
                      <View
                        key={`${ev.id}-mav-${i}`}
                        style={[
                          s.miniAvatar,
                          i === 1 && s.miniAvatarSecond,
                          i > 0 && { marginLeft: -4 },
                        ]}
                      >
                        <Text style={s.miniAvatarText}>{ini}</Text>
                      </View>
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {/* Modal Ubah Jadwal Sesi Terpilih */}
      <Modal
        visible={Boolean(editingSesi)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingSesi(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Pressable
            style={s.modalOverlay}
            onPress={() => setEditingSesi(null)}
          >
            <Pressable
              style={[s.modalSheet, { paddingBottom: insets.bottom + 24 }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={s.modalHandle} />
              <View style={s.modalTitleRow}>
                <Text style={s.modalTitle} numberOfLines={1}>
                  {editingSesi?.namaPraktikum} {editingSesi?.kelas}
                  {editingSesi?.pertemuanKe
                    ? ` · P${editingSesi.pertemuanKe}`
                    : ''}
                </Text>
                <Pressable
                  onPress={() => setConfirmDeleteOpen(true)}
                  style={s.trashBtn}
                >
                  <Trash2 size={15} color={tc.errorFg} />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 12 }}
                style={{ maxHeight: 500 }}
              >
                {editingSesi ? (
                  <View style={{ gap: 6 }}>
                    <Text style={s.label}>
                      {tx('Asprak Pengampu', 'Assigned Assistants')}
                    </Text>
                    {infoPesertaSesi(editingSesi).asprakList.length > 0 ? (
                      <View style={{ gap: 8 }}>
                        {infoPesertaSesi(editingSesi).asprakList.map((a) => (
                          <View key={a.uid} style={s.asprakCardRow}>
                            <View style={s.asprakAvatarLg}>
                              <Text style={s.asprakAvatarLgText}>
                                {inisialNama(a.nama)}
                              </Text>
                            </View>
                            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                              <Text style={s.asprakCardName} numberOfLines={1}>
                                {a.nama}
                              </Text>
                              <Text style={s.asprakCardNim} numberOfLines={1}>
                                {a.nim}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={s.asprakInfoText}>—</Text>
                    )}
                  </View>
                ) : null}

                <PickerTanggal
                  label={tx('Tanggal Pelaksanaan', 'Session Date')}
                  value={tanggalInput}
                  onChange={setTanggalInput}
                  minTanggal="2020-01-01"
                />

                <View style={s.twoCol}>
                  <PickerJam
                    label={tx('Mulai', 'Start')}
                    value={jamMulaiInput}
                    onChange={setJamMulaiInput}
                    minJam={7}
                    maxJam={20}
                  />
                  <PickerJam
                    label={tx('Selesai', 'End')}
                    value={jamSelesaiInput}
                    onChange={setJamSelesaiInput}
                    minJam={7}
                    maxJam={20}
                  />
                </View>

                <DropdownSelect
                  label={tx('Ruangan Lab', 'Lab Room')}
                  value={ruangIdInput}
                  options={ruanganLabs.map((r) => ({
                    label: r.nama,
                    value: r.id,
                  }))}
                  onSelect={setRuangIdInput}
                />
              </ScrollView>

              <View style={s.modalActions}>
                <Pressable
                  onPress={() => setEditingSesi(null)}
                  style={s.cancelBtn}
                >
                  <Text style={s.cancelBtnText}>{tx('Batal', 'Cancel')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (validasiReschedule()) setConfirmSaveOpen(true);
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
        visible={confirmSaveOpen}
        tone="confirm"
        title={tx('Simpan Jadwal Baru?', 'Save New Schedule?')}
        message={tx(
          `Pindahkan ke ${tanggalInput} (${jamMulaiInput}–${jamSelesaiInput})?`,
          `Move session to ${tanggalInput} (${jamMulaiInput}–${jamSelesaiInput})?`,
        )}
        confirmLabel={tx('Ya, Simpan', 'Yes, Save')}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={() => void eksekusiSimpanReschedule()}
      />

      <ConfirmDialogModal
        visible={confirmDeleteOpen}
        tone="danger"
        title={tx('Hapus Sesi?', 'Delete Session?')}
        message={tx(
          `Hapus sesi ini dari jadwal tanggal ${tanggalInput}?`,
          `Remove this session from ${tanggalInput}?`,
        )}
        confirmLabel={tx('Ya, Hapus', 'Yes, Delete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleHapusSesi()}
      />
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: w.background },
    topControls: {
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s3,
      paddingBottom: spacing.s3,
      gap: 10,
    },
    centeredMonthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 14,
    },
    arrowBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    monthCenterBox: {
      minWidth: 165,
      alignItems: 'center',
    },
    monthTitle: {
      fontSize: 18,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      textAlign: 'center',
    },
    segmentWrap: {
      flexDirection: 'row',
      backgroundColor: w.surfaceMuted,
      borderRadius: radius.pill,
      padding: 4,
      alignSelf: 'center',
    },
    segmentItem: {
      paddingHorizontal: 22,
      paddingVertical: 7,
      borderRadius: radius.pill,
    },
    segmentItemActive: {
      backgroundColor: w.surface,
    },
    segmentText: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textMuted,
    },
    segmentTextActive: {
      color: w.textPrimary,
      fontFamily: fontFamily.bold,
    },
    dayCirclesRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
      marginTop: 2,
    },
    dayCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCircleActive: {
      backgroundColor: w.primary,
      borderColor: w.primaryPressed,
    },
    dayCircleNum: {
      fontSize: 13,
      fontFamily: fontFamily.bold,
      color: w.textSecondary,
    },
    dayCircleNumActive: {
      color: w.onPrimary,
    },
    boardCard: {
      marginHorizontal: layout.screenPadding,
      backgroundColor: w.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: w.border,
      paddingVertical: 12,
      overflow: 'hidden',
    },
    dayHeaderStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: w.border,
    },
    tzCell: {
      width: 58,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tzText: {
      fontSize: 10,
      fontFamily: fontFamily.bold,
      color: w.textMuted,
    },
    dayHeaderCard: {
      marginHorizontal: 4,
      paddingVertical: 10,
      borderRadius: 16,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    dayHeaderCardActive: {
      backgroundColor: w.sesiDibukaBg,
      borderWidth: 1,
      borderColor: w.radiusInsideBorder,
    },
    dayNameText: {
      fontSize: 11,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    dayNameTextActive: {
      color: w.sesiDibukaFg,
      fontFamily: fontFamily.bold,
    },
    dayNumText: {
      fontSize: 21,
      fontFamily: fontFamily.extrabold,
      color: w.textPrimary,
    },
    dayNumTextActive: {
      color: w.sesiDibukaFg,
    },
    gridBody: {
      flexDirection: 'row',
    },
    timeAxisCol: {
      width: 58,
    },
    timeAxisSlot: {
      alignItems: 'center',
      paddingTop: 6,
    },
    timeAxisLabel: {
      fontSize: 10,
      fontFamily: fontFamily.semibold,
      color: w.textMuted,
    },
    dayGridCol: {
      position: 'relative',
      borderLeftWidth: 1,
      borderLeftColor: w.border,
    },
    hourCellLine: {
      borderBottomWidth: 1,
      borderBottomColor: w.surfaceMuted,
    },
    eventBlock: {
      position: 'absolute',
      borderRadius: 14,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 7,
      justifyContent: 'space-between',
      overflow: 'hidden',
    },
    eventTitle: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      lineHeight: 15,
    },
    eventMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    eventTime: {
      fontSize: 10,
      fontFamily: fontFamily.semibold,
    },
    avatarStackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 2,
    },
    miniAvatar: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: w.graphite,
      borderWidth: 1.5,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniAvatarSecond: {
      backgroundColor: w.graphiteSurface,
    },
    miniAvatarText: {
      fontSize: 8.5,
      fontFamily: fontFamily.bold,
      color: '#FFFFFF',
    },
    plusCountText: {
      fontSize: 10,
      fontFamily: fontFamily.bold,
      marginLeft: 5,
    },
    monthWrap: {
      paddingHorizontal: layout.screenPadding,
      gap: 14,
    },
    monthCard: {
      backgroundColor: w.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: w.border,
      padding: 14,
      gap: 8,
    },
    monthWeekdays: { flexDirection: 'row' },
    monthWeekdayLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 11,
      fontFamily: fontFamily.bold,
      color: w.textMuted,
    },
    monthGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    monthCell: {
      width: '14.28%',
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    monthCellActive: {
      backgroundColor: w.primary,
    },
    monthCellNum: {
      fontSize: 13,
      fontFamily: fontFamily.semibold,
      color: w.textPrimary,
    },
    monthCellNumActive: {
      color: w.onPrimary,
      fontFamily: fontFamily.bold,
    },
    monthDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: w.sesiDibukaFg,
    },
    monthEventItem: {
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: w.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 22,
      paddingTop: 12,
      gap: 12,
      borderTopWidth: 1,
      borderColor: w.border,
    },
    modalHandle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: w.border,
    },
    modalTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    modalTitle: {
      fontSize: 16,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      flex: 1,
    },
    asprakInfoChip: {
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 12,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
    },
    asprakInfoText: {
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    labFilterScroll: {
      marginHorizontal: -layout.screenPadding,
    },
    labFilterRow: {
      paddingHorizontal: layout.screenPadding,
      paddingVertical: 2,
      gap: 6,
      flexGrow: 1,
      justifyContent: 'space-between',
    },
    labFilterPill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
    },
    labFilterPillActive: {
      backgroundColor: w.graphite,
      borderColor: w.graphite,
    },
    labFilterText: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    labFilterTextActive: {
      color: w.onGraphite,
      fontFamily: fontFamily.bold,
    },
    asprakCardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: w.surfaceMuted,
    },
    asprakAvatarLg: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: w.graphite,
      alignItems: 'center',
      justifyContent: 'center',
    },
    asprakAvatarLgText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.primary,
    },
    asprakCardName: {
      fontSize: 13.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    asprakCardNim: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
    },
    trashBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: w.errorBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    nudgeChip: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 8,
      backgroundColor: w.surfaceMuted,
      borderWidth: 1,
      borderColor: w.border,
    },
    nudgeText: {
      fontSize: 11,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    label: {
      fontSize: 12,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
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
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
    },
    cancelBtn: {
      flex: 1,
      height: 48,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: w.border,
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
      height: 48,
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
