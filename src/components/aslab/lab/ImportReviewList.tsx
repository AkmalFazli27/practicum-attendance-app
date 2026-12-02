import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Trash2,
  UserX,
  X,
} from 'lucide-react-native';

import { EmptyState, Tombol } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import type { HasilBulk } from '@/data/dummy';
import {
  fontFamily,
  radius,
  spacing,
  type,
  type ThemeColors,
} from '@/theme/tokens';
import { useLabI18n } from './i18nLab';
import type { StatusBarisReview } from './validasiManajemenLab';

const BARIS_PER_HALAMAN = 5;

export interface FieldDefinisiReview<K extends string = string> {
  key: K;
  label: string;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'email-address';
}

export interface ItemReviewTampil<K extends string = string> {
  id: string;
  nomorBaris: number;
  diterima: boolean;
  status: StatusBarisReview;
  judulUtama: string;
  subjudul?: string;
  pesanMasalah?: string;
  nilaiField: Record<K, string>;
}

export interface ImportReviewListProps<K extends string = string> {
  items: ItemReviewTampil<K>[];
  fields: FieldDefinisiReview<K>[];
  onToggleTerima: (id: string) => void;
  onTerimaSemuaValid: () => void;
  onTolakSemua: () => void;
  onUbahField: (id: string, key: K, nilai: string) => void;
  onHapusBaris?: (id: string) => void;
  onSimpan: () => void;
  menyimpan?: boolean;
  hasilSimpan?: HasilBulk | null;
}

/**
 * Daftar review baris CSV ringkas & terpaginasi (5 baris/halaman) untuk Bulk Insert.
 * Menampilkan Nama + NIM/info singkat + kontrol CRUD per baris (Terima/Tolak, Edit inline, Hapus).
 * Hanya baris yang diterima DAN berstatus Valid yang akan diproses saat Simpan.
 */
export function ImportReviewList<K extends string = string>({
  items,
  fields,
  onToggleTerima,
  onTerimaSemuaValid,
  onTolakSemua,
  onUbahField,
  onHapusBaris,
  onSimpan,
  menyimpan = false,
  hasilSimpan = null,
}: ImportReviewListProps<K>) {
  const { themeColors } = usePreferences();
  const { t } = useLabI18n();
  const styles = useMemo(() => buatGaya(themeColors), [themeColors]);
  const [sedangDieditId, setSedangDieditId] = useState<string | null>(null);
  const [halaman, setHalaman] = useState(0);

  const ringkasan = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let duplikat = 0;
    let belumTerdaftar = 0;
    let diterimaValid = 0;
    for (const item of items) {
      if (item.status === 'valid') {
        valid += 1;
        if (item.diterima) diterimaValid += 1;
      } else if (item.status === 'invalid') {
        invalid += 1;
      } else if (item.status === 'duplikat') {
        duplikat += 1;
      } else if (item.status === 'belum-terdaftar') {
        belumTerdaftar += 1;
      }
    }
    return {
      total: items.length,
      valid,
      invalid,
      duplikat,
      belumTerdaftar,
      diterimaValid,
    };
  }, [items]);

  const totalHalaman = Math.max(1, Math.ceil(items.length / BARIS_PER_HALAMAN));
  const idxHalaman = Math.min(halaman, totalHalaman - 1);
  const itemsHalaman = useMemo(
    () =>
      items.slice(
        idxHalaman * BARIS_PER_HALAMAN,
        (idxHalaman + 1) * BARIS_PER_HALAMAN,
      ),
    [items, idxHalaman],
  );

  if (items.length === 0) {
    return (
      <EmptyState
        judul={t('reviewEmptyTitle')}
        pesan={t('reviewEmptyDesc')}
      />
    );
  }

  const getStatusBadge = (status: StatusBarisReview) => {
    switch (status) {
      case 'valid':
        return {
          label: t('badgeValid'),
          bg: themeColors.sesiDibukaBg,
          fg: themeColors.sesiDibukaFg,
          Icon: CheckCircle2,
        };
      case 'duplikat':
        return {
          label: t('badgeDuplicate'),
          bg: themeColors.gpsOffBg,
          fg: themeColors.gpsOffFg,
          Icon: Copy,
        };
      case 'belum-terdaftar':
        return {
          label: t('badgeUnregistered'),
          bg: themeColors.izinBg,
          fg: themeColors.izinFg,
          Icon: UserX,
        };
      case 'invalid':
      default:
        return {
          label: t('badgeInvalid'),
          bg: themeColors.errorBg,
          fg: themeColors.errorFg,
          Icon: AlertTriangle,
        };
    }
  };

  return (
    <View style={styles.container}>
      {/* Ringkasan Ringkas + Aksi Cepat */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryChipWrap}>
          <View
            style={[
              styles.summaryChip,
              { backgroundColor: themeColors.surfaceMuted },
            ]}
          >
            <Text
              style={[styles.summaryChipText, { color: themeColors.textPrimary }]}
            >
              {t('sumTotal', { count: ringkasan.total })}
            </Text>
          </View>
          <View
            style={[
              styles.summaryChip,
              { backgroundColor: themeColors.sesiDibukaBg },
            ]}
          >
            <Text
              style={[
                styles.summaryChipText,
                { color: themeColors.sesiDibukaFg },
              ]}
            >
              {t('sumValid', { count: ringkasan.valid })}
            </Text>
          </View>
          {ringkasan.invalid > 0 ? (
            <View
              style={[
                styles.summaryChip,
                { backgroundColor: themeColors.errorBg },
              ]}
            >
              <Text
                style={[styles.summaryChipText, { color: themeColors.errorFg }]}
              >
                {t('sumInvalid', { count: ringkasan.invalid })}
              </Text>
            </View>
          ) : null}
          {ringkasan.duplikat > 0 ? (
            <View
              style={[
                styles.summaryChip,
                { backgroundColor: themeColors.gpsOffBg },
              ]}
            >
              <Text
                style={[
                  styles.summaryChipText,
                  { color: themeColors.gpsOffFg },
                ]}
              >
                {t('sumDuplicate', { count: ringkasan.duplikat })}
              </Text>
            </View>
          ) : null}
          {ringkasan.belumTerdaftar > 0 ? (
            <View
              style={[
                styles.summaryChip,
                { backgroundColor: themeColors.izinBg },
              ]}
            >
              <Text
                style={[styles.summaryChipText, { color: themeColors.izinFg }]}
              >
                {t('sumUnregistered', { count: ringkasan.belumTerdaftar })}
              </Text>
            </View>
          ) : null}
          <View
            style={[
              styles.summaryChip,
              { backgroundColor: themeColors.primarySoft },
            ]}
          >
            <Text
              style={[styles.summaryChipText, { color: themeColors.textPrimary }]}
            >
              {t('sumAccepted', { count: ringkasan.diterimaValid })}
            </Text>
          </View>
        </View>

        <View style={styles.bulkQuickRow}>
          <Pressable
            accessibilityRole="button"
            disabled={menyimpan || ringkasan.valid === 0}
            onPress={onTerimaSemuaValid}
            style={({ pressed }) => [
              styles.smallBtn,
              pressed && styles.smallBtnPressed,
              (menyimpan || ringkasan.valid === 0) && styles.smallBtnDisabled,
            ]}
          >
            <Check size={13} color={themeColors.textPrimary} />
            <Text style={styles.smallBtnText}>{t('acceptAllValid')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={menyimpan}
            onPress={onTolakSemua}
            style={({ pressed }) => [
              styles.smallBtn,
              pressed && styles.smallBtnPressed,
              menyimpan && styles.smallBtnDisabled,
            ]}
          >
            <X size={13} color={themeColors.textSecondary} />
            <Text style={styles.smallBtnText}>{t('rejectAll')}</Text>
          </Pressable>
        </View>

        {ringkasan.belumTerdaftar > 0 || ringkasan.duplikat > 0 ? (
          <Text style={styles.noteText}>{t('unregisteredNote')}</Text>
        ) : null}
      </View>

      {/* Hasil Simpan per Baris */}
      {hasilSimpan ? (
        <View
          style={[
            styles.resultCard,
            {
              borderColor:
                hasilSimpan.gagal.length > 0
                  ? themeColors.gpsOffBorder
                  : themeColors.radiusInsideBorder,
              backgroundColor:
                hasilSimpan.gagal.length > 0
                  ? themeColors.gpsOffBg
                  : themeColors.radiusInsideBg,
            },
          ]}
        >
          <Text
            style={[
              styles.resultTitle,
              {
                color:
                  hasilSimpan.gagal.length > 0
                    ? themeColors.gpsOffFg
                    : themeColors.radiusInsideFg,
              },
            ]}
          >
            {t('resultTitle')}
          </Text>
          <Text style={styles.resultSuccess}>
            {t('resultSuccessCount', { count: hasilSimpan.berhasil })}
          </Text>
          {hasilSimpan.gagal.length > 0 ? (
            <View style={styles.failList}>
              <Text style={styles.resultFailHeader}>
                {t('resultFailCount', { count: hasilSimpan.gagal.length })}
              </Text>
              {hasilSimpan.gagal.map((g, idx) => (
                <Text key={`${g.baris}-${idx}`} style={styles.resultFailItem}>
                  • {t('resultRowReason', { baris: g.baris, alasan: g.alasan })}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Tabel Review Ringkas (5 Baris per Halaman) */}
      <View style={styles.tableBox}>
        <View style={styles.tableHeader}>
          <Text style={styles.tableHeaderText}>
            # · {t('sumTotal', { count: items.length })}
          </Text>
          <Text style={styles.tableHeaderText}>CRUD</Text>
        </View>

        {itemsHalaman.map((item) => {
          const badge = getStatusBadge(item.status);
          const BadgeIcon = badge.Icon;
          const sedangEdit = sedangDieditId === item.id;
          const bisaDiterima = item.status === 'valid';
          const aktifDiterima = item.diterima && bisaDiterima;
          const nimSingkat =
            (item.nilaiField as Record<string, string>).nim?.trim() ||
            item.subjudul?.split('·')[0]?.trim() ||
            '';

          return (
            <View
              key={item.id}
              style={[
                styles.compactRowWrap,
                aktifDiterima && styles.compactRowAccepted,
                !aktifDiterima && styles.compactRowMuted,
              ]}
            >
              <View style={styles.compactRow}>
                {/* Kiri: Status + Nama + NIM */}
                <View style={styles.compactInfo}>
                  <View style={styles.compactTitleLine}>
                    <Text style={styles.compactRowNum}>#{item.nomorBaris}</Text>
                    <Text style={styles.compactTitle} numberOfLines={1}>
                      {item.judulUtama || '—'}
                    </Text>
                  </View>
                  <View style={styles.compactSubLine}>
                    {nimSingkat ? (
                      <Text style={styles.compactNim} numberOfLines={1}>
                        {nimSingkat}
                      </Text>
                    ) : null}
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: badge.bg },
                      ]}
                    >
                      <BadgeIcon size={10} color={badge.fg} />
                      <Text
                        style={[styles.miniBadgeText, { color: badge.fg }]}
                        numberOfLines={1}
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>
                  {item.pesanMasalah && item.status !== 'valid' ? (
                    <Text style={styles.compactProblem} numberOfLines={2}>
                      {item.pesanMasalah}
                    </Text>
                  ) : null}
                </View>

                {/* Kanan: Tombol CRUD ringkas (Terima/Tolak, Edit, Hapus) */}
                <View style={styles.crudGroup}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      aktifDiterima ? t('rejectRow') : t('acceptRow')
                    }
                    disabled={!bisaDiterima || menyimpan}
                    onPress={() => onToggleTerima(item.id)}
                    style={({ pressed }) => [
                      styles.iconActionBtn,
                      aktifDiterima
                        ? styles.iconActionAccept
                        : styles.iconActionReject,
                      (!bisaDiterima || menyimpan) && styles.smallBtnDisabled,
                      pressed && styles.smallBtnPressed,
                    ]}
                  >
                    {aktifDiterima ? (
                      <Check size={14} color={themeColors.onPrimary} strokeWidth={2.75} />
                    ) : (
                      <X size={14} color={themeColors.textSecondary} />
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={sedangEdit ? t('doneEditRow') : t('editRow')}
                    disabled={menyimpan}
                    onPress={() =>
                      setSedangDieditId(sedangEdit ? null : item.id)
                    }
                    style={({ pressed }) => [
                      styles.iconActionBtn,
                      sedangEdit && styles.iconActionEditActive,
                      pressed && styles.smallBtnPressed,
                    ]}
                  >
                    <Edit3
                      size={13}
                      color={
                        sedangEdit
                          ? themeColors.onPrimary
                          : themeColors.textPrimary
                      }
                    />
                  </Pressable>

                  {onHapusBaris ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Hapus baris"
                      disabled={menyimpan}
                      onPress={() => {
                        if (sedangEdit) setSedangDieditId(null);
                        onHapusBaris(item.id);
                      }}
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        styles.iconActionDelete,
                        pressed && styles.smallBtnPressed,
                      ]}
                    >
                      <Trash2 size={13} color={themeColors.errorFg} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* Form Edit Inline (hanya muncul bila ikon Edit ditekan) */}
              {sedangEdit ? (
                <View style={styles.editSection}>
                  {fields.map((f) => (
                    <View key={f.key} style={styles.editFieldGroup}>
                      <Text style={styles.editLabel}>{f.label}</Text>
                      <TextInput
                        value={item.nilaiField[f.key] ?? ''}
                        onChangeText={(txt) => onUbahField(item.id, f.key, txt)}
                        placeholder={f.placeholder}
                        placeholderTextColor={themeColors.textMuted}
                        keyboardType={f.keyboardType ?? 'default'}
                        autoCapitalize={
                          f.keyboardType === 'email-address'
                            ? 'none'
                            : 'sentences'
                        }
                        editable={!menyimpan}
                        style={styles.editInput}
                      />
                    </View>
                  ))}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSedangDieditId(null)}
                    style={styles.doneEditBtn}
                  >
                    <Text style={styles.doneEditBtnText}>{t('doneEditRow')}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}

        {/* Paginasi Slide per 5 Baris */}
        {totalHalaman > 1 ? (
          <View style={styles.paginasi}>
            <Pressable
              accessibilityRole="button"
              disabled={idxHalaman === 0}
              onPress={() => {
                setSedangDieditId(null);
                setHalaman(Math.max(0, idxHalaman - 1));
              }}
              style={[styles.pageBtn, idxHalaman === 0 && { opacity: 0.35 }]}
            >
              <ChevronLeft size={16} color={themeColors.textPrimary} />
            </Pressable>

            <View style={styles.pageCenter}>
              <Text style={styles.pageText}>
                {idxHalaman * BARIS_PER_HALAMAN + 1}–
                {Math.min(
                  (idxHalaman + 1) * BARIS_PER_HALAMAN,
                  items.length,
                )}{' '}
                / {items.length}
              </Text>
              <Text style={styles.pageSubText}>
                Hal {idxHalaman + 1}/{totalHalaman}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={idxHalaman >= totalHalaman - 1}
              onPress={() => {
                setSedangDieditId(null);
                setHalaman(Math.min(totalHalaman - 1, idxHalaman + 1));
              }}
              style={[
                styles.pageBtn,
                idxHalaman >= totalHalaman - 1 && { opacity: 0.35 },
              ]}
            >
              <ChevronRight size={16} color={themeColors.textPrimary} />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Tombol Simpan Baris Terpilih & Valid */}
      <View style={styles.saveSection}>
        {ringkasan.diterimaValid === 0 ? (
          <Text style={styles.noValidHint}>{t('noValidAcceptedHint')}</Text>
        ) : null}
        <Tombol
          variant="primer"
          loading={menyimpan}
          disabled={ringkasan.diterimaValid === 0 || menyimpan}
          onPress={onSimpan}
        >
          {t('saveAcceptedBtn', { count: ringkasan.diterimaValid })}
        </Tombol>
      </View>
    </View>
  );
}

const buatGaya = (w: ThemeColors) =>
  StyleSheet.create({
    container: {
      gap: spacing.s3,
    },
    summaryCard: {
      padding: spacing.s3,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      gap: spacing.s2,
    },
    summaryChipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    summaryChip: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    summaryChipText: {
      ...type.micro,
      fontFamily: fontFamily.bold,
    },
    bulkQuickRow: {
      flexDirection: 'row',
      gap: spacing.s2,
    },
    smallBtn: {
      flex: 1,
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: spacing.s2,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.background,
    },
    smallBtnPressed: {
      opacity: 0.75,
    },
    smallBtnDisabled: {
      opacity: 0.4,
    },
    smallBtnText: {
      ...type.micro,
      fontFamily: fontFamily.semibold,
      color: w.textPrimary,
    },
    noteText: {
      ...type.micro,
      color: w.textSecondary,
      lineHeight: 16,
    },
    resultCard: {
      padding: spacing.s3,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 4,
    },
    resultTitle: {
      ...type.body,
      fontFamily: fontFamily.bold,
    },
    resultSuccess: {
      ...type.caption,
      color: w.textPrimary,
    },
    failList: {
      marginTop: 4,
      gap: 3,
    },
    resultFailHeader: {
      ...type.micro,
      fontFamily: fontFamily.bold,
      color: w.errorFg,
    },
    resultFailItem: {
      ...type.micro,
      color: w.textSecondary,
    },
    tableBox: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surface,
      overflow: 'hidden',
    },
    tableHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: w.surfaceMuted,
    },
    tableHeaderText: {
      fontSize: 11.5,
      fontFamily: fontFamily.bold,
      color: w.textSecondary,
    },
    compactRowWrap: {
      borderTopWidth: 1,
      borderTopColor: w.border,
      paddingHorizontal: 12,
      paddingVertical: 9,
      gap: 8,
    },
    compactRowAccepted: {
      backgroundColor: w.surface,
    },
    compactRowMuted: {
      backgroundColor: w.background,
    },
    compactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    compactInfo: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    compactTitleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    compactRowNum: {
      fontSize: 11,
      fontFamily: fontFamily.bold,
      color: w.textMuted,
      fontVariant: ['tabular-nums'],
    },
    compactTitle: {
      flex: 1,
      fontSize: 13.5,
      fontFamily: fontFamily.semibold,
      color: w.textPrimary,
    },
    compactSubLine: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    compactNim: {
      fontSize: 11.5,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    miniBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    miniBadgeText: {
      fontSize: 10,
      fontFamily: fontFamily.bold,
    },
    compactProblem: {
      fontSize: 11,
      fontFamily: fontFamily.medium,
      color: w.errorFg,
      lineHeight: 15,
    },
    crudGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 0,
    },
    iconActionBtn: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconActionAccept: {
      backgroundColor: w.primary,
      borderColor: w.primaryPressed,
    },
    iconActionReject: {
      backgroundColor: w.surface,
      borderColor: w.border,
    },
    iconActionEditActive: {
      backgroundColor: w.primary,
      borderColor: w.primaryPressed,
    },
    iconActionDelete: {
      backgroundColor: w.errorBg,
      borderColor: w.dangerBorder,
    },
    editSection: {
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: w.border,
      gap: 8,
    },
    editFieldGroup: {
      gap: 3,
    },
    editLabel: {
      fontSize: 11,
      fontFamily: fontFamily.semibold,
      color: w.textSecondary,
    },
    editInput: {
      height: 38,
      paddingHorizontal: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: w.border,
      backgroundColor: w.surfaceMuted,
      fontSize: 13,
      fontFamily: fontFamily.medium,
      color: w.textPrimary,
    },
    doneEditBtn: {
      alignSelf: 'flex-end',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: w.primarySoft,
    },
    doneEditBtnText: {
      fontSize: 11.5,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
    },
    paginasi: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: w.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: w.surfaceMuted,
    },
    pageBtn: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: w.surface,
      borderWidth: 1,
      borderColor: w.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pageCenter: {
      alignItems: 'center',
    },
    pageText: {
      fontSize: 12,
      fontFamily: fontFamily.bold,
      color: w.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    pageSubText: {
      fontSize: 10.5,
      fontFamily: fontFamily.medium,
      color: w.textSecondary,
    },
    saveSection: {
      gap: 6,
    },
    noValidHint: {
      ...type.micro,
      color: w.textSecondary,
      textAlign: 'center',
    },
  });
