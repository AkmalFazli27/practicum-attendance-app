import type { Keanggotaan, Sesi } from '@/data/dummy';

/** Id kelas tempat praktikan terdaftar (keanggotaanLab.labId = id kelas sejak refactor #129). */
export function kelasIdPraktikan(
  keanggotaan: Keanggotaan[],
  uid?: string,
): Set<string> {
  return new Set(
    keanggotaan
      .filter((k) => k.uid === uid && k.peran === 'praktikan')
      .map((k) => k.labId),
  );
}

/** Sesi milik praktikan = sesi dari kelas yang ia ikuti. */
export function sesiMilikPraktikan(
  s: Sesi,
  kelasIds: Set<string>,
  kelasLama?: string,
): boolean {
  if (s.kelasId) return kelasIds.has(s.kelasId);
  // Sesi lama tanpa kelasId (data dummy): cocokkan nama kelas seperti sebelumnya.
  const lama = (kelasLama ?? '').trim().toUpperCase();
  return !lama || s.kelas.trim().toUpperCase() === lama;
}