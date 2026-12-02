import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MapPin,
  Play,
  Search,
  Users,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { BadgeKehadiran } from '@/components/asisten/BadgeKehadiran';
import { formatJarak } from '@/components/asisten/formatJarak';
import { IzinPanel } from '@/components/asisten/IzinPanel';
import { QrPresensi } from '@/components/asisten/QrPresensi';
import {
  hitungPresensiSesi,
  idPraktikanSesi,
  totalPesertaSesi,
} from '@/components/asisten/ringkasanPresensi';
import { ErrorBlock, LoadingBlock } from '@/components/asisten/SyncState';
import { useAksiSesi } from '@/components/asisten/useAksiSesi';
import { useSesiAsprak } from '@/components/asisten/useSesiAsprak';
import { useStatusSesi } from '@/components/asisten/useStatusSesi';
import {
  EmptyState,
  StatusBadge,
  Tombol,
} from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import { colors, fontFamily, layout, radius, spacing, type } from '@/theme/tokens';
import { formatJam, formatTanggalSingkat, titikJam } from '@/utils/format';

const PER_HALAMAN = 5;

type BarisPraktikan = {
  key: string;
  nama: string;
  nim: string;
  kind: 'hadir' | 'izin' | 'alpha';
  waktu?: string;
  jarak?: number;
  statusKehadiran?: 'TEPAT_WAKTU' | 'TERLAMBAT';
  menitTerlambat?: number;
  statusIzin?: 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';
};

const urutanJenis: Record<BarisPraktikan['kind'], number> = {
  hadir: 0,
  izin: 1,
  alpha: 2,
};

export default function DetailSesiScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    currentUser,
    users,
    sesi,
    kehadiran,
    izin,
    keanggotaanLab,
    getKehadiranSesi,
    loading,
    error,
    retrySync,
  } = useSession();
  const { bolehKelola } = useSesiAsprak();
  const { themeColors } = usePreferences();
  const { mulai, sheet } = useAksiSesi();
  const { statusEfektif, aksiUtama } = useStatusSesi();
  const [cari, setCari] = useState('');
  const [halaman, setHalaman] = useState(0);

  const s = sesi.find((item) => item.id === id);

  const petaUser = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users],
  );

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(asisten)/(tabs)/sesi' as any);
  };

  const renderTopHeader = (judul: string, kickerText?: string) => (
    <View
      style={[
        styles.topHeader,
        {
          backgroundColor: themeColors.background,
          borderBottomColor: themeColors.border,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        onPress={handleKembali}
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
      <View style={styles.headerCenter}>
        {kickerText ? (
          <Text
            style={[styles.headerKicker, { color: themeColors.textMuted }]}
            numberOfLines={1}
          >
            {kickerText}
          </Text>
        ) : null}
        <Text
          style={[styles.headerTitle, { color: themeColors.textPrimary }]}
          numberOfLines={1}
        >
          {judul}
        </Text>
      </View>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (!currentUser) return null;

  if (!s) {
    if (loading) {
      return (
        <View
          style={[
            styles.root,
            { backgroundColor: themeColors.background, paddingTop: insets.top },
          ]}
        >
          {renderTopHeader(t('sesiDetail.kicker'))}
          <LoadingBlock pesan={t('asprak.loadingSession')} />
        </View>
      );
    }
    if (error) {
      return (
        <View
          style={[
            styles.root,
            { backgroundColor: themeColors.background, paddingTop: insets.top },
          ]}
        >
          {renderTopHeader(t('sesiDetail.kicker'))}
          <ErrorBlock pesan={error} onRetry={retrySync} />
        </View>
      );
    }
    return (
      <View
        style={[
          styles.root,
          { backgroundColor: themeColors.background, paddingTop: insets.top },
        ]}
      >
        {renderTopHeader(t('sesiDetail.kicker'))}
        <View style={[styles.flex, styles.centerPad]}>
          <EmptyState
            judul={t('asprak.sessionNotFound')}
            pesan={t('asprak.sessionNotFoundBody')}
            aksi={{
              label: t('common.back'),
              onPress: handleKembali,
            }}
          />
        </View>
      </View>
    );
  }

  if (!bolehKelola(s)) {
    return (
      <View
        style={[
          styles.root,
          { backgroundColor: themeColors.background, paddingTop: insets.top },
        ]}
      >
        {renderTopHeader(t('sesiDetail.kicker'))}
        <View style={[styles.flex, styles.centerPad]}>
          <EmptyState
            judul={t('asprak.accessDenied')}
            pesan={t('asprak.accessDeniedBody')}
            aksi={{
              label: t('common.back'),
              onPress: handleKembali,
            }}
          />
        </View>
      </View>
    );
  }

  const status = statusEfektif(s);
  const aksi = aksiUtama(s);
  const daftarHadir = getKehadiranSesi(s.id)
    .slice()
    .sort((a, b) => a.waktuHadir.localeCompare(b.waktuHadir));
  const ringkasan = hitungPresensiSesi({
    sesi: s,
    users,
    kehadiran,
    izin,
    keanggotaanLab,
  });

  const izinSesi = izin.filter(
    (i) => i.sesiId === s.id && i.status !== 'DITOLAK',
  );
  const petaHadir = new Map(daftarHadir.map((k) => [k.praktikanId, k]));
  const petaIzin = new Map(izinSesi.map((i) => [i.praktikanId, i]));
  const urutanPraktikan: string[] = [];
  const sudahMasuk = new Set<string>();
  const masukkanPraktikan = (uid: string) => {
    if (sudahMasuk.has(uid)) return;
    sudahMasuk.add(uid);
    urutanPraktikan.push(uid);
  };
  idPraktikanSesi(s, users, keanggotaanLab).forEach(masukkanPraktikan);
  daftarHadir.forEach((k) => masukkanPraktikan(k.praktikanId));
  izinSesi.forEach((i) => masukkanPraktikan(i.praktikanId));

  const barisPraktikan: BarisPraktikan[] = urutanPraktikan
    .map((uid) => {
      const u = petaUser.get(uid);
      const k = petaHadir.get(uid);
      const i = petaIzin.get(uid);
      const nama =
        k?.namaPraktikan ||
        i?.namaPraktikan ||
        u?.nama ||
        t('asprak.studentLabel');
      const nim = k?.nimPraktikan || i?.nimPraktikan || u?.nim || '-';

      if (k) {
        return {
          key: `h-${k.id}`,
          nama,
          nim,
          kind: 'hadir' as const,
          waktu: k.waktuHadir,
          jarak: k.jarak,
          statusKehadiran: k.statusKehadiran ?? 'TEPAT_WAKTU',
          menitTerlambat: k.menitTerlambat,
        };
      }
      if (i) {
        return {
          key: `i-${i.id}`,
          nama,
          nim,
          kind: 'izin' as const,
          statusIzin: i.status,
        };
      }
      return { key: `a-${uid}`, nama, nim, kind: 'alpha' as const };
    })
    .sort(
      (a, b) =>
        urutanJenis[a.kind] - urutanJenis[b.kind] ||
        a.nama.localeCompare(b.nama),
    );

  const kataKunci = cari.trim().toLowerCase();
  const hasilCari = kataKunci
    ? barisPraktikan.filter(
        (b) =>
          b.nama.toLowerCase().includes(kataKunci) ||
          b.nim.toLowerCase().includes(kataKunci),
      )
    : barisPraktikan;
  const totalHalaman = Math.max(1, Math.ceil(hasilCari.length / PER_HALAMAN));
  const halamanAman = Math.min(halaman, totalHalaman - 1);
  const barisTampil = hasilCari.slice(
    halamanAman * PER_HALAMAN,
    (halamanAman + 1) * PER_HALAMAN,
  );

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: themeColors.background, paddingTop: insets.top },
      ]}
    >
      {renderTopHeader(s.namaPraktikum, `${s.kelas} · ${s.lab}`)}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + spacing.s6, spacing.s8) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Kartu Info Utama Sesi */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <View style={styles.heroTop}>
            <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
              {s.kelas} · {s.lab}
            </Text>
            <StatusBadge status={status} />
          </View>

          <Text style={[styles.title, { color: themeColors.textPrimary }]}>
            {s.namaPraktikum}
          </Text>

          {s.topik ? (
            <Text style={[styles.topic, { color: themeColors.textSecondary }]}>
              {s.topik}
            </Text>
          ) : null}

          <View style={[styles.metaList, { borderTopColor: themeColors.border }]}>
            <View style={styles.metaRow}>
              <Calendar size={15} color={themeColors.textMuted} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                {formatTanggalSingkat(s.tanggal)}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Clock size={15} color={themeColors.textMuted} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                {titikJam(s.jamMulai)}–{titikJam(s.jamSelesai)} WIB
              </Text>
            </View>
            <View style={styles.metaRow}>
              <MapPin size={15} color={themeColors.textMuted} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                {s.lab} · {s.kelas}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Users size={15} color={themeColors.textMuted} />
              <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                {t('asprak.studentsAttended', {
                  hadir: daftarHadir.length,
                  total: totalPesertaSesi(s, users, keanggotaanLab),
                })}
              </Text>
            </View>
          </View>

          {s.deskripsi ? (
            <Text style={[styles.desc, { color: themeColors.textSecondary }]}>
              {s.deskripsi}
            </Text>
          ) : null}

          {/* Aksi Utama Sesi */}
          {aksi.jenis !== 'selesai' && (
            <View style={styles.primaryActions}>
              {aksi.jenis === 'buka' && (
                <>
                  <Tombol
                    variant="primer"
                    disabled={!aksi.aktif}
                    icon={<Play size={16} color={themeColors.onPrimary} />}
                    onPress={() => mulai(s.id, 'buka')}
                  >
                    {t('asprak.openSessionBtn')}
                  </Tombol>
                  {!aksi.aktif && aksi.keterangan ? (
                    <Text style={[styles.actionHint, { color: themeColors.textMuted }]}>
                      {aksi.keterangan}
                    </Text>
                  ) : null}
                </>
              )}

              {aksi.jenis === 'tutup' && (
                <Tombol
                  variant="danger"
                  icon={<Lock size={16} color={themeColors.errorFg} />}
                  onPress={() => mulai(s.id, 'tutup')}
                >
                  {t('asprak.closeSessionBtn')}
                </Tombol>
              )}
            </View>
          )}
        </View>

        {/* QR & Kode Presensi saat sesi sedang dibuka */}
        {status === 'DIBUKA' && <QrPresensi sesi={s} />}

        {/* Ringkasan Kehadiran Real-time */}
        <View
          style={[
            styles.panel,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}
        >
          <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
            {t('asprak.summaryKicker')}
          </Text>
          <Text style={[styles.panelTitle, { color: themeColors.textPrimary }]}>
            {t('asprak.participantListTitle', {
              hadir: daftarHadir.length,
              total: barisPraktikan.length,
            })}
          </Text>

          <View style={styles.statGrid}>
            <View
              style={[
                styles.statBox,
                {
                  backgroundColor: themeColors.background,
                  borderColor: themeColors.border,
                },
              ]}
            >
              <Text style={[styles.statVal, { color: themeColors.kehadiranTepatWaktuFg }]}>
                {ringkasan.tepatWaktu}
              </Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>
                {t('asprak.statOnTime')}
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
              <Text style={[styles.statVal, { color: themeColors.kehadiranTerlambatFg }]}>
                {ringkasan.terlambat}
              </Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>
                {t('asprak.statLate')}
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
              <Text style={[styles.statVal, { color: themeColors.textPrimary }]}>
                {ringkasan.izin}
              </Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>
                {t('asprak.statExcused')}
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
              <Text style={[styles.statVal, { color: themeColors.textPrimary }]}>
                {ringkasan.belumHadir}
              </Text>
              <Text style={[styles.statLbl, { color: themeColors.textMuted }]}>
                {t('asprak.statAbsent')}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.searchBox,
              {
                borderColor: themeColors.border,
                backgroundColor: themeColors.background,
              },
            ]}
          >
            <Search size={16} color={themeColors.textMuted} />
            <TextInput
              value={cari}
              onChangeText={(txt) => {
                setCari(txt);
                setHalaman(0);
              }}
              placeholder={t('asprak.participantSearchPlaceholder')}
              placeholderTextColor={themeColors.textMuted}
              style={[styles.searchInput, { color: themeColors.textPrimary }]}
            />
          </View>

          {barisPraktikan.length === 0 ? (
            <Text
              style={[
                styles.emptyText,
                {
                  borderTopColor: themeColors.border,
                  color: themeColors.textMuted,
                },
              ]}
            >
              {t('asprak.emptyPresentList')}
            </Text>
          ) : hasilCari.length === 0 ? (
            <Text
              style={[
                styles.emptyText,
                {
                  borderTopColor: themeColors.border,
                  color: themeColors.textMuted,
                },
              ]}
            >
              {t('asprak.participantSearchEmpty')}
            </Text>
          ) : (
            <>
              <View style={styles.attendeeList}>
                {barisTampil.map((b) => (
                  <View
                    key={b.key}
                    style={[
                      styles.attendeeRow,
                      { borderTopColor: themeColors.border },
                    ]}
                  >
                    <View style={styles.attendeeInfo}>
                      <Text
                        style={[
                          styles.attendeeName,
                          { color: themeColors.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {b.nama}
                      </Text>
                      <Text
                        style={[
                          styles.attendeeMeta,
                          { color: themeColors.textMuted },
                        ]}
                      >
                        {b.nim}
                        {b.kind === 'hadir' && b.waktu
                          ? ` · ${titikJam(formatJam(b.waktu))}`
                          : ''}
                        {b.kind === 'hadir' && b.jarak !== undefined
                          ? ` · ${formatJarak(b.jarak)}`
                          : ''}
                      </Text>
                    </View>
                    {b.kind === 'hadir' ? (
                      <BadgeKehadiran
                        status={b.statusKehadiran}
                        menit={b.menitTerlambat}
                      />
                    ) : b.kind === 'izin' ? (
                      <StatusBadge status={b.statusIzin ?? 'MENUNGGU'} />
                    ) : (
                      <StatusBadge
                        status={
                          status === 'SELESAI' ? 'ALPHA' : 'BELUM_HADIR'
                        }
                      />
                    )}
                  </View>
                ))}
              </View>

              {hasilCari.length > PER_HALAMAN ? (
                <View style={styles.pagination}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('asprak.participantPrevAria')}
                    disabled={halamanAman === 0}
                    onPress={() => setHalaman(Math.max(0, halamanAman - 1))}
                    style={[
                      styles.pageBtn,
                      { borderColor: themeColors.border },
                      halamanAman === 0 && styles.pageBtnDisabled,
                    ]}
                  >
                    <ChevronLeft size={16} color={themeColors.textPrimary} />
                  </Pressable>
                  <Text
                    style={[
                      styles.pageText,
                      { color: themeColors.textSecondary },
                    ]}
                  >
                    {t('asprak.participantPageRange', {
                      dari: halamanAman * PER_HALAMAN + 1,
                      sampai: Math.min(
                        (halamanAman + 1) * PER_HALAMAN,
                        hasilCari.length,
                      ),
                      total: hasilCari.length,
                    })}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('asprak.participantNextAria')}
                    disabled={halamanAman >= totalHalaman - 1}
                    onPress={() =>
                      setHalaman(
                        Math.min(totalHalaman - 1, halamanAman + 1),
                      )
                    }
                    style={[
                      styles.pageBtn,
                      { borderColor: themeColors.border },
                      halamanAman >= totalHalaman - 1 &&
                        styles.pageBtnDisabled,
                    ]}
                  >
                    <ChevronRight size={16} color={themeColors.textPrimary} />
                  </Pressable>
                </View>
              ) : null}
            </>
          )}
        </View>

        {/* Panel Izin & AI */}
        <IzinPanel sesiId={s.id} />
      </ScrollView>

      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  topHeader: {
    minHeight: 68,
    paddingHorizontal: layout.screenPadding,
    paddingVertical: spacing.s2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s3,
    borderBottomWidth: 1,
    zIndex: 10,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  headerKicker: {
    ...type.micro,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  headerTitle: {
    ...type.h3,
    marginTop: 2,
  },
  headerSpacer: {
    width: 44,
  },
  centerPad: {
    justifyContent: 'center',
    padding: layout.screenPadding,
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s4,
    paddingBottom: spacing.s8,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: spacing.s4,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: spacing.s2,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s2,
  },
  kicker: {
    ...type.micro,
    letterSpacing: 1.1,
  },
  title: {
    ...type.h1,
  },
  topic: {
    ...type.body,
  },
  metaList: {
    marginTop: spacing.s2,
    paddingTop: spacing.s3,
    borderTopWidth: 1,
    gap: spacing.s2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s2,
  },
  metaText: {
    ...type.caption,
  },
  desc: {
    ...type.caption,
    lineHeight: 18,
    marginTop: spacing.s1,
  },
  primaryActions: {
    marginTop: spacing.s3,
    gap: spacing.s2,
  },
  actionHint: {
    ...type.micro,
    textAlign: 'center',
  },
  panel: {
    marginTop: spacing.s4,
    padding: spacing.s4,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  panelTitle: {
    ...type.bodyStrong,
    fontFamily: fontFamily.bold,
    marginTop: 2,
    marginBottom: spacing.s3,
  },
  statGrid: {
    flexDirection: 'row',
    gap: spacing.s2,
    marginBottom: spacing.s3,
  },
  statBox: {
    flex: 1,
    paddingVertical: spacing.s2 + 2,
    paddingHorizontal: spacing.s2,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    fontSize: 16,
    fontFamily: fontFamily.extrabold,
  },
  statLbl: {
    fontSize: 10,
    fontFamily: fontFamily.medium,
    textAlign: 'center',
  },
  emptyText: {
    borderTopWidth: 1,
    paddingTop: spacing.s3,
    ...type.caption,
  },
  attendeeList: {
    marginTop: spacing.s1,
  },
  attendeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.s2,
    borderTopWidth: 1,
    paddingVertical: spacing.s2 + 2,
  },
  attendeeInfo: {
    flex: 1,
  },
  attendeeName: {
    ...type.caption,
    fontFamily: fontFamily.bold,
  },
  attendeeMeta: {
    fontSize: 10,
    fontFamily: fontFamily.medium,
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s2,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: spacing.s3,
    marginBottom: spacing.s2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    paddingVertical: 10,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s3,
    marginTop: spacing.s3,
  },
  pageBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageBtnDisabled: {
    opacity: 0.35,
  },
  pageText: {
    ...type.caption,
    fontFamily: fontFamily.semibold,
  },
});
