import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Building2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import {
  DashboardSkeleton,
  EmptyState,
  FilterRentang,
  SectionHeading,
  type RentangDashboard,
} from '@/components/ui';
import {
  hitungRingkasan,
  type StatusKegiatan,
} from '@/components/aslab/dashboard/ringkasan';
import { useAslabStore } from '@/components/aslab/lab/aslabStore';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { Sesi } from '@/data/dummy';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';
import { formatTanggalSingkat, titikJam } from '@/utils/format';
import { getStatusEfektif, sudahLewat, sudahMulai } from '@/utils/statusSesi';

function formatNamaKelasSesi(s: Sesi): string {
  const mk = s.namaPraktikum.trim();
  const kls = (s.kelas ?? '').trim();
  if (!kls) return mk;
  if (mk.toLowerCase().endsWith(kls.toLowerCase())) return mk;
  return `${mk} ${kls}`;
}

function warnaStatus(tc: ThemeColors, s: StatusKegiatan) {
  switch (s) {
    case 'BERLANGSUNG':
      return {
        fg: tc.sesiDibukaFg,
        bg: tc.sesiDibukaBg,
        iconBg: tc.primary,
        iconFg: tc.onPrimary,
      };
    case 'TERJADWAL':
      return {
        fg: tc.pembayaranPendingFg,
        bg: tc.pembayaranPendingBg,
        iconBg: tc.pembayaranPendingBg,
        iconFg: tc.pembayaranPendingFg,
      };
    case 'SELESAI':
      return {
        fg: tc.sesiSelesaiFg,
        bg: tc.sesiSelesaiBg,
        iconBg: tc.surfaceMuted,
        iconFg: tc.textSecondary,
      };
    default:
      return {
        fg: tc.textMuted,
        bg: tc.surfaceMuted,
        iconBg: tc.surfaceMuted,
        iconFg: tc.textMuted,
      };
  }
}

export default function BerandaAslabScreen() {
  const { t } = useTranslation();
  const { themeColors: tc, language } = usePreferences();

  const {
    currentUser,
    labs,
    users,
    tagihan,
    loading,
    error,
    retrySync,
  } = useSession();
  const { ruanganLabs, kelasList, sesiAll, keanggotaanAll } = useAslabStore();

  const [rentang, setRentang] = useState<RentangDashboard>('hari');
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);
  const s = useMemo(() => makeStyles(tc), [tc]);

  // Gabungkan ruangan fisik agar kartu operasional selalu konsisten
  const labsGabungan = useMemo(
    () =>
      ruanganLabs.length > 0
        ? ruanganLabs.map((r) => ({
            id: r.id,
            nama: r.nama,
            alamat: r.alamat,
            lat: r.lat,
            lng: r.lng,
            radius: r.radius,
          }))
        : labs,
    [ruanganLabs, labs],
  );

  const data = useMemo(
    () =>
      hitungRingkasan({
        rentang,
        labs: labsGabungan,
        sesi: sesiAll,
        users,
        keanggotaanLab: keanggotaanAll,
        tagihan,
      }),
    [rentang, labsGabungan, sesiAll, users, keanggotaanAll, tagihan],
  );

  // Evaluasi real-time per ruangan lab tepat pada jam Aslab membuka aplikasi
  const livePerLab = useMemo(() => {
    const now = Date.now();
    return labsGabungan.map((lab) => {
      const kelasDiRuangIds = new Set(
        kelasList
          .filter(
            (k) =>
              k.ruanganLabId === lab.id ||
              k.ruanganLabNama.trim().toLowerCase() ===
                lab.nama.trim().toLowerCase(),
          )
          .map((k) => k.id),
      );

      const sesiSedangBerjalan = sesiAll.filter((ss) => {
        const cocokRuang =
          ss.labId === lab.id ||
          (ss.labId ? kelasDiRuangIds.has(ss.labId) : false) ||
          (ss.kelasId ? kelasDiRuangIds.has(ss.kelasId) : false) ||
          ss.lab.trim().toLowerCase() === lab.nama.trim().toLowerCase();
        if (!cocokRuang) return false;

        const efektif = getStatusEfektif(ss, now);
        if (efektif === 'DIBUKA') return true;
        return (
          ss.status !== 'SELESAI' && sudahMulai(ss, now) && !sudahLewat(ss, now)
        );
      });

      return {
        lab,
        sedangBerjalan: sesiSedangBerjalan,
      };
    });
  }, [labsGabungan, kelasList, sesiAll]);

  const totalSesiBerjalanLive = useMemo(
    () =>
      new Set(livePerLab.flatMap((item) => item.sedangBerjalan.map((x) => x.id)))
        .size,
    [livePerLab],
  );

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <View style={s.tengah}>
        <EmptyState
          judul={t('common.error')}
          pesan={error}
          aksi={{ label: t('common.retry'), onPress: retrySync }}
        />
      </View>
    );
  }

  const namaDepan =
    currentUser?.nama?.trim().split(/\s+/)[0] || t('aslab.fallbackName');
  const namaLab = (id?: string, fallback?: string) =>
    labsGabungan.find((l) => l.id === id)?.nama ?? fallback ?? '-';

  const renderSesi = (x: Sesi, tampilJam = true) => (
    <View key={x.id} style={s.kartu}>
      <Text style={s.kartuJudul}>
        {x.namaPraktikum} {x.kelas ? `· ${x.kelas}` : ''}
      </Text>
      <Text style={s.teks}>
        {namaLab(x.labId, x.lab)} · {formatTanggalSingkat(x.tanggal)}
        {tampilJam ? ` · ${titikJam(x.jamMulai)}–${titikJam(x.jamSelesai)}` : ''}
      </Text>
    </View>
  );

  return (
    <View style={s.layar}>
      <ScrollView
        contentContainerStyle={s.isi}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tc.textPrimary}
            colors={[tc.textPrimary]}
          />
        }
      >
        {/* Sapaan Clean */}
        <View style={s.titleWrap}>
          <Text style={s.sapaanKecil}>{t('aslab.hello')}</Text>
          <Text style={s.judul}>{namaDepan} 👋</Text>
        </View>

        <FilterRentang value={rentang} onChange={setRentang} />

        {/* Hero Operasional Lab */}
        <View style={s.heroCard}>
          <View style={s.heroTopRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.heroKicker}>{t('aslab.opsKicker')}</Text>
              <Text style={s.heroTitle}>
                {totalSesiBerjalanLive > 0
                  ? t('aslab.opsActiveTitle')
                  : t('aslab.opsIdleTitle')}
              </Text>
            </View>
          </View>

          <View style={s.heroDivider} />

          <View style={s.heroStatsRow}>
            <View style={s.heroStatCol}>
              <Text style={s.heroStatNum}>{data.jumlahLab}</Text>
              <Text style={s.heroStatLabel}>{t('aslab.labsCountLabel')}</Text>
            </View>
            <View style={s.heroVertLine} />
            <View style={s.heroStatCol}>
              <Text style={s.heroStatNum}>{data.jumlahPraktikan}</Text>
              <Text style={s.heroStatLabel}>
                {t('aslab.activeStudentsLabel')}
              </Text>
            </View>
            <View style={s.heroVertLine} />
            <View style={s.heroStatCol}>
              <Text style={s.heroStatNum}>{totalSesiBerjalanLive}</Text>
              <Text style={s.heroStatLabel}>
                {t('aslab.runningSessionsLabel')}
              </Text>
            </View>
          </View>
        </View>

        {/* Aktivitas Laboratorium Real-Time */}
        <View style={s.liveHeaderRow}>
          <Text style={s.liveTitle}>{t('aslab.activityTitle')}</Text>
        </View>

        {livePerLab.length === 0 ? (
          <EmptyState
            judul={t('aslab.noLabsTitle')}
            pesan={t('aslab.noLabsBody')}
          />
        ) : (
          <View style={s.groupedLabBox}>
            {livePerLab.map(({ lab, sedangBerjalan }, idx) => {
              const adaBerlangsung = sedangBerjalan.length > 0;
              const statusLive: StatusKegiatan = adaBerlangsung
                ? 'BERLANGSUNG'
                : 'TANPA_KEGIATAN';
              const w = warnaStatus(tc, statusLive);
              const teksKelasBerjalan = adaBerlangsung
                ? sedangBerjalan.map(formatNamaKelasSesi).join(', ')
                : t('aslab.noRunningClass', {
                    defaultValue:
                      language === 'en'
                        ? 'No class currently in progress'
                        : 'Tidak ada kelas yang sedang berlangsung',
                  });

              return (
                <View
                  key={lab.id}
                  style={[
                    s.labRowItem,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: tc.border },
                  ]}
                >
                  <View style={[s.labIconBox, { backgroundColor: w.iconBg }]}>
                    <Building2 size={18} color={w.iconFg} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.kartuJudul} numberOfLines={1}>
                      {lab.nama}
                    </Text>
                    <Text style={s.labSubTeks} numberOfLines={1}>
                      {teksKelasBerjalan}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <SectionHeading title={t('aslab.upcomingHeading')} />
        {data.akanDatang.length === 0 ? (
          <EmptyState
            judul={t('aslab.noUpcomingTitle')}
            pesan={t('aslab.noUpcomingBody')}
          />
        ) : (
          data.akanDatang.slice(0, 5).map((x) => renderSesi(x))
        )}

        <SectionHeading title={t('aslab.historyHeading')} />
        {data.riwayatKegiatan.length === 0 ? (
          <EmptyState
            judul={t('aslab.noHistoryTitle')}
            pesan={t('aslab.noHistoryBody')}
          />
        ) : (
          data.riwayatKegiatan.slice(0, 5).map((x) => renderSesi(x))
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (tc: ThemeColors) =>
  StyleSheet.create({
    layar: { flex: 1, backgroundColor: tc.background },
    isi: {
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s5,
      paddingBottom: layout.tabContentBottomPadding,
      gap: spacing.s4,
    },
    tengah: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.s6,
      backgroundColor: tc.background,
    },
    titleWrap: { gap: 3 },
    sapaanKecil: {
      ...tipe.body,
      color: tc.textSecondary,
    },
    judul: {
      ...tipe.h1,
      fontSize: 30,
      lineHeight: 35,
      color: tc.textPrimary,
    },
    subjudul: {
      ...tipe.caption,
      color: tc.textMuted,
      marginTop: 2,
    },
    heroCard: {
      backgroundColor: tc.graphite,
      borderRadius: radius.cardLg + 2,
      padding: spacing.s5,
      gap: spacing.s4,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.s3,
    },
    heroKicker: {
      ...tipe.micro,
      fontFamily: fontFamily.bold,
      letterSpacing: 1.1,
      color: tc.primary,
    },
    heroTitle: {
      ...tipe.h2,
      color: tc.onGraphite,
    },
    heroPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: tc.graphiteSurface,
      borderWidth: 1,
      borderColor: 'rgba(196, 241, 91, 0.35)',
    },
    heroDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: tc.primary,
    },
    heroPillText: {
      ...tipe.caption,
      fontFamily: fontFamily.bold,
      color: tc.primary,
    },
    heroDivider: {
      height: 1,
      backgroundColor: tc.graphiteSurface,
    },
    heroStatsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    heroStatCol: {
      flex: 1,
      gap: 2,
    },
    heroVertLine: {
      width: 1,
      height: 36,
      backgroundColor: tc.graphiteSurface,
      marginHorizontal: spacing.s3,
    },
    heroStatNum: {
      fontSize: 24,
      fontFamily: fontFamily.extrabold,
      color: tc.onGraphite,
    },
    heroStatLabel: {
      ...tipe.micro,
      color: tc.textOnDarkMuted,
    },
    liveHeaderRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginTop: spacing.s1,
    },
    liveKicker: {
      ...tipe.micro,
      letterSpacing: 1,
      color: tc.textMuted,
    },
    liveTitle: {
      ...tipe.h2,
      color: tc.textPrimary,
      marginTop: 2,
    },
    liveBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: tc.sesiDibukaBg,
    },
    liveBadgeDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: tc.sesiDibukaFg,
    },
    liveBadgeText: {
      ...tipe.caption,
      fontFamily: fontFamily.bold,
      color: tc.sesiDibukaFg,
    },
    groupedLabBox: {
      backgroundColor: tc.surface,
      borderRadius: radius.cardLg,
      borderWidth: 1,
      borderColor: tc.border,
      overflow: 'hidden',
    },
    labRowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s3,
      paddingHorizontal: spacing.s4,
      paddingVertical: spacing.s3 + 2,
    },
    labIconBox: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    labSubTeks: {
      ...tipe.caption,
      color: tc.textMuted,
    },
    kartu: {
      backgroundColor: tc.surface,
      borderRadius: radius.card,
      padding: spacing.s4,
      borderWidth: 1,
      borderColor: tc.border,
      gap: spacing.s1,
    },
    kartuJudul: { ...tipe.cardTitle, color: tc.textPrimary },
    teks: { ...tipe.body, color: tc.textSecondary },
    badge: {
      paddingVertical: 5,
      paddingHorizontal: 11,
      borderRadius: radius.pill,
    },
    teksBadge: {
      ...tipe.micro,
      fontFamily: fontFamily.bold,
    },
  });
