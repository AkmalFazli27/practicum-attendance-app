import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, DoorOpen, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import {
  EmptyState,
  MetricCard,
  SectionHeading,
  SessionCard,
  Tombol,
} from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { colors, fontFamily, layout, radius, spacing, type } from '@/theme/tokens';
import { formatHariTanggalSingkat, titikJam } from '@/utils/format';
import { totalPesertaSesi } from './ringkasanPresensi';
import { SinkronGuard } from './SyncState';
import {
  urutkanSesiAsisten,
  useSesiAsprak,
} from './useSesiAsprak';
import { useStatusSesi } from './useStatusSesi';

export function BerandaAsisten() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    currentUser,
    users,
    keanggotaanLab,
    getKehadiranSesi,
    getIzinSesi,
    retrySync,
  } = useSession();
  const { sesiSaya } = useSesiAsprak();
  const { themeColors } = usePreferences();
  const { statusEfektif } = useStatusSesi();
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);

  if (!currentUser) return null;

  const sesiAktif = sesiSaya.find((s) => statusEfektif(s) === 'DIBUKA');
  // Urutkan ulang tiap render agar sesi yang baru berakhir turun ke bawah.
  const sesiUrut = [...sesiSaya].sort(urutkanSesiAsisten);
  // Bila tidak ada yang sedang dibuka, sorot sesi terjadwal terdekat.
  const sesiBerikut = sesiUrut.find((s) => statusEfektif(s) === 'TERJADWAL');
  const sesiSorot = sesiAktif ?? sesiBerikut;
  const jumlahAktif = sesiSaya.filter((s) => statusEfektif(s) === 'DIBUKA').length;
  const totalHadir = sesiSaya.reduce(
    (sum, item) => sum + getKehadiranSesi(item.id).length,
    0,
  );

  const bukaDetail = (id: string) =>
    router.push({ pathname: '/(asisten)/sesi/[id]', params: { id } } as any);

  const hadirSesiSorot = sesiSorot ? getKehadiranSesi(sesiSorot.id).length : 0;
  const kapasitasSorot = sesiSorot
    ? totalPesertaSesi(sesiSorot, users, keanggotaanLab)
    : 0;
  const persenSorot =
    kapasitasSorot > 0
      ? Math.min(
          100,
          Math.max(
            Math.round((hadirSesiSorot / kapasitasSorot) * 100),
            hadirSesiSorot > 0 ? 12 : 0,
          ),
        )
      : 0;

  return (
    <View style={[styles.root, { backgroundColor: themeColors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={themeColors.textPrimary}
            colors={[themeColors.textPrimary]}
          />
        }
      >
        {/* 1. Sapaan */}
        <View style={styles.welcome}>
          <Text
            style={[styles.welcomeKicker, { color: themeColors.textSecondary }]}
          >
            {t('asprak.panelKicker')}
          </Text>
          <Text
            style={[styles.welcomeTitle, { color: themeColors.textPrimary }]}
          >
            {currentUser.nama.split(' ')[0]}!
          </Text>
          <Text
            style={[styles.welcomeSub, { color: themeColors.textSecondary }]}
          >
            {t('asprak.panelSub')}
          </Text>
        </View>

        <SinkronGuard adaData={sesiSaya.length > 0}>
          {/* 2. Metric Grid 2 Kolom */}
          <View style={styles.metricGrid}>
            <MetricCard
              icon={<DoorOpen size={20} color={themeColors.textPrimary} />}
              value={jumlahAktif}
              label={t('asprak.statActiveSessions')}
            />
            <MetricCard
              icon={<Users size={20} color={themeColors.textPrimary} />}
              value={totalHadir}
              label={t('asprak.statTotalPresent')}
            />
          </View>

          {/* 3. Kartu sesi berjalan / sesi terjadwal terdekat */}
          {sesiSorot ? (
            <View
              style={[
                styles.activeSessionCard,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
                {sesiAktif
                  ? t('asprak.ongoingKicker')
                  : t('asprak.nextSessionKicker')}
              </Text>
              <View style={styles.activeMainRow}>
                <View style={styles.activeInfoLeft}>
                  <Text
                    style={[
                      styles.activeTitle,
                      { color: themeColors.textPrimary },
                    ]}
                    numberOfLines={1}
                  >
                    {sesiSorot.namaPraktikum}
                  </Text>
                  <Text
                    style={[
                      styles.activeSub,
                      { color: themeColors.textSecondary },
                    ]}
                  >
                    {!sesiAktif
                      ? `${formatHariTanggalSingkat(sesiSorot.tanggal)} · `
                      : ''}
                    {titikJam(sesiSorot.jamMulai)}–{titikJam(sesiSorot.jamSelesai)} ·{' '}
                    {sesiSorot.lab}
                  </Text>
                </View>
                <Text
                  style={[styles.bigCount, { color: themeColors.textPrimary }]}
                >
                  {hadirSesiSorot}
                  <Text
                    style={[
                      styles.bigCountSub,
                      { color: themeColors.textMuted },
                    ]}
                  >
                    /{kapasitasSorot}
                  </Text>
                </Text>
              </View>

              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: themeColors.surfaceMuted },
                ]}
              >
                <View
                  style={[styles.progressFill, { width: `${persenSorot}%` }]}
                />
              </View>

              <Tombol
                variant="primer"
                onPress={() => bukaDetail(sesiSorot.id)}
                rightIcon={<ArrowRight size={18} color={themeColors.onPrimary} />}
              >
                {t('asprak.manageSessionBtn')}
              </Tombol>
            </View>
          ) : (
            <View style={styles.noActiveWrapper}>
              <EmptyState
                judul={t('beranda.noActiveSession')}
                pesan={t('asprak.noActiveSessionBody')}
              />
            </View>
          )}

          {/* 4. Daftar Sesi Kamu */}
          <SectionHeading
            kicker={t('asprak.todayUpcomingKicker')}
            title={t('asprak.yourSessions')}
            style={styles.sectionHeading}
          />

          {sesiSaya.length === 0 ? (
            <EmptyState
              judul={t('asprak.emptySessionsTitle')}
              pesan={t('asprak.emptySessionsBodyAslab')}
            />
          ) : (
            <View style={styles.sessionList}>
              {sesiUrut.slice(0, 3).map((item) => {
                const hadirCount = getKehadiranSesi(item.id).length;
                const pendingIzin = getIzinSesi(item.id).filter(
                  (iz) => iz.status === 'MENUNGGU',
                ).length;
                return (
                  <SessionCard
                    key={item.id}
                    session={{ ...item, status: statusEfektif(item) }}
                    assistant
                    attendance={hadirCount}
                    attendanceTotal={totalPesertaSesi(item, users, keanggotaanLab)}
                    pendingIzinCount={pendingIzin}
                    onPress={() => bukaDetail(item.id)}
                  />
                );
              })}
            </View>
          )}
        </SinkronGuard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s5,
    paddingBottom: layout.tabContentBottomPadding,
  },
  welcome: {
    gap: 2,
  },
  welcomeKicker: {
    ...type.caption,
    color: colors.textSecondary,
  },
  welcomeTitle: {
    ...type.h1,
    color: colors.textPrimary,
    marginTop: 2,
  },
  welcomeSub: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 5,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: spacing.s3,
    marginTop: spacing.s5,
  },
  activeSessionCard: {
    marginTop: spacing.s4,
    padding: spacing.s4 + 2,
    borderRadius: radius.cardLg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  kicker: {
    ...type.micro,
    color: colors.textMuted,
    letterSpacing: 1.1,
  },
  activeMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s3,
    marginTop: spacing.s3,
  },
  activeInfoLeft: {
    flex: 1,
    gap: 4,
  },
  activeTitle: {
    ...type.h3,
    color: colors.textPrimary,
  },
  activeSub: {
    ...type.caption,
    color: colors.textSecondary,
  },
  bigCount: {
    fontSize: 26,
    lineHeight: 30,
    fontFamily: fontFamily.extrabold,
    color: colors.textPrimary,
  },
  bigCountSub: {
    fontSize: 13,
    fontFamily: fontFamily.semibold,
    color: colors.textMuted,
  },
  progressTrack: {
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
    marginVertical: spacing.s4,
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  noActiveWrapper: {
    marginTop: spacing.s4,
  },
  sectionHeading: {
    marginTop: spacing.s6 + 4,
    marginBottom: spacing.s3 + 2,
  },
  sessionList: {
    gap: spacing.s3,
  },
});
