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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeft,
  Clock,
  Receipt,
  Search,
  X,
  XCircle,
} from 'lucide-react-native';

import { EmptyState } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { Pembayaran } from '@/data/dummy';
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

type FilterStatusLog = 'ALL' | Pembayaran['status'];

function formatLabelTanggalGrup(ymd: string, isEn: boolean): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayYmd = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestYmd = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;

  const singkat = formatTanggalSingkat(ymd);
  if (ymd === todayYmd) {
    return isEn ? `Today · ${singkat}` : `Hari Ini · ${singkat}`;
  }
  if (ymd === yestYmd) {
    return isEn ? `Yesterday · ${singkat}` : `Kemarin · ${singkat}`;
  }
  return singkat;
}

function ekstrakJam(iso?: string): string {
  if (!iso || iso.length < 16) return '';
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : '';
}

/**
 * Halaman khusus Log Transaksi Pembayaran Aslab.
 * Terinspirasi dari pola fintech history modern: filter pill lime,
 * ringkasan 2 kartu, pencarian cepat, dan transaksi dikelompokkan per tanggal.
 */
export default function LogTransaksiScreen() {
  const insets = useSafeAreaInsets();
  const { themeColors: tc, language } = usePreferences();
  const isEn = language === 'en';
  const tx = (id: string, en: string) => (isEn ? en : id);

  const { currentUser, pembayaran, users, retrySync } = useSession();
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);
  const [filterStatus, setFilterStatus] = useState<FilterStatusLog>('ALL');
  const [query, setQuery] = useState('');

  const s = useMemo(() => makeStyles(tc), [tc]);

  const userMap = useMemo(() => {
    const m = new Map<string, { nama: string; nim?: string }>();
    for (const u of users) {
      m.set(u.id, { nama: u.nama, nim: u.nim });
    }
    return m;
  }, [users]);

  const totalMasuk = useMemo(
    () =>
      pembayaran
        .filter((p) => p.status === 'success')
        .reduce((acc, p) => acc + p.nominal, 0),
    [pembayaran],
  );

  const jumlahBerhasil = useMemo(
    () => pembayaran.filter((p) => p.status === 'success').length,
    [pembayaran],
  );

  const pembayaranTerfilter = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...pembayaran]
      .filter((p) => {
        if (filterStatus !== 'ALL' && p.status !== filterStatus) return false;
        if (!q) return true;
        const nama = (userMap.get(p.praktikanId)?.nama ?? p.praktikanId).toLowerCase();
        const metode = (p.metode ?? 'Midtrans').toLowerCase();
        const status = p.status.toLowerCase();
        return nama.includes(q) || metode.includes(q) || status.includes(q);
      })
      .sort((a, b) =>
        (b.diperbaruiPada || b.dibuatPada).localeCompare(
          a.diperbaruiPada || a.dibuatPada,
        ),
      );
  }, [pembayaran, filterStatus, query, userMap]);

  const grupPerTanggal = useMemo(() => {
    const map = new Map<string, Pembayaran[]>();
    for (const p of pembayaranTerfilter) {
      const ymd = (p.diperbaruiPada || p.dibuatPada).slice(0, 10);
      const list = map.get(ymd) ?? [];
      list.push(p);
      map.set(ymd, list);
    }
    return Array.from(map.entries()).map(([ymd, items]) => ({
      ymd,
      label: formatLabelTanggalGrup(ymd, isEn),
      items,
    }));
  }, [pembayaranTerfilter, isEn]);

  if (currentUser && currentUser.peran !== 'aslab') {
    return <Redirect href="/" />;
  }

  const opsiFilter: { key: FilterStatusLog; label: string }[] = [
    { key: 'ALL', label: tx('Semua', 'All') },
    { key: 'success', label: tx('Berhasil', 'Success') },
    { key: 'pending', label: tx('Pending', 'Pending') },
    { key: 'failed', label: tx('Gagal', 'Failed') },
  ];

  return (
    <View style={[s.root, { paddingTop: Math.max(insets.top, spacing.s3) }]}>
      {/* Header subhalaman */}
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tx('Kembali', 'Back')}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(aslab)/(tabs)/denda' as any);
          }}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
        >
          <ArrowLeft size={20} color={tc.textPrimary} />
        </Pressable>
        <Text style={s.headerTitle} numberOfLines={1}>
          {tx('Log Transaksi', 'Transaction Log')}
        </Text>
        <View style={s.headerSpacer} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          s.content,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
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
        {/* Filter Pill Strip (Lime aktif ala fintech modern) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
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
                <Text
                  style={[s.filterText, aktif && s.filterTextActive]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 2 Kartu Ringkasan (Total Masuk & Total Transaksi) */}
        <View style={s.summaryRow}>
          <View style={s.summaryCard}>
            <Text style={s.summaryLabel}>
              {tx('Total Masuk', 'Total Received')}
            </Text>
            <Text style={[s.summaryValue, { color: tc.pembayaranSuccessFg }]}>
              +{rupiah(totalMasuk)}
            </Text>
          </View>
          <View style={s.summaryCard}>
            <Text style={s.summaryLabel}>
              {tx('Transaksi Berhasil', 'Completed')}
            </Text>
            <Text style={s.summaryValue}>
              {jumlahBerhasil}{' '}
              <Text style={s.summarySub}>
                / {pembayaran.length} {tx('total', 'total')}
              </Text>
            </Text>
          </View>
        </View>

        {/* Container Riwayat Transaksi */}
        <View style={s.historySheet}>
          <View style={s.sheetHeaderRow}>
            <Text style={s.sheetTitle}>
              {tx('Riwayat Pembayaran', 'Payment History')}
            </Text>
            <View style={s.countBadge}>
              <Text style={s.countBadgeText}>{pembayaranTerfilter.length}</Text>
            </View>
          </View>

          {/* Search Bar */}
          <View style={s.searchBox}>
            <Search size={16} color={tc.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tx(
                'Cari nama praktikan atau metode...',
                'Search student or payment method...',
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

          {grupPerTanggal.length === 0 ? (
            <View style={s.emptyWrap}>
              <EmptyState
                judul={tx('Belum ada transaksi', 'No transactions yet')}
                pesan={tx(
                  'Log pembayaran denda dari praktikan akan muncul otomatis di sini.',
                  'Fine payment logs from students will appear here automatically.',
                )}
              />
            </View>
          ) : (
            <View style={s.groupsWrap}>
              {grupPerTanggal.map((grup) => (
                <View key={grup.ymd} style={s.dateGroup}>
                  <Text style={s.dateGroupTitle}>{grup.label}</Text>
                  <View style={s.groupList}>
                    {grup.items.map((p, idx) => {
                      const info = userMap.get(p.praktikanId);
                      const nama = info?.nama ?? p.praktikanId;
                      const metode = p.metode ?? 'Midtrans';
                      const jam = ekstrakJam(p.diperbaruiPada || p.dibuatPada);
                      const isSuccess = p.status === 'success';
                      const isPending = p.status === 'pending';

                      const iconBg = isSuccess
                        ? tc.pembayaranSuccessBg
                        : isPending
                          ? tc.pembayaranPendingBg
                          : tc.pembayaranFailedBg;
                      const iconColor = isSuccess
                        ? tc.pembayaranSuccessFg
                        : isPending
                          ? tc.pembayaranPendingFg
                          : tc.pembayaranFailedFg;

                      return (
                        <View
                          key={p.id}
                          style={[
                            s.txRow,
                            idx > 0 && s.txRowDivider,
                          ]}
                        >
                          <View
                            style={[s.txIconWrap, { backgroundColor: iconBg }]}
                          >
                            {isSuccess ? (
                              <ArrowDownLeft size={18} color={iconColor} />
                            ) : isPending ? (
                              <Clock size={17} color={iconColor} />
                            ) : p.status === 'failed' ? (
                              <XCircle size={17} color={iconColor} />
                            ) : (
                              <Receipt size={17} color={iconColor} />
                            )}
                          </View>

                          <View style={s.txCenter}>
                            <Text style={s.txName} numberOfLines={1}>
                              {nama}
                            </Text>
                            <Text style={s.txMeta} numberOfLines={1}>
                              {metode} · {p.status.toUpperCase()}
                            </Text>
                          </View>

                          <View style={s.txRight}>
                            <Text
                              style={[
                                s.txAmount,
                                isSuccess && { color: tc.pembayaranSuccessFg },
                              ]}
                            >
                              {isSuccess ? '+' : ''}
                              {rupiah(p.nominal)}
                            </Text>
                            {jam ? (
                              <Text style={s.txTime}>{jam}</Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (tc: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: tc.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: layout.screenPadding,
      paddingBottom: spacing.s3,
      backgroundColor: tc.background,
      borderBottomWidth: 1,
      borderBottomColor: tc.border,
      zIndex: 10,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: tc.surface,
      borderWidth: 1,
      borderColor: tc.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      ...tipe.h2,
      fontSize: 18,
      color: tc.textPrimary,
    },
    headerSpacer: {
      width: 40,
    },
    content: {
      paddingHorizontal: layout.screenPadding,
      paddingTop: spacing.s2,
      gap: spacing.s4,
    },
    filterRow: {
      gap: spacing.s2,
      paddingVertical: 2,
    },
    filterPill: {
      paddingHorizontal: 16,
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
      fontSize: 13,
      fontFamily: fontFamily.semibold,
      color: tc.textSecondary,
    },
    filterTextActive: {
      color: tc.onPrimary,
      fontFamily: fontFamily.bold,
    },
    summaryRow: {
      flexDirection: 'row',
      gap: spacing.s3,
    },
    summaryCard: {
      flex: 1,
      backgroundColor: tc.surface,
      borderRadius: radius.card,
      padding: spacing.s4,
      borderWidth: 1,
      borderColor: tc.border,
      gap: 6,
    },
    summaryLabel: {
      ...tipe.micro,
      fontFamily: fontFamily.semibold,
      color: tc.textMuted,
    },
    summaryValue: {
      fontSize: 18,
      fontFamily: fontFamily.bold,
      color: tc.textPrimary,
    },
    summarySub: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: tc.textMuted,
    },
    historySheet: {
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
      paddingVertical: spacing.s4,
    },
    groupsWrap: {
      gap: spacing.s4,
    },
    dateGroup: {
      gap: spacing.s2,
    },
    dateGroupTitle: {
      fontSize: 12.5,
      fontFamily: fontFamily.bold,
      color: tc.textMuted,
      paddingHorizontal: 2,
    },
    groupList: {
      gap: 2,
    },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s3,
      paddingVertical: 11,
    },
    txRowDivider: {
      borderTopWidth: 1,
      borderTopColor: tc.border,
    },
    txIconWrap: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    txCenter: {
      flex: 1,
      gap: 2,
    },
    txName: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: tc.textPrimary,
    },
    txMeta: {
      fontSize: 12,
      fontFamily: fontFamily.medium,
      color: tc.textMuted,
    },
    txRight: {
      alignItems: 'flex-end',
      gap: 2,
    },
    txAmount: {
      fontSize: 14,
      fontFamily: fontFamily.bold,
      color: tc.textPrimary,
    },
    txTime: {
      fontSize: 11,
      fontFamily: fontFamily.medium,
      color: tc.textMuted,
    },
    pressed: {
      opacity: 0.78,
    },
  });
