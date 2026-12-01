import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react-native';

import {
  DropdownSelect,
  type DropdownOption,
} from '@/components/aslab/lab/AslabUi';
import {
  ImportReviewList,
  type FieldDefinisiReview,
  type ItemReviewTampil,
} from '@/components/aslab/lab/ImportReviewList';
import {
  DAFTAR_HARI_EN,
  DAFTAR_HARI_ID,
  useAslabStore,
  type IndeksHari,
  type RuangLabFisik,
} from '@/components/aslab/lab/aslabStore';
import {
  HEADER_CSV,
  pilihDanBacaCsv,
  unduhTemplateCsv,
} from '@/components/aslab/lab/csvLab';
import { useLabI18n } from '@/components/aslab/lab/i18nLab';
import type { StatusBarisReview } from '@/components/aslab/lab/validasiManajemenLab';
import { Tombol, useToast } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { HasilBulk } from '@/data/dummy';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type,
  type ThemeColors,
} from '@/theme/tokens';
import { dalamJamOperasional } from '@/utils/statusSesi';

type KeyFieldKelas =
  | 'kode_kelas'
  | 'ruangan_lab'
  | 'hari'
  | 'jam_mulai'
  | 'jam_selesai'
  | 'tanggal_mulai';

interface BarisReviewKelasCsv {
  id: string;
  nomorBaris: number;
  diterima: boolean;
  kode_kelas: string;
  ruangan_lab: string;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  tanggal_mulai: string;
}

const RE_JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;

function parseHariCsv(teks: string): IndeksHari | null {
  const k = teks.trim().toLowerCase();
  if (!k) return null;
  if (k === '0' || k === 'minggu' || k === 'sunday' || k === 'min' || k === 'sun') return 0;
  if (k === '1' || k === 'senin' || k === 'monday' || k === 'sen' || k === 'mon') return 1;
  if (k === '2' || k === 'selasa' || k === 'tuesday' || k === 'sel' || k === 'tue') return 2;
  if (k === '3' || k === 'rabu' || k === 'wednesday' || k === 'rab' || k === 'wed') return 3;
  if (k === '4' || k === 'kamis' || k === 'thursday' || k === 'kam' || k === 'thu') return 4;
  if (k === '5' || k === 'jumat' || k === "jum'at" || k === 'friday' || k === 'jum' || k === 'fri') return 5;
  if (k === '6' || k === 'sabtu' || k === 'saturday' || k === 'sab' || k === 'sat') return 6;
  return null;
}

function cocokkanRuang(
  teks: string,
  ruanganLabs: RuangLabFisik[],
): RuangLabFisik | undefined {
  const k = teks.trim().toLowerCase();
  if (!k) return undefined;
  return ruanganLabs.find(
    (r) => r.nama.trim().toLowerCase() === k || r.id.trim().toLowerCase() === k,
  );
}

/**
 * Layar Impor Kelas CSV (FR-28, FR-31).
 * Judul tunggal bersih: "Impor Kelas CSV", pemilihan Mata Kuliah memakai DropdownSelect.
 */
export default function BulkLabScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { themeColors, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);
  const { t } = useLabI18n();
  const styles = useMemo(() => buatGaya(themeColors), [themeColors]);

  const { currentUser } = useSession();
  const { mataKuliahList, ruanganLabs, kelasList, buatKelasBaru } =
    useAslabStore();

  const mkOptions = useMemo<DropdownOption[]>(
    () =>
      mataKuliahList.map((m) => ({
        label: m.nama,
        value: m.nama,
        subtitle: `${m.jumlahPertemuan} ${isEn ? 'meetings' : 'pertemuan'} · Grace ${m.graceMenit}m`,
      })),
    [mataKuliahList, isEn],
  );

  const [mataKuliah, setMataKuliah] = useState<string>(
    mataKuliahList[0]?.nama ?? '',
  );
  const [namaFile, setNamaFile] = useState<string | null>(null);
  const [barisCsv, setBarisCsv] = useState<BarisReviewKelasCsv[]>([]);
  const [errorCsv, setErrorCsv] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hasilSimpan, setHasilSimpan] = useState<HasilBulk | null>(null);

  useEffect(() => {
    if (!mataKuliah && mataKuliahList.length > 0) {
      setMataKuliah(mataKuliahList[0].nama);
    }
  }, [mataKuliah, mataKuliahList]);

  const fields = useMemo<FieldDefinisiReview<KeyFieldKelas>[]>(
    () => [
      {
        key: 'kode_kelas',
        label: tx('Kode Kelas', 'Class Code'),
        placeholder: 'B1',
      },
      {
        key: 'ruangan_lab',
        label: tx('Ruangan Lab', 'Lab Room'),
        placeholder: 'Lab B',
      },
      {
        key: 'hari',
        label: tx('Hari Rutin', 'Weekday'),
        placeholder: 'Jumat',
      },
      {
        key: 'jam_mulai',
        label: tx('Jam Mulai (HH:mm)', 'Start Time (HH:mm)'),
        placeholder: '09:40',
      },
      {
        key: 'jam_selesai',
        label: tx('Jam Selesai (HH:mm)', 'End Time (HH:mm)'),
        placeholder: '11:40',
      },
      {
        key: 'tanggal_mulai',
        label: tx('Tanggal Mulai (YYYY-MM-DD)', 'Start Date (YYYY-MM-DD)'),
        placeholder: '2026-12-04',
      },
    ],
    [isEn],
  );

  const evaluasiBaris = useCallback(
    (
      b: BarisReviewKelasCsv,
      semua: BarisReviewKelasCsv[],
    ): {
      status: StatusBarisReview;
      pesan?: string;
      ruang?: RuangLabFisik;
      hariIdx?: IndeksHari;
    } => {
      const masalah: string[] = [];
      const mkBersih = mataKuliah.trim();
      const kodeBersih = b.kode_kelas.trim();

      if (!mkBersih) {
        masalah.push(tx('Mata kuliah wajib dipilih', 'Course is required'));
      }
      if (!kodeBersih) {
        masalah.push(tx('Kode kelas kosong', 'Class code is empty'));
      }

      const ruang = cocokkanRuang(b.ruangan_lab, ruanganLabs);
      if (!ruang) {
        masalah.push(
          tx(
            `Ruangan "${b.ruangan_lab || '-'}" tidak ditemukan`,
            `Room "${b.ruangan_lab || '-'}" not found`,
          ),
        );
      }

      const hariIdx = parseHariCsv(b.hari);
      if (hariIdx === null || hariIdx === 0) {
        masalah.push(
          tx('Hari harus Senin–Sabtu', 'Weekday must be Monday–Saturday'),
        );
      }

      const jamMulai = b.jam_mulai.trim();
      const jamSelesai = b.jam_selesai.trim();
      if (!RE_JAM.test(jamMulai) || !RE_JAM.test(jamSelesai)) {
        masalah.push(tx('Format jam wajib HH:mm', 'Time format must be HH:mm'));
      } else if (jamSelesai <= jamMulai) {
        masalah.push(
          tx('Jam selesai harus setelah jam mulai', 'End time must be after start'),
        );
      } else if (!dalamJamOperasional({ jamMulai, jamSelesai })) {
        masalah.push(
          tx('Jam di luar operasional 07:00–20:00', 'Outside 07:00–20:00 hours'),
        );
      }

      if (!RE_YMD.test(b.tanggal_mulai.trim())) {
        masalah.push(
          tx('Tanggal mulai wajib YYYY-MM-DD', 'Start date must be YYYY-MM-DD'),
        );
      }

      if (masalah.length > 0) {
        return { status: 'invalid', pesan: masalah.join(' · ') };
      }

      const kunciKelas = `${mkBersih.toLowerCase()}::${kodeBersih.toLowerCase()}`;
      const sudahAdaDb = kelasList.some(
        (k) =>
          k.mataKuliah.trim().toLowerCase() === mkBersih.toLowerCase() &&
          k.kodeKelas.trim().toLowerCase() === kodeBersih.toLowerCase(),
      );
      const duplikatCsv = semua.some(
        (lain) =>
          lain.id !== b.id &&
          lain.nomorBaris < b.nomorBaris &&
          `${mkBersih.toLowerCase()}::${lain.kode_kelas.trim().toLowerCase()}` ===
            kunciKelas,
      );

      if (sudahAdaDb || duplikatCsv) {
        return {
          status: 'duplikat',
          pesan: sudahAdaDb
            ? tx('Kelas sudah ada di database', 'Class already exists')
            : tx('Kode kelas duplikat di file CSV', 'Duplicate class code in CSV'),
        };
      }

      return { status: 'valid', ruang, hariIdx: hariIdx! };
    },
    [mataKuliah, ruanganLabs, kelasList, isEn],
  );

  const itemsReview = useMemo<ItemReviewTampil<KeyFieldKelas>[]>(() => {
    return barisCsv.map((b) => {
      const ev = evaluasiBaris(b, barisCsv);
      const hariLabel =
        ev.hariIdx !== undefined
          ? isEn
            ? DAFTAR_HARI_EN[ev.hariIdx]
            : DAFTAR_HARI_ID[ev.hariIdx]
          : b.hari;
      return {
        id: b.id,
        nomorBaris: b.nomorBaris,
        diterima: b.diterima,
        status: ev.status,
        judulUtama:
          mataKuliah.trim() && b.kode_kelas.trim()
            ? `${mataKuliah.trim()} ${b.kode_kelas.trim()}`
            : b.kode_kelas.trim() || `Baris #${b.nomorBaris}`,
        subjudul: [
          b.ruangan_lab || '-',
          hariLabel || '-',
          b.jam_mulai && b.jam_selesai ? `${b.jam_mulai}–${b.jam_selesai}` : null,
          b.tanggal_mulai || null,
        ]
          .filter(Boolean)
          .join(' · '),
        pesanMasalah: ev.pesan,
        nilaiField: {
          kode_kelas: b.kode_kelas,
          ruangan_lab: b.ruangan_lab,
          hari: b.hari,
          jam_mulai: b.jam_mulai,
          jam_selesai: b.jam_selesai,
          tanggal_mulai: b.tanggal_mulai,
        },
      };
    });
  }, [barisCsv, evaluasiBaris, mataKuliah, isEn]);

  const handleUnduhTemplate = async () => {
    const res = await unduhTemplateCsv('lab');
    showToast(res.ok ? t('templateReadyToast') : t('templateErrorToast'));
  };

  const handlePilihCsv = async () => {
    setErrorCsv(null);
    setHasilSimpan(null);
    const res = await pilihDanBacaCsv('lab');
    if (!res.ok) {
      if (res.canceled) return;
      if (res.errorKind === 'header') {
        setErrorCsv(
          t('csvHeaderError', { cols: HEADER_CSV.lab.join(', ') }),
        );
      } else if (res.errorKind === 'empty') {
        setErrorCsv(t('csvEmptyError'));
      } else {
        setErrorCsv(t('csvCorruptError'));
      }
      return;
    }

    setNamaFile(res.fileName);
    const mapped: BarisReviewKelasCsv[] = res.rows.map((r, idx) => ({
      id: `kelas-row-${Date.now()}-${idx}`,
      nomorBaris: idx + 1,
      diterima: true,
      kode_kelas: r.kode_kelas ?? '',
      ruangan_lab: r.ruangan_lab ?? '',
      hari: r.hari ?? '',
      jam_mulai: r.jam_mulai ?? '',
      jam_selesai: r.jam_selesai ?? '',
      tanggal_mulai: r.tanggal_mulai ?? '',
    }));
    setBarisCsv(mapped);
  };

  const handleToggleTerima = useCallback((id: string) => {
    setBarisCsv((prev) =>
      prev.map((b) => (b.id === id ? { ...b, diterima: !b.diterima } : b)),
    );
  }, []);

  const handleTerimaSemuaValid = useCallback(() => {
    setBarisCsv((prev) =>
      prev.map((b) => {
        const ev = evaluasiBaris(b, prev);
        return ev.status === 'valid' ? { ...b, diterima: true } : b;
      }),
    );
  }, [evaluasiBaris]);

  const handleTolakSemua = useCallback(() => {
    setBarisCsv((prev) => prev.map((b) => ({ ...b, diterima: false })));
  }, []);

  const handleUbahField = useCallback(
    (id: string, key: KeyFieldKelas, nilai: string) => {
      setHasilSimpan(null);
      setBarisCsv((prev) =>
        prev.map((b) => (b.id === id ? { ...b, [key]: nilai } : b)),
      );
    },
    [],
  );

  const handleSimpan = async () => {
    if (menyimpan) return;
    if (!mataKuliah.trim()) {
      setErrorCsv(t('valMkKosong'));
      return;
    }

    const barisValid = barisCsv
      .filter((b) => b.diterima)
      .map((b) => ({ baris: b, ev: evaluasiBaris(b, barisCsv) }))
      .filter(
        (x) =>
          x.ev.status === 'valid' && x.ev.ruang && x.ev.hariIdx !== undefined,
      );

    if (barisValid.length === 0) return;

    setMenyimpan(true);
    try {
      let berhasil = 0;
      const gagal: { baris: number; alasan: string }[] = [];

      for (const { baris, ev } of barisValid) {
        const res = await buatKelasBaru(
          {
            mataKuliah: mataKuliah.trim(),
            kodeKelas: baris.kode_kelas.trim(),
            ruanganLabId: ev.ruang!.id,
            hariRutin: ev.hariIdx!,
            jamMulai: baris.jam_mulai.trim(),
            jamSelesai: baris.jam_selesai.trim(),
            tanggalMulai: baris.tanggal_mulai.trim(),
          },
          [],
          [],
        );
        if (res.ok) {
          berhasil += 1;
        } else {
          gagal.push({ baris: baris.nomorBaris, alasan: res.alasan });
        }
      }

      setHasilSimpan({ berhasil, gagal });
      if (berhasil > 0) {
        showToast(t('resultSuccessCount', { count: berhasil }));
      }
    } finally {
      setMenyimpan(false);
    }
  };

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('cancel')}
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={themeColors.textPrimary} />
        </Pressable>
        <Text style={styles.topBarTitle} numberOfLines={1}>
          {tx('Impor Kelas CSV', 'Import Classes CSV')}
        </Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, spacing.s6) + spacing.s6 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Langkah 1: Mata Kuliah (Dropdown) & Unduh Template */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('step1Config')}</Text>

            <DropdownSelect
              label={t('fieldMataKuliah')}
              value={mataKuliah}
              placeholder={tx('Pilih mata kuliah…', 'Select course…')}
              options={mkOptions}
              disabled={menyimpan || mkOptions.length === 0}
              onSelect={(val) => {
                setMataKuliah(val);
                if (errorCsv) setErrorCsv(null);
              }}
            />

            <Tombol
              variant="sekunder"
              icon={<Download size={16} color={themeColors.textPrimary} />}
              onPress={handleUnduhTemplate}
            >
              {t('downloadTemplate')}
            </Tombol>
          </View>

          {/* Langkah 2: Unggah File CSV */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('step2Upload')}</Text>
            <Tombol
              variant="primer"
              icon={<Upload size={16} color={themeColors.onPrimary} />}
              disabled={menyimpan}
              onPress={handlePilihCsv}
            >
              {namaFile ? t('replaceCsvBtn') : t('pickCsvBtn')}
            </Tombol>
            {namaFile ? (
              <View style={styles.fileInfoRow}>
                <FileSpreadsheet size={16} color={themeColors.sesiDibukaFg} />
                <Text style={styles.fileInfoText}>
                  {t('pickedFileLabel', {
                    name: namaFile,
                    count: barisCsv.length,
                  })}
                </Text>
              </View>
            ) : null}
            {errorCsv ? (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Text style={styles.errorText}>{errorCsv}</Text>
              </View>
            ) : null}
          </View>

          {/* Langkah 3: Review & Koreksi Baris */}
          <View style={styles.sectionWrap}>
            <Text style={styles.sectionTitle}>{t('step3Review')}</Text>
            <ImportReviewList
              items={itemsReview}
              fields={fields}
              onToggleTerima={handleToggleTerima}
              onTerimaSemuaValid={handleTerimaSemuaValid}
              onTolakSemua={handleTolakSemua}
              onUbahField={handleUbahField}
              onSimpan={handleSimpan}
              menyimpan={menyimpan}
              hasilSimpan={hasilSimpan}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
    topBarTitle: {
      ...type.h2,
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
      gap: spacing.s4,
    },
    card: {
      borderRadius: 22,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      padding: spacing.s4,
      gap: spacing.s3,
    },
    sectionWrap: { gap: spacing.s3 },
    sectionTitle: {
      ...type.cardTitle,
      color: w.textPrimary,
    },
    fileInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s2,
      borderRadius: radius.button,
      backgroundColor: w.sesiDibukaBg,
      paddingHorizontal: spacing.s3,
      paddingVertical: spacing.s2 + 2,
    },
    fileInfoText: {
      ...type.caption,
      fontFamily: fontFamily.bold,
      color: w.sesiDibukaFg,
      flex: 1,
    },
    errorBox: {
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: w.dangerBorder,
      backgroundColor: w.errorBg,
      padding: spacing.s3,
    },
    errorText: {
      ...type.caption,
      fontFamily: fontFamily.semibold,
      color: w.errorFg,
    },
    pressed: { opacity: 0.78 },
  });
