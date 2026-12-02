import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { totalPesertaSesi } from '@/components/asisten/ringkasanPresensi';
import { SinkronGuard } from '@/components/asisten/SyncState';
import { useAksiSesi } from '@/components/asisten/useAksiSesi';
import { useSesiAsprak, urutkanSesiAsisten } from '@/components/asisten/useSesiAsprak';
import { useStatusSesi } from '@/components/asisten/useStatusSesi';
import { EmptyState, FilterChip, SessionCard, Tombol } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useSession } from '@/context/SessionContext';
import type { Sesi } from '@/data/dummy';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { colors, layout, spacing, type } from '@/theme/tokens';

/** Kunci filter memakai id, dengan fallback nama untuk data lama tanpa id. */
const kunciLab = (s: Sesi) => s.labId || s.lab;
const kunciMatkul = (s: Sesi) => s.mataKuliahId || s.namaPraktikum;

export default function SesiAsistenScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const {
    currentUser,
    users,
    keanggotaanLab,
    getKehadiranSesi,
    getIzinSesi,
    retrySync,
    mataKuliahList,
  } = useSession();
  const { sesiSaya } = useSesiAsprak();
  const { themeColors } = usePreferences();
  const { mulai, sheet } = useAksiSesi();
  const { statusEfektif, aksiUtama } = useStatusSesi();
  const { refreshing, onRefresh } = usePullToRefresh(retrySync);

  // Urutkan ulang tiap render agar transisi status (mis. sesi baru berakhir)
  // langsung memindahkan kartu ke bagian bawah tanpa menunggu data berubah.
  const sesiUrut = [...sesiSaya].sort(urutkanSesiAsisten);

  // Filter berjenjang: lab dulu, lalu mata kuliah di dalam lab tersebut.
  // `null` berarti "semua". Kunci memakai id, dengan fallback nama untuk data lama.
  const [labFilter, setLabFilter] = useState<string | null>(null);
  const [matkulFilter, setMatkulFilter] = useState<string | null>(null);

  const opsiLab = (() => {
    const peta = new Map<string, string>();
    sesiUrut.forEach((s) => {
      const kunci = kunciLab(s);
      if (kunci && !peta.has(kunci)) peta.set(kunci, s.lab || kunci);
    });
    return Array.from(peta, ([id, nama]) => ({ id, nama })).sort((a, b) =>
      a.nama.localeCompare(b.nama),
    );
  })();

  const sesiPerLab = labFilter
    ? sesiUrut.filter((s) => kunciLab(s) === labFilter)
    : sesiUrut;

  const opsiMatkul = (() => {
    const namaPerId = new Map(mataKuliahList.map((m) => [m.id, m.nama]));
    const peta = new Map<string, string>();
    sesiPerLab.forEach((s) => {
      const kunci = kunciMatkul(s);
      if (kunci && !peta.has(kunci)) {
        peta.set(kunci, namaPerId.get(kunci) ?? s.namaPraktikum ?? kunci);
      }
    });
    return Array.from(peta, ([id, nama]) => ({ id, nama })).sort((a, b) =>
      a.nama.localeCompare(b.nama),
    );
  })();

  const sesiTampil = matkulFilter
    ? sesiPerLab.filter((s) => kunciMatkul(s) === matkulFilter)
    : sesiPerLab;

  // Baris mata kuliah muncul setelah lab dipilih (filter berjenjang) atau bila
  // memang ada lebih dari satu mata kuliah pada sesi yang dikelola.
  const tampilkanFilterMatkul =
    opsiMatkul.length > 0 && (labFilter !== null || opsiMatkul.length > 1);

  const pilihLab = (id: string | null) => {
    setLabFilter(id);
    if (!id || !matkulFilter) return;
    // Mata kuliah yang sedang dipilih mungkin tidak ada di lab baru: kembali ke "semua".
    const masihAda = sesiSaya.some(
      (s) => kunciLab(s) === id && kunciMatkul(s) === matkulFilter,
    );
    if (!masihAda) setMatkulFilter(null);
  };

  if (!currentUser) return null;

  const bukaDetail = (id: string) =>
    router.push({ pathname: '/(asisten)/sesi/[id]', params: { id } } as any);

  return (
    <View style={[styles.root, { backgroundColor: themeColors.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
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
        <View style={styles.pageTitle}>
          <Text style={[styles.kicker, { color: themeColors.textMuted }]}>
            {t('asprak.manageKicker')}
          </Text>
          <Text style={[styles.h1, { color: themeColors.textPrimary }]}>
            {t('asprak.sessionsTitle')}
          </Text>
          <Text style={[styles.sub, { color: themeColors.textSecondary }]}>
            {t('asprak.sessionsSubMonitor')}
          </Text>
        </View>

        <SinkronGuard adaData={sesiSaya.length > 0}>
          {sesiSaya.length === 0 ? (
            <EmptyState
              judul={t('asprak.emptySessionsTitle')}
              pesan={t('asprak.emptySessionsBodyAslab')}
            />
          ) : (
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
                    onPress={() => pilihLab(null)}
                  />
                  {opsiLab.map((lab) => (
                    <FilterChip
                      key={lab.id}
                      label={lab.nama}
                      aktif={labFilter === lab.id}
                      onPress={() => pilihLab(lab.id)}
                    />
                  ))}
                </ScrollView>

                {tampilkanFilterMatkul && (
                  <>
                    <Text
                      style={[
                        styles.filterLabel,
                        styles.filterLabelSpaced,
                        { color: themeColors.textMuted },
                      ]}
                    >
                      {t('asprak.filterMatkulLabel')}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chipRow}
                    >
                      <FilterChip
                        label={t('asprak.filterAllMatkul')}
                        aktif={matkulFilter === null}
                        onPress={() => setMatkulFilter(null)}
                      />
                      {opsiMatkul.map((matkul) => (
                        <FilterChip
                          key={matkul.id}
                          label={matkul.nama}
                          aktif={matkulFilter === matkul.id}
                          onPress={() => setMatkulFilter(matkul.id)}
                        />
                      ))}
                    </ScrollView>
                  </>
                )}
              </View>

              {sesiTampil.length === 0 ? (
                <EmptyState
                  judul={t('asprak.emptyFilterTitle')}
                  pesan={t('asprak.emptyFilterBody')}
                />
              ) : (
                <View style={styles.list}>
                  {sesiTampil.map((s) => {
                    const hadir = getKehadiranSesi(s.id).length;
                    const pendingIzin = getIzinSesi(s.id).filter(
                      (iz) => iz.status === 'MENUNGGU',
                    ).length;

                    const aksi = aksiUtama(s);

                    return (
                      <View key={s.id} style={styles.cardGroup}>
                        <SessionCard
                          session={{ ...s, status: statusEfektif(s) }}
                          assistant
                          attendance={hadir}
                          attendanceTotal={totalPesertaSesi(s, users, keanggotaanLab)}
                          pendingIzinCount={pendingIzin}
                          onPress={() => bukaDetail(s.id)}
                        />
                        <View style={styles.quickActions}>
                          {aksi.jenis === 'buka' && !aksi.aktif && (
                            <Text style={styles.hint}>{aksi.keterangan}</Text>
                          )}
                          {aksi.jenis === 'buka' && (
                            <Tombol
                              variant="sekunder"
                              style={styles.smallBtn}
                              disabled={!aksi.aktif}
                              onPress={() => mulai(s.id, 'buka')}
                            >
                              {t('asprak.openBtn')}
                            </Tombol>
                          )}
                          {aksi.jenis === 'tutup' && (
                            <Tombol
                              variant="danger"
                              style={styles.smallBtn}
                              onPress={() => mulai(s.id, 'tutup')}
                            >
                              {t('asprak.closeBtn')}
                            </Tombol>
                          )}
                          <Tombol
                            variant="sekunder"
                            style={styles.smallBtn}
                            onPress={() => bukaDetail(s.id)}
                          >
                            {t('asprak.detailBtn')}
                          </Tombol>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </SinkronGuard>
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
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.s5,
    paddingBottom: layout.tabContentBottomPadding,
    gap: spacing.s5,
  },
  pageTitle: {
    gap: 2,
  },
  kicker: {
    ...type.micro,
    color: colors.textMuted,
    letterSpacing: 1.15,
    marginBottom: 6,
  },
  h1: {
    ...type.h1,
    color: colors.textPrimary,
  },
  sub: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 6,
  },
  list: {
    gap: spacing.s4,
  },
  filterBlock: {
    gap: spacing.s2,
  },
  filterLabel: {
    ...type.micro,
    letterSpacing: 1.05,
  },
  filterLabelSpaced: {
    marginTop: spacing.s2,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s2,
    paddingRight: spacing.s4,
  },
  cardGroup: {
    gap: spacing.s2,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.s2,
  },
  hint: {
    ...type.micro,
    color: colors.textMuted,
    flex: 1,
    alignSelf: 'center',
  },
  smallBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.s4,
  },
});