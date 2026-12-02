import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SimpanKelasModal,
  type FaseSimpanKelas,
} from '@/components/aslab/lab/SimpanKelasModal';
import {
  cariBentrokJadwalKelasRutin,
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

  const { currentUser, users } = useSession();
  const { mataKuliahList, ruanganLabs, kelasList, sesiAll, buatKelasBaru } =
    useAslabStore();

  const poolAsprak = useMemo(
    () =>
      users
        .filter((u) => u.peran === 'asisten')
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [users],
  );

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
  const [asprak1Id, setAsprak1Id] = useState<string>('');
  const [asprak2Id, setAsprak2Id] = useState<string>('');
  const [namaFile, setNamaFile] = useState<string | null>(null);
  const [barisCsv, setBarisCsv] = useState<BarisReviewKelasCsv[]>([]);
  const [errorCsv, setErrorCsv] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hasilSimpan, setHasilSimpan] = useState<HasilBulk | null>(null);
  const [modalFase, setModalFase] = useState<FaseSimpanKelas>('idle');
  const [progresSimpan, setProgresSimpan] = useState({
    selesai: 0,
    total: 0,
    berhasil: 0,
    gagal: 0,
  });
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const arahkanKeKelolaKelas = useCallback(
    (mkTarget: string) => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      setModalFase('idle');
      router.replace({
        pathname: '/(aslab)/lab/kelola-kelas' as any,
        params: { mk: mkTarget },
      });
    },
    [router],
  );

  useEffect(() => {
    if (!mataKuliah && mataKuliahList.length > 0) {
      setMataKuliah(mataKuliahList[0].nama);
    }
  }, [mataKuliah, mataKuliahList]);

  useEffect(() => {
    if (!asprak1Id && poolAsprak[0]) {
      setAsprak1Id(poolAsprak[0].id);
    }
    if (!asprak2Id && poolAsprak[1]) {
      setAsprak2Id(poolAsprak[1].id);
    }
  }, [asprak1Id, asprak2Id, poolAsprak]);

  const asprak1Options = useMemo<DropdownOption[]>(
    () =>
      poolAsprak
        .filter((u) => u.id !== asprak2Id)
        .map((u) => ({
          label: u.nama,
          value: u.id,
          subtitle: u.nim ?? u.email ?? '',
        })),
    [poolAsprak, asprak2Id],
  );

  const asprak2Options = useMemo<DropdownOption[]>(
    () =>
      poolAsprak
        .filter((u) => u.id !== asprak1Id)
        .map((u) => ({
          label: u.nama,
          value: u.id,
          subtitle: u.nim ?? u.email ?? '',
        })),
    [poolAsprak, asprak1Id],
  );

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

      const mkRule = mataKuliahList.find(
        (m) => m.nama.trim().toLowerCase() === mkBersih.toLowerCase(),
      );
      const jmlPertemuan = mkRule?.jumlahPertemuan ?? 8;
      const bentrokDb = cariBentrokJadwalKelasRutin(sesiAll, {
        ruanganLabId: ruang!.id,
        ruanganLabNama: ruang!.nama,
        hariRutin: hariIdx!,
        jamMulai,
        jamSelesai,
        tanggalMulai: b.tanggal_mulai.trim(),
        jumlahPertemuan: jmlPertemuan,
      });
      if (bentrokDb) {
        return {
          status: 'invalid',
          pesan: tx(
            `Bentrok di ${ruang!.nama} (${bentrokDb.tanggal}) dengan ${bentrokDb.bentrok.namaPraktikum} ${bentrokDb.bentrok.kelas}`,
            `Conflicts in ${ruang!.nama} (${bentrokDb.tanggal}) with ${bentrokDb.bentrok.namaPraktikum} ${bentrokDb.bentrok.kelas}`,
          ),
        };
      }

      return { status: 'valid', ruang, hariIdx: hariIdx! };
    },
    [mataKuliah, mataKuliahList, ruanganLabs, kelasList, sesiAll, isEn],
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

    const asprakTerpilih = Array.from(
      new Set([asprak1Id, asprak2Id].filter(Boolean)),
    );
    if (asprakTerpilih.length !== 2) {
      setErrorCsv(
        tx(
          'Pilih tepat 2 Asprak pengampu di Langkah 1 sebelum menyimpan.',
          'Select 2 Asprak in Step 1 before saving.',
        ),
      );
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

    const mkTarget = mataKuliah.trim();
    setMenyimpan(true);
    setModalFase('saving');
    setProgresSimpan({
      selesai: 0,
      total: barisValid.length,
      berhasil: 0,
      gagal: 0,
    });
    // Beri jeda 1 frame agar overlay loading langsung ter-render sebelum proses tulis Firestore
    await new Promise((resolve) => setTimeout(resolve, 40));
    let berhasil = 0;
    const gagal: { baris: number; alasan: string }[] = [];
    try {
      for (let i = 0; i < barisValid.length; i += 1) {
        const { baris, ev } = barisValid[i];
        const res = await buatKelasBaru(
          {
            mataKuliah: mkTarget,
            kodeKelas: baris.kode_kelas.trim(),
            ruanganLabId: ev.ruang!.id,
            hariRutin: ev.hariIdx!,
            jamMulai: baris.jam_mulai.trim(),
            jamSelesai: baris.jam_selesai.trim(),
            tanggalMulai: baris.tanggal_mulai.trim(),
          },
          asprakTerpilih,
          [],
        );
        if (res.ok) {
          berhasil += 1;
        } else {
          gagal.push({ baris: baris.nomorBaris, alasan: res.alasan });
        }
        setProgresSimpan({
          selesai: i + 1,
          total: barisValid.length,
          berhasil,
          gagal: gagal.length,
        });
      }

      setHasilSimpan({ berhasil, gagal });
      if (berhasil > 0) {
        setModalFase('success');
        showToast(t('resultSuccessCount', { count: berhasil }));
        redirectTimerRef.current = setTimeout(() => {
          arahkanKeKelolaKelas(mkTarget);
        }, 1400);
      } else {
        setModalFase('idle');
        showToast(
          gagal[0]?.alasan ??
            tx(
              'Tidak ada kelas yang berhasil disimpan.',
              'No classes were saved.',
            ),
        );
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
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(aslab)/lab/kelola-kelas' as any);
          }}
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
          style={{ flex: 1 }}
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

            <DropdownSelect
              label={tx('Asprak Pengampu 1 (Wajib)', 'Assistant 1 (Required)')}
              value={asprak1Id}
              placeholder={tx('Pilih asprak pertama…', 'Select first assistant…')}
              options={asprak1Options}
              disabled={menyimpan || asprak1Options.length === 0}
              onSelect={(val) => {
                setAsprak1Id(val);
                if (errorCsv) setErrorCsv(null);
              }}
            />

            <DropdownSelect
              label={tx('Asprak Pengampu 2 (Wajib)', 'Assistant 2 (Required)')}
              value={asprak2Id}
              placeholder={tx('Pilih asprak kedua…', 'Select second assistant…')}
              options={asprak2Options}
              disabled={menyimpan || asprak2Options.length === 0}
              onSelect={(val) => {
                setAsprak2Id(val);
                if (errorCsv) setErrorCsv(null);
              }}
            />

            <View style={styles.csvActionRow}>
              <Tombol
                variant="sekunder"
                icon={<Download size={15} color={themeColors.textPrimary} />}
                onPress={handleUnduhTemplate}
                style={{ flex: 1 }}
              >
                {t('downloadTemplate')}
              </Tombol>
              <Tombol
                variant="primer"
                icon={<Upload size={15} color={themeColors.onPrimary} />}
                disabled={menyimpan}
                onPress={handlePilihCsv}
                style={{ flex: 1 }}
              >
                {namaFile ? t('replaceCsvBtn') : t('pickCsvBtn')}
              </Tombol>
            </View>

            {namaFile ? (
              <View style={styles.fileInfoRow}>
                <FileSpreadsheet size={15} color={themeColors.sesiDibukaFg} />
                <Text style={styles.fileInfoText} numberOfLines={1}>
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
              onHapusBaris={(id) => {
                setHasilSimpan(null);
                setBarisCsv((prev) => prev.filter((b) => b.id !== id));
              }}
              onSimpan={handleSimpan}
              menyimpan={menyimpan}
              hasilSimpan={hasilSimpan}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <SimpanKelasModal
        fase={modalFase}
        judulLoading={tx('Menyimpan Kelas…', 'Saving Classes…')}
        subLoading={tx(
          `Memproses ${progresSimpan.selesai} dari ${progresSimpan.total} kelas (${mataKuliah.trim()})`,
          `Processing ${progresSimpan.selesai} of ${progresSimpan.total} classes (${mataKuliah.trim()})`,
        )}
        persenProgress={
          progresSimpan.total > 0
            ? (progresSimpan.selesai / progresSimpan.total) * 100
            : 15
        }
        judulSukses={tx(
          `${progresSimpan.berhasil} Kelas Berhasil Dibuat!`,
          `${progresSimpan.berhasil} Classes Created!`,
        )}
        subSukses={
          progresSimpan.gagal > 0
            ? tx(
                `${mataKuliah.trim()} · ${progresSimpan.gagal} baris dilewati. Membuka daftar kelas…`,
                `${mataKuliah.trim()} · ${progresSimpan.gagal} row(s) skipped. Opening class list…`,
              )
            : tx(
                `${mataKuliah.trim()} · Sesi rutin otomatis terjadwal. Membuka daftar kelas…`,
                `${mataKuliah.trim()} · Weekly sessions scheduled. Opening class list…`,
              )
        }
        labelTombolSukses={tx('Lihat Daftar Kelas', 'View Class List')}
        onLanjutSukses={() => arahkanKeKelolaKelas(mataKuliah.trim())}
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
    csvActionRow: {
      flexDirection: 'row',
      gap: spacing.s2,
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
    popupOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.52)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.s5,
    },
    popupCard: {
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
    popupIconCircleLoading: {
      width: 68,
      height: 68,
      borderRadius: radius.pill,
      backgroundColor: w.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    popupIconCircleSuccess: {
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
    popupTitle: {
      fontSize: 17,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      textAlign: 'center',
    },
    popupSub: {
      ...type.caption,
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
    popupActionBtn: {
      marginTop: 6,
      width: '100%',
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: w.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    popupActionText: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: w.onPrimary,
    },
    pressed: { opacity: 0.78 },
  });
