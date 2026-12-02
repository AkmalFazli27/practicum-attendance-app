import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react-native';

import {
  EmptyState,
  Tombol,
  useToast,
} from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { HasilBulk, Keanggotaan, Lab } from '@/data/dummy';
import { DropdownSelect, type DropdownOption } from './AslabUi';
import { useAslabStore } from './aslabStore';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type,
  type ThemeColors,
} from '@/theme/tokens';
import {
  ImportReviewList,
  type FieldDefinisiReview,
  type ItemReviewTampil,
} from './ImportReviewList';
import {
  SimpanKelasModal,
  type FaseSimpanKelas,
} from './SimpanKelasModal';
import { HEADER_CSV, pilihDanBacaCsv, unduhTemplateCsv } from './csvLab';
import { useLabI18n } from './i18nLab';
import {
  evaluasiBarisAnggota,
  type BarisReviewAnggota,
} from './validasiManajemenLab';

type KeyFieldAnggota = 'nim' | 'email' | 'nama';

export interface BulkAnggotaViewProps {
  peranTarget: Keanggotaan['peran'];
}

/**
 * Tampilan untuk layar Bulk Insert Praktikan atau Bulk Insert Asprak.
 * Dipakai oleh dua route dan template terpisah (`bulk-praktikan` dan `bulk-asprak`).
 */
export function BulkAnggotaView({ peranTarget }: BulkAnggotaViewProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kelasId: kelasIdParam, mk: mkParam } = useLocalSearchParams<{
    kelasId?: string;
    mk?: string;
  }>();
  const { showToast } = useToast();
  const { themeColors, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);
  const { t } = useLabI18n();
  const styles = useMemo(() => buatGaya(themeColors), [themeColors]);

  const {
    currentUser,
    labs: sessionLabs,
    users,
  } = useSession();
  const { kelasList, keanggotaanAll: keanggotaanLab, tambahAnggotaKelas } =
    useAslabStore();

  const labs = useMemo<Lab[]>(() => {
    if (kelasList.length > 0) {
      return kelasList.map((k) => ({
        id: k.id,
        nama: k.namaKelas,
        mataKuliah: k.mataKuliah,
        kodeKelas: k.kodeKelas,
        ruanganLab: k.ruanganLabNama,
        jumlahPertemuan: k.jumlahPertemuan,
        alamat: k.alamat,
        lat: k.lat,
        lng: k.lng,
        radius: k.radius,
        graceMenit: k.graceMenit,
        dendaNominal: k.dendaNominal,
      }));
    }
    return sessionLabs;
  }, [kelasList, sessionLabs]);

  const isPraktikan = peranTarget === 'praktikan';
  const jenisCsv = isPraktikan ? 'praktikan' : 'asprak';

  const daftarMk = useMemo(() => {
    const set = new Set<string>();
    for (const l of labs) {
      const mk = (l.mataKuliah ?? '').trim();
      if (mk) set.add(mk);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [labs]);

  const [filterMk, setFilterMk] = useState<string>('');
  const [labId, setLabId] = useState<string | null>(null);
  const [namaFile, setNamaFile] = useState<string | null>(null);
  const [barisCsv, setBarisCsv] = useState<BarisReviewAnggota[]>([]);
  const [errorCsv, setErrorCsv] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [hasilSimpan, setHasilSimpan] = useState<HasilBulk | null>(null);
  const [modalFase, setModalFase] = useState<FaseSimpanKelas>('idle');
  const [jumlahTersimpan, setJumlahTersimpan] = useState(0);
  const [targetDiproses, setTargetDiproses] = useState(0);
  const appliedParamKeyRef = useRef<string | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const arahkanKeLihatAnggota = useCallback(
    (kelasIdTujuan: string, mkTujuan: string) => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      setModalFase('idle');
      router.replace({
        pathname: '/(aslab)/lab/kelola-kelas' as any,
        params: {
          ...(mkTujuan ? { mk: mkTujuan } : {}),
          rosterId: kelasIdTujuan,
          tab: peranTarget,
        },
      });
    },
    [router, peranTarget],
  );

  // Sinkronkan filter MK & kelas tujuan dari parameter asal (mis. klik Impor CSV dari PPK A1)
  useEffect(() => {
    if (labs.length === 0) return;
    const paramKey = `${kelasIdParam ?? ''}|${mkParam ?? ''}`;
    if (appliedParamKeyRef.current !== paramKey) {
      const cocokKelas = kelasIdParam
        ? labs.find((l) => l.id === kelasIdParam)
        : undefined;
      if (cocokKelas) {
        appliedParamKeyRef.current = paramKey;
        setFilterMk((cocokKelas.mataKuliah ?? '').trim());
        setLabId(cocokKelas.id);
        return;
      }
      if (mkParam?.trim()) {
        const mkNorm = mkParam.trim().toLowerCase();
        const cocokMk = labs.find(
          (l) => (l.mataKuliah ?? '').trim().toLowerCase() === mkNorm,
        );
        if (cocokMk) {
          appliedParamKeyRef.current = paramKey;
          setFilterMk((cocokMk.mataKuliah ?? '').trim());
          setLabId(cocokMk.id);
          return;
        }
      }
      if (!kelasIdParam && !mkParam) {
        appliedParamKeyRef.current = paramKey;
      }
    }
    if (!filterMk && daftarMk.length > 0) {
      setFilterMk(daftarMk[0]);
    }
    if (!labId) {
      const mkAktif = filterMk || daftarMk[0] || '';
      const kelasDiMk = mkAktif
        ? labs.find(
            (l) =>
              (l.mataKuliah ?? '').trim().toLowerCase() ===
              mkAktif.trim().toLowerCase(),
          )
        : labs[0];
      if (kelasDiMk) {
        setLabId(kelasDiMk.id);
      }
    }
  }, [labs, daftarMk, kelasIdParam, mkParam, filterMk, labId]);

  const labsDiMk = useMemo(() => {
    if (!filterMk.trim()) return labs;
    const mkNorm = filterMk.trim().toLowerCase();
    return labs.filter(
      (l) => (l.mataKuliah ?? '').trim().toLowerCase() === mkNorm,
    );
  }, [labs, filterMk]);

  const mkOptions = useMemo<DropdownOption[]>(
    () =>
      daftarMk.map((mk) => {
        const jml = labs.filter(
          (l) => (l.mataKuliah ?? '').trim().toLowerCase() === mk.toLowerCase(),
        ).length;
        return {
          label: mk,
          value: mk,
          subtitle: `${jml} ${tx('kelas', 'classes')}`,
        };
      }),
    [daftarMk, labs, isEn],
  );

  const kelasOptions = useMemo<DropdownOption[]>(
    () =>
      labsDiMk.map((l) => ({
        label: l.kodeKelas ? `${l.kodeKelas} — ${l.nama}` : l.nama,
        value: l.id,
        subtitle: l.ruanganLab || l.alamat || '',
      })),
    [labsDiMk],
  );

  const labTerpilih = useMemo(
    () => labs.find((l) => l.id === labId) ?? labsDiMk[0] ?? null,
    [labs, labsDiMk, labId],
  );

  const fields = useMemo<FieldDefinisiReview<KeyFieldAnggota>[]>(
    () => [
      {
        key: 'nim',
        label: 'NIM / ID',
        placeholder: t('placeholderNim'),
        keyboardType: 'numeric',
      },
      {
        key: 'email',
        label: 'Email',
        placeholder: t('placeholderEmail'),
        keyboardType: 'email-address',
      },
      {
        key: 'nama',
        label: isPraktikan ? t('rolePraktikan') : t('roleAsprak'),
        placeholder: 'Opsional (nama)',
      },
    ],
    [t, isPraktikan],
  );

  const itemsReview = useMemo<ItemReviewTampil<KeyFieldAnggota>[]>(() => {
    return barisCsv.map((b) => {
      const ev = evaluasiBarisAnggota(
        b,
        barisCsv,
        labTerpilih,
        peranTarget,
        users,
        keanggotaanLab,
      );
      let pesanMasalah: string | undefined;
      if (ev.status === 'invalid' && ev.alasanKode) {
        pesanMasalah = t(ev.alasanKode);
      } else if (ev.status === 'belum-terdaftar') {
        pesanMasalah = t('memberNotRegistered');
      } else if (ev.status === 'duplikat') {
        pesanMasalah = t('memberAlreadyInLab');
      }

      const judulUtama =
        ev.matchedUser?.nama || b.nama || b.email || b.nim || `Baris #${b.nomorBaris}`;
      const subParts = [
        b.nim ? `NIM: ${b.nim}` : null,
        b.email || null,
      ].filter(Boolean);

      return {
        id: b.id,
        nomorBaris: b.nomorBaris,
        diterima: b.diterima,
        status: ev.status,
        judulUtama,
        subjudul: subParts.join(' · '),
        pesanMasalah,
        nilaiField: {
          nim: b.nim,
          email: b.email,
          nama: b.nama,
        } as Record<KeyFieldAnggota, string>,
      };
    });
  }, [barisCsv, labTerpilih, peranTarget, users, keanggotaanLab, t]);

  const handleUnduhTemplate = async () => {
    const peranAkun = isPraktikan ? 'praktikan' : 'asisten';
    const mkTarget = (labTerpilih?.mataKuliah ?? '').trim().toLowerCase();
    const kandidat = users
      .filter((u) => u.peran === peranAkun)
      .filter((u) => {
        if (!labTerpilih) return true;
        const sudahDiLab = keanggotaanLab.some(
          (k) => k.labId === labTerpilih.id && k.uid === u.id,
        );
        if (sudahDiLab) return false;
        if (isPraktikan && mkTarget) {
          const sudahDiMk = keanggotaanLab.some(
            (k) =>
              k.uid === u.id &&
              k.peran === 'praktikan' &&
              k.mataKuliah.trim().toLowerCase() === mkTarget,
          );
          if (sudahDiMk) return false;
        }
        return true;
      });
    const res = await unduhTemplateCsv(
      jenisCsv,
      kandidat.length > 0
        ? kandidat
        : users.filter((u) => u.peran === peranAkun),
    );
    showToast(res.ok ? t('templateReadyToast') : t('templateErrorToast'));
  };

  const handlePilihCsv = async () => {
    setErrorCsv(null);
    setHasilSimpan(null);
    const res = await pilihDanBacaCsv(jenisCsv);
    if (!res.ok) {
      if (res.canceled) return;
      if (res.errorKind === 'header') {
        setErrorCsv(
          t('csvHeaderError', { cols: HEADER_CSV[jenisCsv].join(', ') }),
        );
      } else if (res.errorKind === 'empty') {
        setErrorCsv(t('csvEmptyError'));
      } else {
        setErrorCsv(t('csvCorruptError'));
      }
      return;
    }

    setNamaFile(res.fileName);
    const mapped: BarisReviewAnggota[] = res.rows.map((r, idx) => ({
      id: `row-${Date.now()}-${idx}`,
      nomorBaris: idx + 1,
      diterima: true,
      nim: r.nim ?? '',
      email: r.email ?? '',
      nama: r.nama ?? '',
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
        const ev = evaluasiBarisAnggota(
          b,
          prev,
          labTerpilih,
          peranTarget,
          users,
          keanggotaanLab,
        );
        return ev.status === 'valid' ? { ...b, diterima: true } : b;
      }),
    );
  }, [labTerpilih, peranTarget, users, keanggotaanLab]);

  const handleTolakSemua = useCallback(() => {
    setBarisCsv((prev) => prev.map((b) => ({ ...b, diterima: false })));
  }, []);

  const handleUbahField = useCallback(
    (id: string, key: KeyFieldAnggota, nilai: string) => {
      setHasilSimpan(null);
      setBarisCsv((prev) =>
        prev.map((b) => (b.id === id ? { ...b, [key]: nilai } : b)),
      );
    },
    [],
  );

  const handleSimpan = async () => {
    if (menyimpan) return;
    if (!labTerpilih) {
      setErrorCsv(t('valPilihLab'));
      return;
    }

    const siapSimpan = barisCsv.filter((b) => {
      if (!b.diterima) return false;
      const ev = evaluasiBarisAnggota(
        b,
        barisCsv,
        labTerpilih,
        peranTarget,
        users,
        keanggotaanLab,
      );
      return ev.status === 'valid';
    });

    if (siapSimpan.length === 0) return;

    const matchedUids: string[] = [];
    for (const b of siapSimpan) {
      const ev = evaluasiBarisAnggota(
        b,
        barisCsv,
        labTerpilih,
        peranTarget,
        users,
        keanggotaanLab,
      );
      if (ev.matchedUser) matchedUids.push(ev.matchedUser.id);
    }
    if (matchedUids.length === 0) return;

    const kelasIdTujuan = labTerpilih.id;
    const mkTujuan = (labTerpilih.mataKuliah ?? filterMk).trim();
    setMenyimpan(true);
    setTargetDiproses(matchedUids.length);
    setJumlahTersimpan(0);
    setModalFase('saving');
    await new Promise((resolve) => setTimeout(resolve, 40));
    try {
      const berhasil = await tambahAnggotaKelas(
        kelasIdTujuan,
        peranTarget,
        matchedUids,
      );
      const res: HasilBulk = {
        berhasil,
        gagal:
          berhasil < matchedUids.length
            ? [
                {
                  baris: 1,
                  alasan: `${matchedUids.length - berhasil} akun gagal disimpan (periksa duplikat atau konflik peran).`,
                },
              ]
            : [],
      };
      setHasilSimpan(res);
      if (res.berhasil > 0) {
        setJumlahTersimpan(res.berhasil);
        setModalFase('success');
        showToast(t('resultSuccessCount', { count: res.berhasil }));
        redirectTimerRef.current = setTimeout(() => {
          arahkanKeLihatAnggota(kelasIdTujuan, mkTujuan);
        }, 1400);
      } else {
        setModalFase('idle');
        showToast(
          res.gagal[0]?.alasan ?? 'Gagal menyimpan anggota dari CSV.',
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
          {isPraktikan ? t('bulkPraktikanTitle') : t('bulkAsprakTitle')}
        </Text>
        <View style={styles.topBarSide} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.s6) + spacing.s6 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {labs.length === 0 ? (
          <EmptyState
            judul={t('emptyLabsTitle')}
            pesan={t('emptyLabsDesc')}
          />
        ) : (
          <>
            {/* Kartu Gabungan Ringkas: Target Kelas + Tombol Template & Pilih CSV */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t('step1Config')}</Text>

              {mkOptions.length > 0 ? (
                <DropdownSelect
                  label={tx('Mata Kuliah', 'Course')}
                  value={filterMk}
                  placeholder={tx('Pilih mata kuliah…', 'Select course…')}
                  options={mkOptions}
                  disabled={menyimpan}
                  onSelect={(val) => {
                    setFilterMk(val);
                    setHasilSimpan(null);
                    const kelasPertama = labs.find(
                      (l) =>
                        (l.mataKuliah ?? '').trim().toLowerCase() ===
                        val.trim().toLowerCase(),
                    );
                    setLabId(kelasPertama?.id ?? null);
                  }}
                />
              ) : null}

              <DropdownSelect
                label={tx('Kelas', 'Class')}
                value={labTerpilih?.id ?? ''}
                placeholder={tx('Pilih kelas…', 'Select class…')}
                options={kelasOptions}
                disabled={menyimpan || kelasOptions.length === 0}
                onSelect={(val) => {
                  setLabId(val);
                  setHasilSimpan(null);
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
                  <FileSpreadsheet
                    size={15}
                    color={themeColors.sesiDibukaFg}
                  />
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

            {/* Tinjau Data */}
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
          </>
        )}
      </ScrollView>

      <SimpanKelasModal
        fase={modalFase}
        judulLoading={
          isPraktikan
            ? tx('Menyimpan Praktikan…', 'Saving Students…')
            : tx('Menyimpan Asprak…', 'Saving Asprak…')
        }
        subLoading={tx(
          `Memasukkan ${targetDiproses} ${isPraktikan ? 'praktikan' : 'asprak'} ke ${labTerpilih?.nama ?? 'kelas'}…`,
          `Adding ${targetDiproses} ${isPraktikan ? 'students' : 'asprak'} to ${labTerpilih?.nama ?? 'class'}…`,
        )}
        judulSukses={
          isPraktikan
            ? tx(
                `${jumlahTersimpan} Praktikan Tersimpan`,
                `${jumlahTersimpan} Students Saved`,
              )
            : tx(
                `${jumlahTersimpan} Asprak Tersimpan`,
                `${jumlahTersimpan} Asprak Saved`,
              )
        }
        subSukses={tx(
          `${labTerpilih?.nama ?? ''} · Membuka daftar ${isPraktikan ? 'praktikan' : 'asprak'}…`,
          `${labTerpilih?.nama ?? ''} · Opening ${isPraktikan ? 'student' : 'asprak'} roster…`,
        )}
        labelTombolSukses={
          isPraktikan
            ? tx('Lihat Praktikan', 'View Students')
            : tx('Lihat Asprak', 'View Asprak')
        }
        onLanjutSukses={() => {
          if (labTerpilih) {
            arahkanKeLihatAnggota(
              labTerpilih.id,
              (labTerpilih.mataKuliah ?? filterMk).trim(),
            );
          }
        }}
      />
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: w.background,
    },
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
    topBarSide: { width: 44, height: 44 },
    topBarTitle: {
      ...type.h2,
      fontSize: 18,
      color: w.textPrimary,
      flex: 1,
      textAlign: 'center',
    },
    pressed: { opacity: 0.78 },
    content: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: 540,
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s2,
      gap: spacing.s4,
    },
    card: {
      padding: spacing.s4,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      gap: spacing.s3,
    },
    csvActionRow: {
      flexDirection: 'row',
      gap: spacing.s2,
    },
    sectionWrap: {
      gap: spacing.s2,
    },
    sectionTitle: {
      ...type.bodyStrong,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    fieldLabel: {
      ...type.caption,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    chipRow: {
      gap: spacing.s2,
    },
    fileInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s2,
      padding: spacing.s2 + 2,
      borderRadius: radius.button,
      backgroundColor: w.sesiDibukaBg,
    },
    fileInfoText: {
      ...type.caption,
      fontFamily: fontFamily.semibold,
      color: w.sesiDibukaFg,
      flex: 1,
    },
    errorBox: {
      padding: spacing.s3,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: w.dangerBorder,
      backgroundColor: w.errorBg,
    },
    errorText: {
      ...type.caption,
      color: w.errorFg,
    },
  });
