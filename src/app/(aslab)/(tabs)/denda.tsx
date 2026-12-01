import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  History,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import {
  DendaSkeleton,
  EmptyState,
  FilterRentang,
  StatusPembayaranBadge,
  type RentangDashboard,
} from '@/components/ui';
import { hitungRingkasan } from '@/components/aslab/dashboard/ringkasan';
import { useAslabStore } from '@/components/aslab/lab/aslabStore';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { Tagihan } from '@/data/dummy';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import {
  fontFamily,
  layout,
  radius,
  spacing,
  type as tipe,
  type ThemeColors,
} from '@/theme/tokens';
import { formatTanggalSingkat } from '@/utils/format';

const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

type FilterStatusTagihan = 'ALL' | Tagihan['status'];

/**
 * Tab Denda & Keuangan Aslab.
 * Dirombak bergaya fintech modern: hero saldo denda + tombol akses cepat
 * Log Transaksi (halaman tersendiri), filter pill lime, pencarian cepat,
 * dan daftar tagihan ringkas dalam satu container bersih.
 */
export default function DendaAslabScreen() {
  const { t } = useTranslation();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const {
    currentUser,
    labs,
    users,
    tagihan,
    pembayaran,
    loading,
    error,
    retrySync,
  } = useSession();
  const { sesiAll, keanggotaanAll } = useAslabStore();

  const [rentang, setRentang] = useState<RentangDashboard>('bulan');
  const [filterStatus, setFilterStatus] = useState<FilterStatusTagihan>('ALL');
  const [query, setQuery] = useState('');
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);
  const s = useMemo(() => makeStyles(tc), [tc]);

  const data = useMemo(
    () =>
      hitungRingkasan({
        rentang,
        labs,
        sesi: sesiAll,
        users,
        keanggotaanLab: keanggotaanAll,
        tagihan,
      }),
    [rentang, labs, sesiAll, users, keanggotaanAll, tagihan],
  );

  const barisTerfilter = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.keuangan.baris.filter((b) => {
      if (filterStatus !== 'ALL' && b.tagihan.status !== filterStatus) {
        return false;
      }
      if (!q) return true;
      return (
        b.namaPraktikan.toLowerCase().includes(q) ||
        b.namaSesi.toLowerCase().includes(q)
      );
    });
  }, [data.keuangan.baris, filterStatus, query]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  if (loading) {
    return <DendaSkeleton />;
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

  const opsiFilter: { key: FilterStatusTagihan; label: string }[] = [
    { key: 'ALL', label: t('aslab.filterAll') },
    { key: 'UNPAID', label: t('aslab.filterUnpaid') },
    { key: 'PENDING', label: t('aslab.filterPending') },
    { key: 'PAID', label: t('aslab.filterPaid') },
    { key: 'DIBEBASKAN', label: t('aslab.filterWaived') },
  ];

  const renderStatusIcon = (status: Tagihan['status']) => {
    if (status === 'PAID') {
      return (
        <View
          style={[s.rowIconWrap, { backgroundColor: tc.pembayaranSuccessBg }]}
        >
          <CheckCircle2 size={18} color={tc.pembayaranSuccessFg} />
        </View>
      );
    }
    if (status === 'PENDING') {
      return (
        <View
          style={[s.rowIconWrap, { backgroundColor: tc.pembayaranPendingBg }]}
        >
          <Clock size={18} color={tc.pembayaranPendingFg} />
        </View>
      );
    }
    if (status === 'DIBEBASKAN') {
      return (
        <View
          style={[
            s.rowIconWrap,
            { backgroundColor: tc.pembayaranDibebaskanBg },
          ]}
        >
          <ShieldCheck size={18} color={tc.pembayaranDibebaskanFg} />
        </View>
      );
    }
    return (
      <View style={[s.rowIconWrap, { backgroundColor: tc.pembayaranFailedBg }]}>
        <AlertCircle size={18} color={tc.pembayaranFailedFg} />
      </View>
    );
  };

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
        <View style={s.headerBlock}>
          <Text style={s.judul}>{t('aslab.finesTitle')}</Text>
          <FilterRentang value={rentang} onChange={setRentang} />
        </View>

        {/* Hero Keuangan + Akses Cepat Log Transaksi */}
        <View style={s.heroCard}>
          <View style={s.heroTop}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.heroKicker}>
                {tx('DENDA TERKUMPUL', 'COLLECTED FINES')}
              </Text>
              <Text style={s.heroAmount}>
                {rupiah(data.keuangan.totalTerbayar)}
              </Text>
            </View>
          </View>

          <View style={s.heroDivider} />

          <View style={s.heroStatsRow}>
            <View style={s.heroStatItem}>
              <Text style={s.heroStatLabel}>
                {t('aslab.outstandingMetric')}
              </Text>
              <Text style={s.heroStatValue}>
                {rupiah(data.keuangan.totalTertunggak)}
              </Text>
            </View>
            <View style={s.heroStatSep} />
            <View style={s.heroStatItem}>
              <Text style={s.heroStatLabel}>
                {tx('Total Tagihan', 'Total Invoices')}
              </Text>
              <Text style={s.heroStatValue}>
                {data.keuangan.baris.length} {tx('tagihan', 'items')}
              </Text>
            </View>
          </View>

          {/* Tombol Log Transaksi — pindah dari list panjang di bawah menjadi fitur klik */}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/log-transaksi' as any)}
            style={({ pressed }) => [s.logActionBtn, pressed && s.pressed]}
          >
            <View style={s.logActionIcon}>
              <History size={18} color={tc.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.logActionTitle}>
                {tx('Log Transaksi Pembayaran', 'Payment Transaction Log')}
              </Text>
              <Text style={s.logActionSub}>
                {pembayaran.length > 0
                  ? tx(
                      `${pembayaran.length} transaksi tercatat · Ketuk untuk lihat detail`,
                      `${pembayaran.length} transactions recorded · Tap to view`,
                    )
                  : tx(
                      'Belum ada transaksi · Ketuk untuk membuka riwayat',
                      'No transactions yet · Tap to open history',
                    )}
              </Text>
            </View>
            <ChevronRight size={18} color={tc.textOnDarkMuted} />
          </Pressable>
        </View>

        {/* Filter Status Tagihan (Pill Lime Aktif) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.filterScroll}
          contentContainerStyle={s.filterRow}
        >
          {opsiFilter.map((f) => {
            const aktif = filterStatus === f.key;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="button"
                onPress={() => setFilterStatus(f.key)}
                style={({ pressed }) => [
                  s.filterPill,
                  aktif && s.filterPillActive,
                  pressed && s.pressed,
                ]}
              >
                <Text style={[s.filterText, aktif && s.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Container Daftar Tagihan Denda */}
        <View style={s.sheetCard}>
          <View style={s.sheetHeaderRow}>
            <Text style={s.sheetTitle}>{t('aslab.invoicesHeading')}</Text>
            <View style={s.countBadge}>
              <Text style={s.countBadgeText}>{barisTerfilter.length}</Text>
            </View>
          </View>

          {/* Search Bar Cepat */}
          <View style={s.searchBox}>
            <Search size={16} color={tc.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tx(
                'Cari nama praktikan atau mata kuliah...',
                'Search student or course...',
              )}
              placeholderTextColor={tc.textMuted}
              style={s.searchInput}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setQuery('')}
                hitSlop={8}
              >
                <X size={15} color={tc.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {barisTerfilter.length === 0 ? (
            <View style={s.emptyWrap}>
              <EmptyState
                judul={t('aslab.noFinesTitle')}
                pesan={t('aslab.noFinesBody')}
              />
            </View>
          ) : (
            <View style={s.listWrap}>
              {barisTerfilter.map(
                ({ tagihan: tg, namaPraktikan, namaSesi }, idx) => {
                  const isPaid = tg.status === 'PAID';
                  return (
                    <View
                      key={tg.id}
                      style={[s.invoiceRow, idx > 0 && s.invoiceRowDivider]}
                    >
                      {renderStatusIcon(tg.status)}

                      <View style={s.invoiceCenter}>
                        <Text style={s.invoiceName} numberOfLines={1}>
                          {namaPraktikan}
                        </Text>
                        <Text style={s.invoiceCourse} numberOfLines={1}>
                          {namaSesi} ·{' '}
                          {t('aslab.lateMinutesLine', {
                            menit: tg.menitTerlambat,
                          })}
                        </Text>
                        <Text style={s.invoiceDate}>
                          {formatTanggalSingkat(tg.dibuatPada.slice(0, 10))}
                        </Text>
                      </View>

                      <View style={s.invoiceRight}>
                        <Text
                          style={[
                            s.invoiceAmount,
                            isPaid && { color: tc.pembayaranSuccessFg },
                          ]}
                        >
                          {isPaid ? '+' : ''}
                          {rupiah(tg.nominal)}
                        </Text>
                        <StatusPembayaranBadge status={tg.status} />
                      </View>
                    </View>
                  );
                },
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (tc: ThemeColors) =>
  StyleSheet.create({
    layar: { flex: 1, backgroundColor: tc.background },
    isi: {
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s4,
      paddingBottom: layout.tabContentBottomPadding,
      gap: spacing.s4,
    },
    tengah: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.s6,
      backgroundColor: tc.background,
    },
    headerBlock: {
      gap: spacing.s3,
    },
    judul: {
      ...tipe.h1,
      color: tc.textPrimary,
    },
    heroCard: {
      backgroundColor: tc.graphite,
      borderRadius: 24,
      padding: spacing.s5,
      gap: spacing.s4,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    heroKicker: {
      ...tipe.micro,
      fontFamily: fontFamily.bold,
      letterSpacing: 1.1,
      color: tc.primary,
    },
    heroAmount: {
      fontSize: 32,
      lineHeight: 38,
      fontFamily: fontFamily.extrabold,
      color: tc.onGraphite,
      letterSpacing: -0.6,
    },
    heroDivider: {
      height: 1,
      backgroundColor: tc.graphiteSurface,
    },
    heroStatsRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    heroStatItem: {
      flex: 1,
      gap: 3,
    },
    heroStatSep: {
      width: 1,
      height: 28,
      backgroundColor: tc.graphiteSurface,
      marginHorizontal: spacing.s3,
    },
    heroStatLabel: {
      ...tipe.micro,
      color: tc.textOnDarkMuted,
    },
    heroStatValue: {
      fontSize: 15,
      fontFamily: fontFamily.bold,
      color: tc.onGraphite,
    },
    logActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s3,
      backgroundColor: tc.graphiteSurface,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    logActionIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: tc.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    logActionTitle: {
      fontSize: 13.5,
      fontFamily: fontFamily.bold,
      color: tc.onGraphite,
    },
    logActionSub: {
      fontSize: 11.5,
      fontFamily: fontFamily.medium,
      color: tc.textOnDarkMuted,
      marginTop: 1,
    },
    filterScroll: {
      marginHorizontal: -layout.screenPadding,
    },
    filterRow: {
      paddingHorizontal: layout.screenPadding,
      gap: spacing.s2,
      paddingVertical: 2,
    },
    filterPill: {
      paddingHorizontal: 15,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: tc.surface,
      borderWidth: 1,
      borderColor: tc.border,
    },
    filterPillActive: {
      backgroundColor: tc.primary,
      borderColor: tc.primary,
    },
    filterText: {
      fontSize: 12.5,
      fontFamily: fontFamily.semibold,
      color: tc.textSecondary,
    },
    filterTextActive: {
      color: tc.onPrimary,
      fontFamily: fontFamily.bold,
    },
    sheetCard: {
      backgroundColor: tc.surface,
      borderRadius: 24,
      padding: spacing.s4,
      borderWidth: 1,
      borderColor: tc.border,
      gap: spacing.s3,
    },
    sheetHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sheetTitle: {
      ...tipe.cardTitle,
      fontSize: 16,
      color: tc.textPrimary,
    },
    countBadge: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: tc.surfaceMuted,
    },
    countBadgeText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: tc.textSecondary,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s2,
      backgroundColor: tc.surfaceMuted,
      borderRadius: 14,
      paddingHorizontal: 12,
      height: 42,
    },
    searchInput: {
      flex: 1,
      fontSize: 13.5,
      fontFamily: fontFamily.medium,
      color: tc.textPrimary,
      paddingVertical: 0,
    },
    emptyWrap: {
      paddingVertical: spacing.s3,
    },
    listWrap: {
      gap: 2,
    },
    invoiceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s3,
      paddingVertical: 12,
    },
    invoiceRowDivider: {
      borderTopWidth: 1,
      borderTopColor: tc.border,
    },
    rowIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    invoiceCenter: {
      flex: 1,
      gap: 2,
    },
    invoiceName: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: tc.textPrimary,
    },
    invoiceCourse: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: tc.textSecondary,
    },
    invoiceDate: {
      fontSize: 11,
      fontFamily: fontFamily.medium,
      color: tc.textMuted,
    },
    invoiceRight: {
      alignItems: 'flex-end',
      gap: 5,
    },
    invoiceAmount: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: tc.textPrimary,
    },
    pressed: {
      opacity: 0.8,
    },
  });
