import { GRACE_DEFAULT_MENIT } from '@/data/dummy';
import type { HasilAksi, AlasanTolak, Koordinat, Lab, Sesi, User } from '@/data/dummy';
import { hitungJarak, koordinatValid } from '@/utils/geo';
import { sudahLewat, sudahMulai, waktuMulaiMs } from '@/utils/statusSesi';

type Input = {
  sesi: Sesi | null;
  lab: Lab | null;
  user: User | null;
  koordinat: Koordinat | null;
  sudahHadir: boolean;
  sudahIzin: boolean;
  anggotaKelas?: boolean;
  now?: number;
};

const tolak = (alasan: AlasanTolak): HasilAksi => ({ ok: false, alasan });

export function evaluasiPresensi({
  sesi,
  lab,
  user,
  koordinat,
  sudahHadir,
  sudahIzin,
  anggotaKelas,
  now = Date.now(),
}: Input): HasilAksi {
  if (!user || user.peran !== 'praktikan') return tolak('TIDAK_BERHAK');
  if (!sesi) return tolak('SESI_TIDAK_DIBUKA');
  if (sesi.kelasId) {
    // Sprint 4: hak presensi ditentukan oleh keanggotaan kelas, bukan nama kelas.
    if (anggotaKelas !== true) return tolak('TIDAK_BERHAK');
  } else if (
    user.kelas &&
    sesi.kelas.trim().toUpperCase() !== user.kelas.trim().toUpperCase()
  ) {
    // Sesi lama tanpa kelasId (data dummy).
    return tolak('TIDAK_BERHAK');
  }
  if (sudahHadir) return tolak('SUDAH_PRESENSI');
  if (sudahIzin) return tolak('SUDAH_IZIN');
  if (sesi.status === 'SELESAI') return tolak('SESI_SUDAH_DITUTUP');
  if (sudahLewat(sesi, now)) return tolak('WAKTU_HABIS');
  if (!sudahMulai(sesi, now)) return tolak('BELUM_WAKTUNYA');
  if (sesi.status !== 'DIBUKA') return tolak('SESI_TIDAK_DIBUKA');
  if (!sesi.labId || !lab) return tolak('LAB_BELUM_DIATUR');
  if (!koordinat || !koordinatValid(koordinat)) return tolak('KOORDINAT_TIDAK_ADA');
  const jarak = Math.round(hitungJarak(koordinat, lab));
  if (jarak > lab.radius) return tolak('LUAR_RADIUS');
  return { ok: true, jarak };
}

export type HasilKeterlambatan = {
  statusKehadiran: 'TEPAT_WAKTU' | 'TERLAMBAT';
  menitTerlambat: number;
  /** 0 berarti tidak ada tagihan */
  nominal: number;
};

/**
 * Keterlambatan dihitung dari selisih waktu hadir dengan waktu sesi DIBUKA
 * oleh asprak (`dibukaPada`), bukan dari jam jadwal. Praktikan diberi grace
 * 15 menit (atau sesuai konfigurasi) sejak QR dibuka. Sesi lama yang belum
 * punya `dibukaPada` memakai `jamMulai` sebagai fallback agar data lama tetap
 * konsisten. Nominal disalin ke sesi (Sprint 4) agar tidak bergantung pada lab.
 */
export function hitungKeterlambatan(
  sesi: Sesi,
  lab: Lab | null,
  now: number = Date.now(),
): HasilKeterlambatan {
  // Sprint 4: grace dan denda disalin ke sesi dari mata kuliah; lab (lama) hanya fallback.
  const grace = sesi.graceMenit ?? lab?.graceMenit ?? GRACE_DEFAULT_MENIT;
  const acuanMulai =
    typeof sesi.dibukaPada === 'number' ? sesi.dibukaPada : waktuMulaiMs(sesi);
  const menit = Math.max(0, Math.floor((now - acuanMulai) / 60000));
  if (menit <= grace) {
    return { statusKehadiran: 'TEPAT_WAKTU', menitTerlambat: 0, nominal: 0 };
  }
  const denda = Math.round(sesi.dendaNominal ?? lab?.dendaNominal ?? 0);
  return {
    statusKehadiran: 'TERLAMBAT',
    menitTerlambat: menit,
    nominal: denda > 0 ? denda : 0,
  };
}