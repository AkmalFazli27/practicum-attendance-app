import type { Izin, Kehadiran, Keanggotaan, Sesi, User } from '@/data/dummy';

export type RingkasanPresensi = {
  tepatWaktu: number;
  terlambat: number;
  izin: number;
  belumHadir: number;
};

const norm = (k?: string) => (k ?? '').trim().toUpperCase();

export function idPraktikanSesi(
  s: Sesi,
  users: User[],
  keanggotaanLab: Keanggotaan[],
): string[] {
  const praktikan = keanggotaanLab.filter((k) => k.peran === 'praktikan');

  // Skema baru: keanggotaan kelas dipetakan dengan labId = kelasId.
  const dariKelasId = s.kelasId
    ? praktikan.filter((k) => k.labId === s.kelasId)
    : [];
  if (dariKelasId.length > 0) return dariKelasId.map((k) => k.uid);

  // Fallback: cocokkan nama kelas pada profil praktikan.
  const namaKelas = norm(s.kelas);
  const dariNamaKelas = namaKelas
    ? users
        .filter(
          (u) => u.peran === 'praktikan' && norm(u.kelas) === namaKelas,
        )
        .map((u) => u.id)
    : [];
  if (dariNamaKelas.length > 0) return dariNamaKelas;

  // Skema lama / data dummy: keanggotaan per lab.
  return praktikan
    .filter((k) => k.labId === s.labId)
    .map((k) => k.uid);
}

/**
 * Jumlah peserta praktikan terdaftar pada sesi (dipakai untuk tampilan hadir/total).
 * Untuk sesi kelas nyata (`kelasId` terisi), menghitung praktikan terdaftar di kelas tsb
 * agar tidak menampilkan kuota kapasitas default ruangan (40).
 */
export function totalPesertaSesi(
  s: Sesi,
  users: User[],
  keanggotaanLab: Keanggotaan[],
): number {
  if (s.kelasId) {
    return keanggotaanLab.filter(
      (k) => k.labId === s.kelasId && k.peran === 'praktikan',
    ).length;
  }
  const terdaftar = idPraktikanSesi(s, users, keanggotaanLab).length;
  return terdaftar > 0 ? terdaftar : (s.kapasitas ?? 32);
}

export function hitungPresensiSesi(input: {
  sesi: Sesi;
  kehadiran: Kehadiran[];
  izin: Izin[];
  users: User[];
  keanggotaanLab: Keanggotaan[];
}): RingkasanPresensi {
  const { sesi, kehadiran, izin, users, keanggotaanLab } = input;
  const hadir = kehadiran.filter((k) => k.sesiId === sesi.id);
  // Status dibaca dari Firestore, tidak dihitung ulang. Data lama tanpa status dianggap tepat waktu.
  const terlambat = hadir.filter((k) => k.statusKehadiran === 'TERLAMBAT').length;
  const izinAktif = izin.filter((i) => i.sesiId === sesi.id && i.status !== 'DITOLAK');

  const sudahAda = new Set<string>([
    ...hadir.map((k) => k.praktikanId),
    ...izinAktif.map((i) => i.praktikanId),
  ]);
  const belumHadir = idPraktikanSesi(sesi, users, keanggotaanLab).filter(
    (id) => !sudahAda.has(id),
  ).length;

  return {
    tepatWaktu: hadir.length - terlambat,
    terlambat,
    izin: izinAktif.length,
    belumHadir,
  };
}