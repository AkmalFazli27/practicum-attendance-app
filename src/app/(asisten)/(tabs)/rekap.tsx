import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import {
  idPraktikanSesi,
  totalPesertaSesi,
} from '@/components/asisten/ringkasanPresensi';
import { ErrorBlock, LoadingBlock } from '@/components/asisten/SyncState';
import { useSesiAsprak } from '@/components/asisten/useSesiAsprak';
import { EmptyState, FilterChip, Tombol } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import { type Sesi } from '@/data/dummy';
import { colors, fontFamily, layout, radius, spacing, type } from '@/theme/tokens';
import { getTileTanggal, titikJam } from '@/utils/format';
import { waktuMulaiMs } from '@/utils/statusSesi';

type RekapSesi = {
  hadir: number;
  diterima: number;
  menunggu: number;
  alpha: number;
};

type RingkasanPraktikum = {
  nama: string;
  sesi: Sesi[];
  hadir: number;
  menunggu: number;
  mendatang: number;
};

/** Kunci filter memakai id, dengan fallback nama untuk data lama tanpa id. */
const kunciLab = (s: Sesi) => s.labId || s.lab;

/**
 * Sesi terbaru tampil lebih dulu. Perbandingan memakai waktu lengkap
 * (tahun, bulan, tanggal, jam) sehingga sesi tahun lalu tidak pernah
 * menyalip sesi tahun berjalan.
 */
const bandingkanSesiTerbaru = (a: Sesi, b: Sesi) => {
  const waktuA = waktuMulaiMs(a);
  const waktuB = waktuMulaiMs(b);
  if (Number.isFinite(waktuA) && Number.isFinite(waktuB)) {
    return waktuB - waktuA;
  }
  return `${b.tanggal} ${b.jamMulai}`.localeCompare(`${a.tanggal} ${a.jamMulai}`);
};

export default function RekapScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ sesiId?: string; t?: string }>();
  const {
    currentUser,
    users,
    kehadiran,
    izin,
    keanggotaanLab,
    getStatusEfektif,
    loading,
    error,
    retrySync,
  } = useSession();
  const { sesiSaya } = useSesiAsprak();
  const { themeColors } = usePreferences();

  // Level 1 = daftar praktikum (null). Level 2 = daftar praktikan per sesi.
  const [praktikum, setPraktikum] = useState<string | null>(null);
  const [terbuka, setTerbuka] = useState<string | null>(null);
  // Filter lab hanya berlaku di level 2 (setelah praktikum dipilih).
  const [labFilter, setLabFilter] = useState<string | null>(null);
  // Tombol back fisik Android: dari level 2 kembali ke level 1,
  // bukan keluar dari tab Rekap.
  useFocusEffect(
    useCallback(() => {
      if (praktikum === null) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setPraktikum(null);
        setTerbuka(null);
        setLabFilter(null);
        return true;
      });
      return () => sub.remove();
    }, [praktikum]),
  );

  const terapkanRef = useRef<string | null>(null);
  useEffect(() => {
    if (!params.sesiId) return;
    const kunci = `${params.sesiId}|${params.t ?? ''}`;
    if (terapkanRef.current === kunci) return;
    const target = sesiSaya.find((s) => s.id === params.sesiId);
    if (!target) return;
    terapkanRef.current = kunci;
    setPraktikum(target.namaPraktikum);
    setTerbuka(target.id);
    setLabFilter(null);
  }, [params.sesiId, params.t, sesiSaya]);

  // Rekap hanya mengambil sesi yang sudah selesai atau sedang dibuka.
  // Sesi TERJADWAL belum bisa presensi, jadi tidak dihitung sebagai alpha.
  const sesiRekap = useMemo(
    () =>
      sesiSaya.filter((s) => {
        const status = getStatusEfektif(s);
        return status === 'SELESAI' || status === 'DIBUKA';
      }),
    [sesiSaya, getStatusEfektif],
  );

  const rekap = useMemo(() => {
    return new Map<string, RekapSesi>(
      sesiRekap.map((s) => {
        const hadirSesi = kehadiran.filter((k) => k.sesiId === s.id);
        const daftarIzin = izin.filter((i) => i.sesiId === s.id);

        const sesiSelesai = getStatusEfektif(s) === 'SELESAI';
        const sudahAdaIds = new Set<string>([
          ...hadirSesi.map((k) => k.praktikanId),
          ...daftarIzin
            .filter((i) => i.status !== 'DITOLAK')
            .map((i) => i.praktikanId),
        ]);
        const targetIds = new Set(idPraktikanSesi(s, users, keanggotaanLab));
        const alpha = sesiSelesai
          ? users.filter(
              (u) => targetIds.has(u.id) && !sudahAdaIds.has(u.id),
            ).length
          : 0;

        return [
          s.id,
          {
            hadir: hadirSesi.length,
            diterima: daftarIzin.filter((i) => i.status === 'DITERIMA').length,
            menunggu: daftarIzin.filter((i) => i.status === 'MENUNGGU').length,
            alpha,
          },
        ] as const;
      }),
    );
  }, [sesiRekap, users, kehadiran, izin, keanggotaanLab, getStatusEfektif]);

  const daftarPraktikum = useMemo(() => {
    const peta = new Map<string, RingkasanPraktikum>();
    for (const s of sesiSaya) {
      const data = rekap.get(s.id);
      const ada = peta.get(s.namaPraktikum) ?? {
        nama: s.namaPraktikum,
        sesi: [],
        hadir: 0,
        menunggu: 0,
        mendatang: 0,
      };
      if (data) {
        ada.sesi.push(s);
        ada.hadir += data.hadir;
        ada.menunggu += data.menunggu;
      } else {
        // Sesi yang belum dihitung rekap (TERJADWAL) tetap ditampilkan
        // sebagai "akan datang" agar praktikumnya tidak hilang dari daftar.
        ada.mendatang += 1;
      }
      peta.set(s.namaPraktikum, ada);
    }
    return Array.from(peta.values()).sort((a, b) => a.nama.localeCompare(b.nama));
  }, [sesiSaya, rekap]);

  if (!currentUser) return null;

  const bukaDetail = (id: string) =>
    router.push({ pathname: '/(asisten)/sesi/[id]', params: { id } } as any);

  const kembaliKePraktikum = () => {
    setPraktikum(null);
    setTerbuka(null);
    setLabFilter(null);
  };

  const belumAdaData = sesiSaya.length === 0;
  const sesiPraktikumSemua = praktikum
    ? sesiSaya.filter((s) => s.namaPraktikum === praktikum)
    : [];

  const opsiLab = (() => {
    const peta = new Map<string, string>();
    sesiPraktikumSemua.forEach((s) => {
      const kunci = kunciLab(s);
      if (kunci && !peta.has(kunci)) peta.set(kunci, s.lab || kunci);
    });
    return Array.from(peta, ([id, nama]) => ({ id, nama })).sort((a, b) =>
      a.nama.localeCompare(b.nama),
    );
  })();

  const sesiPraktikum = sesiPraktikumSemua.filter((s) => rekap.has(s.id));
  const sesiMendatang = sesiPraktikumSemua.filter(
    (s) => getStatusEfektif(s) === 'TERJADWAL',
  );

  const sesiTampil = (
    labFilter
      ? sesiPraktikum.filter((s) => kunciLab(s) === labFilter)
      : sesiPraktikum
  ).sort(bandingkanSesiTerbaru);

  const sesiMendatangTampil = (
    labFilter
      ? sesiMendatang.filter((s) => kunciLab(s) === labFilter)
      : sesiMendatang
  ).sort((a, b) => waktuMulaiMs(a) - waktuMulaiMs(b));

  const renderSesi = (session: Sesi) => {
    const data = rekap.get(session.id);
    if (!data) return null;
    const tile = getTileTanggal(session.tanggal);
    const sedangBuka = terbuka === session.id;
    const berlangsung = getStatusEfektif(session) === 'DIBUKA';

    return (
      <View
        key={session.id}
        style={[
          styles.recapCard,
          {
            backgroundColor: themeColors.surface,
            borderColor: themeColors.border,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: sedangBuka }}
          accessibilityLabel={`Rekap ${session.namaPraktikum} ${session.kelas}, ${data.hadir} hadir`}
          onPress={() => setTerbuka(sedangBuka ? null : session.id)}
          style={({ pressed }) => [
            styles.recapRow,
            pressed && { backgroundColor: themeColors.surfaceMuted },
          ]}
        >
          <View
            style={[
              styles.recapDateTile,
              { backgroundColor: themeColors.primarySoft },
            ]}
          >
            <Text
              style={[styles.recapDateDay, { color: themeColors.textPrimary }]}
            >
              {tile.hari}
            </Text>
            <Text
              style={[
                styles.recapDateMonth,
                { color: themeColors.textSecondary },
              ]}
            >
              {tile.bulan}
            </Text>
          </View>

          <View style={styles.recapMain}>
            <View style={styles.recapNameRow}>
              <Text
                style={[styles.recapName, { color: themeColors.textPrimary }]}
                numberOfLines={1}
              >
                {session.kelas} · {session.lab}
              </Text>
              {berlangsung && (
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: themeColors.sesiDibukaBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusBadgeText,
                      { color: themeColors.sesiDibukaFg },
                    ]}
                  >
                    {t('asprak.recapOngoingBadge')}
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.recapMeta, { color: themeColors.textMuted }]}
              numberOfLines={1}
            >
              {titikJam(session.jamMulai)}–{titikJam(session.jamSelesai)}
              {data.menunggu > 0
                ? t('asprak.recapPendingMeta', { count: data.menunggu })
                : ''}
            </Text>
          </View>

          <View style={styles.recapTotal}>
            <Text
              style={[styles.recapCount, { color: themeColors.textPrimary }]}
            >
              {data.hadir}
            </Text>
            <Text
              style={[styles.recapCountLabel, { color: themeColors.textMuted }]}
            >
              {t('asprak.recapPresentUnit')}
            </Text>
          </View>

          {sedangBuka ? (
            <ChevronUp size={18} color={themeColors.textSecondary} />
          ) : (
            <ChevronDown size={18} color={themeColors.textSecondary} />
          )}
        </Pressable>

        {sedangBuka && (
          <View style={[styles.detail, { borderTopColor: themeColors.border }]}>
            <View style={styles.statRow}>
              <View
                style={[
                  styles.statBox,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.statValue, { color: themeColors.textPrimary }]}
                >
                  {data.hadir}
                  <Text
                    style={[styles.statSub, { color: themeColors.textMuted }]}
                  >
                    /{totalPesertaSesi(session, users, keanggotaanLab)}
                  </Text>
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: themeColors.textSecondary },
                  ]}
                >
                  {t('asprak.recapStatPresent')}
                </Text>
              </View>
              <View
                style={[
                  styles.statBox,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <Text
                  style={[styles.statValue, { color: themeColors.textPrimary }]}
                >
                  {data.diterima + data.menunggu}
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: themeColors.textSecondary },
                  ]}
                >
                  {t('asprak.recapStatLeave')}
                </Text>
              </View>
              <View
                style={[
                  styles.statBox,
                  {
                    backgroundColor: themeColors.background,
                    borderColor: themeColors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statValue,
                    {
                      color:
                        data.alpha > 0
                          ? themeColors.errorFg
                          : themeColors.textPrimary,
                    },
                  ]}
                >
                  {data.alpha}
                </Text>
                <Text
                  style={[
                    styles.statLabel,
                    { color: themeColors.textSecondary },
                  ]}
                >
                  {t('asprak.recapStatAlpha')}
                </Text>
              </View>
            </View>

            <Tombol
              variant="sekunder"
              onPress={() => bukaDetail(session.id)}
              style={styles.detailBtn}
            >
              {t('asprak.recapOpenDetail')}
            </Tombol>
          </View>
        )}
      </View>
    );
  };

  const renderMendatang = (session: Sesi) => {
    const tile = getTileTanggal(session.tanggal);

    return (
      <View
        key={session.id}
        style={[
          styles.recapCard,
          styles.upcomingCard,
          {
            backgroundColor: themeColors.surface,
            borderColor: themeColors.border,
          },
        ]}
      >
        <View style={styles.recapRow}>
          <View
            style={[
              styles.recapDateTile,
              { backgroundColor: themeColors.surfaceMuted },
            ]}
          >
            <Text
              style={[styles.recapDateDay, { color: themeColors.textSecondary }]}
            >
              {tile.hari}
            </Text>
            <Text
              style={[styles.recapDateMonth, { color: themeColors.textMuted }]}
            >
              {tile.bulan}
            </Text>
          </View>

          <View style={styles.recapMain}>
            <Text
              style={[styles.recapName, { color: themeColors.textPrimary }]}
              numberOfLines={1}
            >
              {session.kelas} · {session.lab}
            </Text>
            <Text
              style={[styles.recapMeta, { color: themeColors.textMuted }]}
              numberOfLines={1}
            >
              {titikJam(session.jamMulai)}–{titikJam(session.jamSelesai)}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              { backgroundColor: themeColors.sesiTerjadwalBg },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                { color: themeColors.sesiTerjadwalFg },
              ]}
            >
              {t('asprak.recapUpcomingBadge')}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderPraktikum = (p: RingkasanPraktikum) => (
    <Pressable
      key={p.nama}
      accessibilityRole="button"
      accessibilityLabel={`${p.nama}, ${p.sesi.length} sesi, ${p.hadir} hadir`}
      onPress={() => {
        setPraktikum(p.nama);
        setTerbuka(null);
        setLabFilter(null);
      }}
      style={({ pressed }) => [
        styles.recapCard,
        styles.recapRow,
        {
          backgroundColor: pressed
            ? themeColors.surfaceMuted
            : themeColors.surface,
          borderColor: themeColors.border,
        },
      ]}
    >
      <View style={styles.recapMain}>
        <Text
          style={[styles.recapName, { color: themeColors.textPrimary }]}
          numberOfLines={1}
        >
          {p.nama}
        </Text>
        <Text
          style={[styles.recapMeta, { color: themeColors.textMuted }]}
          numberOfLines={1}
        >
          {p.sesi.length > 0
            ? t('asprak.recapSessionMeta', { count: p.sesi.length })
            : t('asprak.recapUpcomingMeta', { count: p.mendatang })}
          {p.sesi.length > 0 && p.mendatang > 0
            ? ` · ${t('asprak.recapUpcomingMeta', { count: p.mendatang })}`
            : ''}
          {p.menunggu > 0
            ? t('asprak.recapPendingMeta', { count: p.menunggu })
            : ''}
        </Text>
      </View>
      <View style={styles.recapTotal}>
        <Text style={[styles.recapCount, { color: themeColors.textPrimary }]}>
          {p.hadir}
        </Text>
        <Text
          style={[styles.recapCountLabel, { color: themeColors.textMuted }]}
        >
          {t('asprak.recapPresentUnit')}
        </Text>
      </View>
      <ChevronRight size={18} color={themeColors.textSecondary} />
    </Pressable>
  );

  const renderIsi = () => {
    if (belumAdaData && loading) {
      return <LoadingBlock pesan={t('asprak.recapLoading')} />;
    }
    if (belumAdaData && error) {
      return <ErrorBlock pesan={error} onRetry={retrySync} />;
    }

    if (praktikum === null) {
      if (daftarPraktikum.length === 0) {
        return (
          <EmptyState
            judul={t('asprak.emptySessionsTitle')}
            pesan={t('asprak.emptyManageBody')}
          />
        );
      }
      return <View style={styles.recapList}>{daftarPraktikum.map(renderPraktikum)}</View>;
    }

    if (sesiPraktikumSemua.length === 0) {
      return (
        <EmptyState
          judul={t('asprak.sessionNotFound')}
          pesan={t('asprak.recapPracticumNotFound')}
        />
      );
    }
    return (
      <>
        <View style={styles.filterBlock}>
          <Text style={[styles.filterLabel, { color: themeColors.textMuted }]}>
            {t('asprak.filterLabLabel')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <FilterChip
              label={t('asprak.filterAllLab')}
              aktif={labFilter === null}
              onPress={() => setLabFilter(null)}
            />
            {opsiLab.map((lab) => (
              <FilterChip
                key={lab.id}
                label={lab.nama}
                aktif={labFilter === lab.id}
                onPress={() => setLabFilter(lab.id)}
              />
            ))}
          </ScrollView>
        </View>

        {sesiTampil.length === 0 ? (
          <EmptyState
            judul={t('asprak.recapNoCountedTitle')}
            pesan={t('asprak.recapNoCountedBody')}
          />
        ) : (
          <View style={styles.recapList}>{sesiTampil.map(renderSesi)}</View>
        )}

        {sesiMendatangTampil.length > 0 && (
          <View style={styles.upcomingBlock}>
            <Text
              style={[styles.sectionLabel, { color: themeColors.textMuted }]}
            >
              {t('asprak.recapUpcomingHeading')}
            </Text>
            <View style={styles.recapList}>
              {sesiMendatangTampil.map(renderMendatang)}
            </View>
          </View>
        )}
      </>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: themeColors.background }]}>
      <View
        style={[
          styles.stickyHeader,
          {
            backgroundColor: themeColors.background,
            borderBottomColor: themeColors.border,
          },
        ]}
      >
        {praktikum !== null ? (
          <View style={styles.detailHeaderRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('asprak.recapBackAria')}
              onPress={kembaliKePraktikum}
              style={({ pressed }) => [
                styles.backBtn,
                {
                  borderColor: themeColors.border,
                  backgroundColor: pressed
                    ? themeColors.surfaceMuted
                    : themeColors.surface,
                },
              ]}
            >
              <ArrowLeft size={20} color={themeColors.textPrimary} />
            </Pressable>
            <View style={styles.detailHeaderCopy}>
              <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
                {t('asprak.recapBackAll')}
              </Text>
              <Text
                style={[styles.detailTitle, { color: themeColors.textPrimary }]}
                numberOfLines={1}
              >
                {praktikum}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.pageTitle}>
            <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
              MONITOR
            </Text>
            <Text style={[styles.h1, { color: themeColors.textPrimary }]}>
              {t('asprak.recapTitle')}
            </Text>
            <Text style={[styles.sub, { color: themeColors.textSecondary }]}>
              {t('asprak.recapSubList')}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {praktikum !== null ? (
          <Text style={[styles.detailSub, { color: themeColors.textSecondary }]}>
            {t('asprak.recapSubDetail')}
          </Text>
        ) : null}

        {renderIsi()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  stickyHeader: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s3,
    paddingBottom: spacing.s3,
    borderBottomWidth: 1,
    zIndex: 10,
  },
  detailHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s3,
  },
  detailHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  detailTitle: {
    ...type.h2,
    color: colors.textPrimary,
  },
  detailSub: {
    ...type.caption,
    color: colors.textSecondary,
    marginBottom: -spacing.s2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s4,
    paddingBottom: layout.tabContentBottomPadding,
    gap: spacing.s5,
  },
  pageTitle: {
    gap: 2,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
  },
  kicker: {
    ...type.micro,
    color: colors.textMuted,
    letterSpacing: 1.15,
    marginBottom: 2,
  },
  h1: {
    ...type.h1,
    color: colors.textPrimary,
  },
  sub: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  filterBlock: {
    gap: spacing.s2,
  },
  filterLabel: {
    ...type.micro,
    letterSpacing: 1.05,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s2,
    paddingRight: spacing.s4,
  },
  upcomingBlock: {
    gap: spacing.s2,
  },
  sectionLabel: {
    ...type.micro,
    letterSpacing: 1.05,
  },
  recapList: {
    gap: 10,
  },
  recapCard: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  recapRow: {
    minHeight: 77,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s3,
    padding: 12,
  },
  recapDateTile: {
    width: 48,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recapDateDay: {
    fontSize: 18,
    lineHeight: 21,
    fontFamily: fontFamily.extrabold,
    color: colors.onGraphite,
  },
  recapDateMonth: {
    ...type.micro,
    color: colors.primary,
  },
  recapMain: {
    flex: 1,
    gap: 4,
  },
  recapNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s2,
  },
  recapName: {
    ...type.bodyStrong,
    fontFamily: fontFamily.bold,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    flexShrink: 0,
  },
  statusBadgeText: {
    ...type.micro,
    fontFamily: fontFamily.bold,
  },
  upcomingCard: {
    borderStyle: 'dashed',
  },
  recapMeta: {
    ...type.caption,
    color: colors.textMuted,
  },
  recapTotal: {
    alignItems: 'flex-end',
  },
  recapCount: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: fontFamily.extrabold,
    color: colors.textPrimary,
  },
  recapCountLabel: {
    ...type.micro,
    color: colors.textMuted,
  },
  detail: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: spacing.s3,
    gap: spacing.s3,
  },
  statRow: {
    flexDirection: 'row',
    gap: spacing.s2,
  },
  statBox: {
    flex: 1,
    padding: spacing.s3,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
    gap: 2,
  },
  statValue: {
    fontSize: 18,
    lineHeight: 22,
    fontFamily: fontFamily.extrabold,
    color: colors.textPrimary,
  },
  statSub: {
    ...type.caption,
    color: colors.textMuted,
  },
  statLabel: {
    ...type.micro,
    color: colors.textMuted,
  },
  detailBtn: {
    minHeight: 42,
  },
});