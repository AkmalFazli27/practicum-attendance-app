import { useCallback, useMemo } from 'react';

import { useSession } from '@/context/SessionContext';
import type { Sesi } from '@/data/dummy';
import {
  DEFAULT_DENDA_NOMINAL,
  DEFAULT_GRACE_MENIT,
  DEFAULT_JUMLAH_PERTEMUAN,
  DEFAULT_RADIUS_LAB,
} from './validasiManajemenLab';

/** 0 = Minggu, 1 = Senin, ..., 5 = Jumat, 6 = Sabtu */
export type IndeksHari = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const DAFTAR_HARI_ID: Record<IndeksHari, string> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

export const DAFTAR_HARI_EN: Record<IndeksHari, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

export const HARI_AKTIF_KAMPUS: IndeksHari[] = [1, 2, 3, 4, 5, 6];

const keMenitJam = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/**
 * Cek apakah sesi yang akan disimpan/diubah bentrok dengan sesi lain
 * di tanggal dan ruangan lab yang sama dengan jam yang beririsan.
 * - Tanggal sama + Lab sama + Jam beririsan => bentrok (ditolak).
 * - Tanggal sama + Lab sama + Jam tidak beririsan => boleh.
 * - Tanggal sama + Lab berbeda => boleh.
 * - Tanggal berbeda (selama lab kosong di jam tsb) => boleh.
 */
export function cariBentrokJadwalSesi(
  semuaSesi: Sesi[],
  kandidat: {
    id?: string;
    tanggal: string;
    jamMulai: string;
    jamSelesai: string;
    ruanganLabId: string;
    ruanganLabNama?: string;
  },
): Sesi | null {
  const tgl = kandidat.tanggal.trim();
  const mulai = keMenitJam(kandidat.jamMulai.trim());
  const selesai = keMenitJam(kandidat.jamSelesai.trim());
  const targetLabId = kandidat.ruanganLabId.trim().toLowerCase();
  const targetLabNama = (kandidat.ruanganLabNama ?? '').trim().toLowerCase();

  for (const lain of semuaSesi) {
    if (kandidat.id && lain.id === kandidat.id) continue;
    if (lain.tanggal.trim() !== tgl) continue;

    const lainLabId = (lain.labId ?? '').trim().toLowerCase();
    const lainLabNama = (lain.lab ?? '').trim().toLowerCase();
    const labSama =
      (targetLabId !== '' && lainLabId !== '' && targetLabId === lainLabId) ||
      (targetLabNama !== '' &&
        lainLabNama !== '' &&
        targetLabNama === lainLabNama);
    if (!labSama) continue;

    const lainMulai = keMenitJam(lain.jamMulai);
    const lainSelesai = keMenitJam(lain.jamSelesai);
    if (mulai < lainSelesai && lainMulai < selesai) {
      return lain;
    }
  }
  return null;
}

export function cariBentrokJadwalKelasRutin(
  semuaSesi: Sesi[],
  kandidat: {
    ruanganLabId: string;
    ruanganLabNama?: string;
    hariRutin: IndeksHari;
    jamMulai: string;
    jamSelesai: string;
    tanggalMulai: string;
    jumlahPertemuan: number;
  },
): { tanggal: string; bentrok: Sesi; jumlahBentrok: number } | null {
  let pertama: { tanggal: string; bentrok: Sesi } | null = null;
  let jumlahBentrok = 0;
  for (let i = 0; i < kandidat.jumlahPertemuan; i += 1) {
    const tanggal = hitungTanggalPertemuanRutin(
      kandidat.tanggalMulai,
      kandidat.hariRutin,
      i,
    );
    const bentrok = cariBentrokJadwalSesi(semuaSesi, {
      tanggal,
      jamMulai: kandidat.jamMulai,
      jamSelesai: kandidat.jamSelesai,
      ruanganLabId: kandidat.ruanganLabId,
      ruanganLabNama: kandidat.ruanganLabNama,
    });
    if (bentrok) {
      jumlahBentrok += 1;
      if (!pertama) {
        pertama = { tanggal, bentrok };
      }
    }
  }
  return pertama ? { ...pertama, jumlahBentrok } : null;
}

export interface RuangLabFisik {
  id: string;
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
  radius: number;
}

export interface KonfigurasiMatkul {
  id: string;
  nama: string;
  jumlahPertemuan: number;
  graceMenit: number;
  dendaNominal: number;
}

export interface KelasPraktikumItem {
  id: string;
  mataKuliah: string;
  kodeKelas: string;
  namaKelas: string;
  ruanganLabId: string;
  ruanganLabNama: string;
  alamat: string;
  lat: number;
  lng: number;
  radius: number;
  jumlahPertemuan: number;
  graceMenit: number;
  dendaNominal: number;
  hariRutin: IndeksHari;
  jamMulai: string;
  jamSelesai: string;
  tanggalMulai: string;
  asprakIds: string[];
}

export interface SesiPertemuan extends Sesi {
  kelasId?: string;
  pertemuanKe?: number;
}

export function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Menghitung tanggal pertemuan ke-(indexMinggu + 1) yang jatuh tepat pada hariRutin
 * (misal setiap Jumat = 5) dimulai pada atau setelah tanggalAcuan.
 */
export function hitungTanggalPertemuanRutin(
  tanggalAcuanYmd: string,
  hariRutin: IndeksHari,
  indexMinggu: number,
): string {
  const base = parseYmd(tanggalAcuanYmd);
  const diff = (hariRutin - base.getDay() + 7) % 7;
  const target = new Date(base);
  target.setDate(base.getDate() + diff + indexMinggu * 7);
  return formatYmd(target);
}

export function hariIniYmd(): string {
  return formatYmd(new Date());
}

function bangunDaftarSesiRutin(
  kelas: KelasPraktikumItem,
  asistenId: string,
  existingSesi: SesiPertemuan[],
): SesiPertemuan[] {
  const hasil: SesiPertemuan[] = [];
  for (let i = 0; i < kelas.jumlahPertemuan; i += 1) {
    const ke = i + 1;
    const lama = existingSesi.find(
      (s) => s.kelasId === kelas.id && s.pertemuanKe === ke,
    );
    if (lama && lama.status !== 'TERJADWAL') {
      hasil.push(lama);
      continue;
    }
    const tanggal = hitungTanggalPertemuanRutin(
      kelas.tanggalMulai,
      kelas.hariRutin,
      i,
    );
    hasil.push({
      id: lama?.id ?? `sesi-${kelas.id}-p${ke}`,
      kelasId: kelas.id,
      pertemuanKe: ke,
      namaPraktikum: kelas.mataKuliah,
      topik: lama?.topik || `Pertemuan ${ke}`,
      kelas: kelas.kodeKelas,
      lab: kelas.ruanganLabNama,
      labId: kelas.ruanganLabId,
      tanggal,
      jamMulai: kelas.jamMulai,
      jamSelesai: kelas.jamSelesai,
      asistenId: lama?.asistenId || asistenId,
      status: 'TERJADWAL',
      deskripsi:
        lama?.deskripsi ||
        `${kelas.namaKelas} — Pertemuan ${ke} (${kelas.ruanganLabNama})`,
      kapasitas: 40,
    });
  }
  return hasil;
}

/**
 * Hook terpusat untuk Manajemen Lab Aslab + Kalender Jadwal.
 * Sprint 4: seluruh data dibaca dari Firestore lewat SessionContext
 * (labs = ruangan, mataKuliah, kelasPraktikum, keanggotaanKelas, sesi).
 * Tidak ada lagi penyimpanan lokal (AsyncStorage).
 */
export function useAslabStore() {
  const {
    currentUser,
    labs,
    kelasPraktikum,
    mataKuliahList: mataKuliahCtx,
    sesi,
    users,
    keanggotaanLab,
    updateLab,
    createLab,
    deleteLab,
    addAnggotaBulk,
    pindahAnggota,
    createSession,
    createSesiBulk,
    updateSession,
    deleteSession,
    simpanMataKuliah: simpanMkCtx,
    hapusMataKuliah: hapusMkCtx,
    hapusAnggota,
  } = useSession();

  // 1. Ruangan fisik = labs yang bukan proyeksi kelas.
  const ruanganLabs = useMemo<RuangLabFisik[]>(() => {
    const idKelas = new Set(kelasPraktikum.map((k) => k.id));
    return labs
      .filter((l) => !idKelas.has(l.id))
      .map((l) => ({
        id: l.id,
        nama: l.nama,
        alamat: l.alamat,
        lat: l.lat,
        lng: l.lng,
        radius: l.radius,
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [labs, kelasPraktikum]);

  // 2. Kelas praktikum dari koleksi kelasPraktikum.
  const kelasList = useMemo<KelasPraktikumItem[]>(() => {
    return kelasPraktikum
      .map((k) => {
        const r = ruanganLabs.find((x) => x.id === k.labId);
        const asprakDariAnggota = keanggotaanLab
          .filter((a) => a.labId === k.id && a.peran === 'asprak')
          .map((a) => a.uid);
        const asprakGabungan =
          asprakDariAnggota.length > 0
            ? Array.from(new Set(asprakDariAnggota))
            : Array.from(new Set(k.asprakIds ?? []));
        return {
          id: k.id,
          mataKuliah: k.mataKuliahNama,
          kodeKelas: k.kodeKelas,
          namaKelas: k.namaKelas,
          ruanganLabId: k.labId,
          ruanganLabNama: k.labNama || r?.nama || '',
          alamat: r?.alamat ?? '',
          lat: r?.lat ?? 0,
          lng: r?.lng ?? 0,
          radius: r?.radius ?? DEFAULT_RADIUS_LAB,
          jumlahPertemuan: k.jumlahPertemuan || DEFAULT_JUMLAH_PERTEMUAN,
          graceMenit: k.graceMenit,
          dendaNominal: k.dendaNominal,
          hariRutin: k.hariRutin as IndeksHari,
          jamMulai: k.jamMulai,
          jamSelesai: k.jamSelesai,
          tanggalMulai: k.tanggalMulai || hariIniYmd(),
          asprakIds: asprakGabungan,
        };
      })
      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas));
  }, [kelasPraktikum, ruanganLabs, keanggotaanLab]);

  // 3. Mata kuliah dari koleksi mataKuliah.
  const mataKuliahList = useMemo<KonfigurasiMatkul[]>(
    () =>
      mataKuliahCtx
        .map((m) => ({
          id: m.id,
          nama: m.nama,
          jumlahPertemuan: m.jumlahPertemuan,
          graceMenit: m.graceMenit,
          dendaNominal: m.dendaNominal,
        }))
        .sort((a, b) => a.nama.localeCompare(b.nama)),
    [mataKuliahCtx],
  );

  // 4. Keanggotaan (labId = id kelas) dan 5. sesi, langsung dari Firestore.
  const keanggotaanAll = keanggotaanLab;
  const sesiAll = useMemo<SesiPertemuan[]>(
    () =>
      [...sesi].sort((a, b) => {
        const cmpTgl = a.tanggal.localeCompare(b.tanggal);
        if (cmpTgl !== 0) return cmpTgl;
        return a.jamMulai.localeCompare(b.jamMulai);
      }),
    [sesi],
  );

  const asprakKelas = useCallback(
    (kelasId: string) =>
      keanggotaanAll
        .filter((k) => k.labId === kelasId && k.peran === 'asprak')
        .map((k) => k.uid),
    [keanggotaanAll],
  );

  // =========================================================================
  // ACTIONS
  // =========================================================================

  const simpanRadiusRuang = useCallback(
    async (
      ruangId: string,
      patch: { radius: number; lat?: number; lng?: number; alamat?: string },
    ) => {
      const target = ruanganLabs.find((r) => r.id === ruangId);
      if (!target) return false;
      return updateLab(ruangId, {
        lat: patch.lat ?? target.lat,
        lng: patch.lng ?? target.lng,
        radius: patch.radius,
        alamat: patch.alamat ?? target.alamat,
      });
    },
    [ruanganLabs, updateLab],
  );

  const tambahRuangLab = useCallback(
    async (input: {
      nama: string;
      alamat: string;
      lat: number;
      lng: number;
      radius: number;
    }): Promise<
      { ok: true; ruangId: string } | { ok: false; alasan: string }
    > => {
      const namaBersih = input.nama.trim();
      const alamatBersih = input.alamat.trim();
      if (!namaBersih) {
        return { ok: false, alasan: 'Nama ruangan laboratorium wajib diisi.' };
      }
      if (!alamatBersih) {
        return { ok: false, alasan: 'Gedung / alamat ruangan wajib diisi.' };
      }
      const duplikat = ruanganLabs.some(
        (r) => r.nama.trim().toLowerCase() === namaBersih.toLowerCase(),
      );
      if (duplikat) {
        return {
          ok: false,
          alasan: `Ruangan "${namaBersih}" sudah terdaftar. Gunakan nama lain.`,
        };
      }
      if (
        !Number.isFinite(input.lat) ||
        !Number.isFinite(input.lng) ||
        input.lat < -90 ||
        input.lat > 90 ||
        input.lng < -180 ||
        input.lng > 180
      ) {
        return {
          ok: false,
          alasan: 'Koordinat lokasi (latitude/longitude) tidak valid.',
        };
      }
      const radiusBulat = Math.round(Number(input.radius));
      if (!Number.isFinite(radiusBulat) || radiusBulat <= 0) {
        return {
          ok: false,
          alasan: 'Radius presensi harus angka lebih dari 0 meter.',
        };
      }
      const res = await createLab({
        nama: namaBersih,
        alamat: alamatBersih,
        lat: input.lat,
        lng: input.lng,
        radius: radiusBulat,
      });
      if (!res.ok) {
        return {
          ok: false,
          alasan:
            res.alasan === 'DATA_TIDAK_VALID'
              ? 'Data ruangan tidak valid atau nama ruangan sudah ada.'
              : `Gagal menambah ruangan (${res.alasan}).`,
        };
      }
      return { ok: true, ruangId: res.labId };
    },
    [ruanganLabs, createLab],
  );

  const hapusRuangLab = useCallback(
    async (
      ruangId: string,
    ): Promise<{ ok: true } | { ok: false; alasan: string }> => {
      const dipakaiKelas = kelasList.find((k) => k.ruanganLabId === ruangId);
      if (dipakaiKelas) {
        return {
          ok: false,
          alasan: `Ruangan masih dipakai oleh kelas ${dipakaiKelas.namaKelas}. Pindahkan ruangan kelas tersebut terlebih dahulu.`,
        };
      }
      const dipakaiSesi = sesiAll.find((s) => s.labId === ruangId);
      if (dipakaiSesi) {
        return {
          ok: false,
          alasan: `Ruangan masih dipakai oleh sesi ${dipakaiSesi.namaPraktikum} ${dipakaiSesi.kelas} (${dipakaiSesi.tanggal}).`,
        };
      }
      const ok = await deleteLab(ruangId);
      return ok
        ? { ok: true }
        : { ok: false, alasan: 'Gagal menghapus ruangan laboratorium.' };
    },
    [kelasList, sesiAll, deleteLab],
  );

  // Menulis sesi rutin ke Firestore: yang baru dibuat sekaligus, yang masih
  // TERJADWAL diperbarui, yang sudah dibuka/selesai tidak disentuh.
  const tulisSesiFirestore = useCallback(
    async (
      daftar: SesiPertemuan[],
      kelas: KelasPraktikumItem,
      asprakIds: string[],
    ): Promise<string | null> => {
      const terjadwal = daftar.filter((s) => s.status === 'TERJADWAL');
      const baru = terjadwal.filter((s) => !sesi.some((x) => x.id === s.id));
      const lama = terjadwal.filter(
        (s) => sesi.find((x) => x.id === s.id)?.status === 'TERJADWAL',
      );
      const masalah: string[] = [];

      if (baru.length > 0) {
        const res = await createSesiBulk(
          baru.map((s) => ({
            id: s.id,
            kelasId: kelas.id,
            pertemuanKe: s.pertemuanKe,
            namaPraktikum: s.namaPraktikum,
            topik: s.topik,
            kelas: s.kelas,
            lab: s.lab,
            labId: s.labId,
            tanggal: s.tanggal,
            jamMulai: s.jamMulai,
            jamSelesai: s.jamSelesai,
            asistenId: s.asistenId,
            asprakIds,
            kapasitas: s.kapasitas,
            deskripsi: s.deskripsi,
            graceMenit: kelas.graceMenit,
            dendaNominal: kelas.dendaNominal,
          })),
        );
        if (!res.ok) return res.alasan;
        if (res.dilewati.length > 0) {
          masalah.push(
            `${res.dilewati.length} sesi dilewati, mis. ${res.dilewati[0].tanggal}: ${res.dilewati[0].alasan}`,
          );
        }
      }

      for (const s of lama) {
        const res = await updateSession(s.id, {
          kelasId: kelas.id,
          pertemuanKe: s.pertemuanKe,
          topik: s.topik,
          kelas: s.kelas,
          lab: s.lab,
          labId: s.labId,
          tanggal: s.tanggal,
          jamMulai: s.jamMulai,
          jamSelesai: s.jamSelesai,
          deskripsi: s.deskripsi,
        });
        if (!res.ok) {
          masalah.push(`P${s.pertemuanKe ?? '?'} ${s.tanggal}: ${res.alasan}`);
        }
      }
      return masalah.length > 0 ? masalah.join('; ') : null;
    },
    [sesi, createSesiBulk, updateSession],
  );

  const simpanMataKuliah = useCallback(
    async (input: {
      nama: string;
      jumlahPertemuan: number;
      graceMenit: number;
      dendaNominal: number;
    }): Promise<
      { ok: true; peringatan?: string } | { ok: false; alasan: string }
    > => {
      if (!input.nama.trim()) return { ok: false, alasan: 'Nama mata kuliah kosong.' };
      const hasil = await simpanMkCtx(input);
      if (!hasil.ok) {
        return { ok: false, alasan: `Mata kuliah gagal disimpan (${hasil.alasan}).` };
      }
      const peringatan: string[] = [];
      if (hasil.sesiGagal) {
        peringatan.push(`aturan baru belum masuk ke sesi (${hasil.sesiGagal})`);
      }

      // Jumlah pertemuan berubah: tambah sesi baru / hapus kelebihan yang belum berjalan.
      const key = input.nama.trim().toLowerCase();
      for (const k of kelasList) {
        if (k.mataKuliah.trim().toLowerCase() !== key) continue;
        if (k.jumlahPertemuan === input.jumlahPertemuan) continue;
        const updated: KelasPraktikumItem = {
          ...k,
          jumlahPertemuan: input.jumlahPertemuan,
          graceMenit: input.graceMenit,
          dendaNominal: input.dendaNominal,
        };
        const tambahan = bangunDaftarSesiRutin(
          updated,
          currentUser?.id ?? 'aslab',
          sesi,
        ).filter((s) => (s.pertemuanKe ?? 0) > k.jumlahPertemuan);
        const galat = await tulisSesiFirestore(tambahan, updated, asprakKelas(k.id));
        if (galat) peringatan.push(`${k.namaKelas}: ${galat}`);
        const kelebihan = sesi.filter(
          (s) =>
            s.kelasId === k.id &&
            (s.pertemuanKe ?? 0) > input.jumlahPertemuan &&
            s.status === 'TERJADWAL',
        );
        for (const s of kelebihan) {
          const ok = await deleteSession(s.id);
          if (!ok) peringatan.push(`${k.namaKelas}: P${s.pertemuanKe} gagal dihapus`);
        }
      }
      return peringatan.length > 0
        ? { ok: true, peringatan: peringatan.join('; ') }
        : { ok: true };
    },
    [simpanMkCtx, kelasList, sesi, currentUser?.id, tulisSesiFirestore, asprakKelas, deleteSession],
  );

  const hapusMataKuliah = useCallback(
    async (namaMk: string): Promise<boolean> => {
      const key = namaMk.trim().toLowerCase();
      const mk = mataKuliahCtx.find((m) => m.nama.trim().toLowerCase() === key);
      if (!mk) return false;
      return hapusMkCtx(mk.id);
    },
    [mataKuliahCtx, hapusMkCtx],
  );

  const buatKelasBaru = useCallback(
    async (
      input: {
        mataKuliah: string;
        kodeKelas: string;
        ruanganLabId: string;
        hariRutin: IndeksHari;
        jamMulai: string;
        jamSelesai: string;
        tanggalMulai: string;
        jumlahPertemuan?: number;
        graceMenit?: number;
        dendaNominal?: number;
      },
      asprakIds: string[],
      praktikanIds: string[],
    ): Promise<
      | { ok: true; kelasId: string; peringatan?: string }
      | { ok: false; alasan: string }
    > => {
      const mkBersih = input.mataKuliah.trim();
      const kodeBersih = input.kodeKelas.trim();
      if (!mkBersih || !kodeBersih) {
        return { ok: false, alasan: 'Mata kuliah dan nama/kode kelas wajib diisi.' };
      }

      const ruang =
        ruanganLabs.find((r) => r.id === input.ruanganLabId) ?? ruanganLabs[0];
      if (!ruang) {
        return { ok: false, alasan: 'Pilih ruangan laboratorium terlebih dahulu.' };
      }

      const mkRule = mataKuliahList.find(
        (m) => m.nama.trim().toLowerCase() === mkBersih.toLowerCase(),
      );
      const jumlahPertemuan =
        input.jumlahPertemuan ?? mkRule?.jumlahPertemuan ?? DEFAULT_JUMLAH_PERTEMUAN;
      const graceMenit =
        input.graceMenit ?? mkRule?.graceMenit ?? DEFAULT_GRACE_MENIT;
      const dendaNominal =
        input.dendaNominal ?? mkRule?.dendaNominal ?? DEFAULT_DENDA_NOMINAL;

      const namaKelas = kodeBersih.toLowerCase().startsWith(mkBersih.toLowerCase())
        ? kodeBersih
        : `${mkBersih} ${kodeBersih}`;
      const tanggalMulai = input.tanggalMulai || hariIniYmd();
      const mkKey = mkBersih.toLowerCase();

      // Validasi fail-fast SEBELUM menulis ke Firestore agar tidak membuat kelas setengah jadi.
      const duplikatKelas = kelasList.some(
        (k) =>
          k.namaKelas.trim().toLowerCase() === namaKelas.toLowerCase() &&
          k.mataKuliah.trim().toLowerCase() === mkKey,
      );
      if (duplikatKelas) {
        return {
          ok: false,
          alasan: `Kelas "${namaKelas}" sudah ada pada mata kuliah ${mkBersih}. Gunakan kode kelas lain.`,
        };
      }

      const asprakUnik = Array.from(new Set(asprakIds));
      if (asprakUnik.length !== 2) {
        return {
          ok: false,
          alasan: 'Pilih tepat 2 Asprak pengampu kelas sebelum menyimpan.',
        };
      }

      const praktikanUnik = Array.from(new Set(praktikanIds));
      const konflikPraktikan = praktikanUnik.find((uid) =>
        keanggotaanAll.some(
          (k) =>
            k.uid === uid &&
            k.peran === 'praktikan' &&
            k.mataKuliah.trim().toLowerCase() === mkKey,
        ),
      );
      if (konflikPraktikan) {
        const u = users.find((x) => x.id === konflikPraktikan);
        return {
          ok: false,
          alasan: `${u?.nama ?? 'Praktikan'} sudah terdaftar di kelas lain pada mata kuliah ${mkBersih}. Hapus dari pilihan atau gunakan fitur Pindah Kelas.`,
        };
      }

      const adaKonflikPeran = (uid: string, peranTarget: 'asprak' | 'praktikan') => {
        const u = users.find((x) => x.id === uid);
        const nimBersih = (u?.nim ?? '').trim();
        const uidSama = new Set(
          users
            .filter(
              (x) =>
                x.id === uid ||
                (nimBersih && (x.nim ?? '').trim() === nimBersih),
            )
            .map((x) => x.id),
        );
        return keanggotaanAll.some(
          (k) =>
            uidSama.has(k.uid) &&
            k.peran !== peranTarget &&
            k.mataKuliah.trim().toLowerCase() === mkKey,
        );
      };
      const asprakKonflik = asprakUnik.find((uid) =>
        adaKonflikPeran(uid, 'asprak'),
      );
      if (asprakKonflik) {
        const u = users.find((x) => x.id === asprakKonflik);
        return {
          ok: false,
          alasan: `${u?.nama ?? 'Asprak'} konflik peran karena sudah terdaftar sebagai praktikan pada mata kuliah ${mkBersih}.`,
        };
      }
      const praktikanKonflikPeran = praktikanUnik.find((uid) =>
        adaKonflikPeran(uid, 'praktikan'),
      );
      if (praktikanKonflikPeran) {
        const u = users.find((x) => x.id === praktikanKonflikPeran);
        return {
          ok: false,
          alasan: `${u?.nama ?? 'Praktikan'} konflik peran karena sudah terdaftar sebagai asprak pada mata kuliah ${mkBersih}.`,
        };
      }

      const infoBentrok = cariBentrokJadwalKelasRutin(sesi, {
        ruanganLabId: ruang.id,
        ruanganLabNama: ruang.nama,
        hariRutin: input.hariRutin,
        jamMulai: input.jamMulai,
        jamSelesai: input.jamSelesai,
        tanggalMulai,
        jumlahPertemuan,
      });
      if (infoBentrok) {
        return {
          ok: false,
          alasan: `Jadwal bentrok di ${ruang.nama} (${infoBentrok.jumlahBentrok} sesi, mis. ${infoBentrok.tanggal} sudah dipakai ${infoBentrok.bentrok.namaPraktikum} ${infoBentrok.bentrok.kelas} ${infoBentrok.bentrok.jamMulai}–${infoBentrok.bentrok.jamSelesai}). Pilih ruangan lain atau ubah hari/jam.`,
        };
      }

      const resCtx = await createLab({
        nama: namaKelas,
        mataKuliah: mkBersih,
        ruanganLab: ruang.nama,
        ruanganLabId: ruang.id,
        kodeKelas: kodeBersih,
        jumlahPertemuan,
        hariRutin: input.hariRutin,
        jamMulai: input.jamMulai,
        jamSelesai: input.jamSelesai,
        tanggalMulai,
        alamat: ruang.alamat,
        lat: ruang.lat,
        lng: ruang.lng,
        radius: ruang.radius,
        graceMenit,
        dendaNominal,
        aslabId: currentUser?.id,
        asprakIds: asprakUnik,
      });
      if (!resCtx.ok) {
        return {
          ok: false,
          alasan:
            resCtx.alasan === 'DATA_TIDAK_VALID'
              ? 'Data kelas tidak valid, atau kelas dengan nama itu sudah ada.'
              : `Kelas gagal disimpan (${resCtx.alasan}).`,
        };
      }
      const kelasId = resCtx.labId;

      const kelasBaru: KelasPraktikumItem = {
        id: kelasId,
        mataKuliah: mkBersih,
        kodeKelas: kodeBersih,
        namaKelas,
        ruanganLabId: ruang.id,
        ruanganLabNama: ruang.nama,
        alamat: ruang.alamat,
        lat: ruang.lat,
        lng: ruang.lng,
        radius: ruang.radius,
        jumlahPertemuan,
        graceMenit,
        dendaNominal,
        hariRutin: input.hariRutin,
        jamMulai: input.jamMulai,
        jamSelesai: input.jamSelesai,
        tanggalMulai,
        asprakIds: asprakUnik,
      };

      const galat: string[] = [];

      // Anggota ditulis dan ditunggu supaya kegagalan terlihat.
      const tulisAnggota = async (
        peran: 'asprak' | 'praktikan',
        ids: string[],
      ): Promise<void> => {
        if (ids.length === 0) return;
        const payload = ids
          .map((id) => users.find((u) => u.id === id))
          .filter(Boolean)
          .map((u) => ({ uid: u!.id, nim: u!.nim, email: u!.email }));
        if (payload.length !== ids.length) {
          galat.push(
            `${peran}: ${ids.length - payload.length} akun tidak ditemukan di daftar user`,
          );
        }
        if (payload.length === 0) return;
        try {
          const hasil = await addAnggotaBulk(kelasId, peran, payload);
          if (hasil.gagal.length > 0) {
            galat.push(`${peran}: ${hasil.gagal[0].alasan}`);
          }
        } catch {
          galat.push(`${peran}: gagal menyimpan`);
        }
      };
      await tulisAnggota('asprak', asprakUnik);
      await tulisAnggota('praktikan', praktikanUnik);

      const asistenPengampuId = asprakUnik[0] || currentUser?.id || 'a1';
      const sesiRutin = bangunDaftarSesiRutin(kelasBaru, asistenPengampuId, []);
      const galatSesi = await tulisSesiFirestore(sesiRutin, kelasBaru, asprakUnik);
      if (galatSesi) galat.push(`sesi: ${galatSesi}`);

      // Kelas sudah tersimpan di Firestore: selalu kembalikan ok: true agar layar langsung
      // keluar dan tidak memicu simpan ulang (duplikat), sambil menyertakan catatan bila ada.
      if (galat.length > 0) {
        return {
          ok: true,
          kelasId,
          peringatan: galat.join('; '),
        };
      }
      return { ok: true, kelasId };
    },
    [
      ruanganLabs,
      mataKuliahList,
      kelasList,
      keanggotaanAll,
      sesi,
      createLab,
      currentUser?.id,
      users,
      addAnggotaBulk,
      tulisSesiFirestore,
    ],
  );

  const ubahJadwalDanInfoKelas = useCallback(
    async (
      kelasId: string,
      patch: Partial<
        Pick<
          KelasPraktikumItem,
          | 'kodeKelas'
          | 'ruanganLabId'
          | 'hariRutin'
          | 'jamMulai'
          | 'jamSelesai'
          | 'tanggalMulai'
        >
      >,
      sinkronSesiRutin = true,
    ): Promise<{ ok: true } | { ok: false; alasan: string }> => {
      const target = kelasList.find((k) => k.id === kelasId);
      if (!target) return { ok: false, alasan: 'Kelas tidak ditemukan.' };
      const ruangBaru = patch.ruanganLabId
        ? ruanganLabs.find((r) => r.id === patch.ruanganLabId)
        : ruanganLabs.find((r) => r.id === target.ruanganLabId);

      const kodeBaru = (patch.kodeKelas ?? target.kodeKelas).trim();
      const namaKelasBaru = kodeBaru
        .toLowerCase()
        .startsWith(target.mataKuliah.toLowerCase())
        ? kodeBaru
        : `${target.mataKuliah} ${kodeBaru}`;

      const updated: KelasPraktikumItem = {
        ...target,
        ...patch,
        kodeKelas: kodeBaru,
        namaKelas: namaKelasBaru,
        ruanganLabId: ruangBaru?.id ?? target.ruanganLabId,
        ruanganLabNama: ruangBaru?.nama ?? target.ruanganLabNama,
        alamat: ruangBaru?.alamat ?? target.alamat,
        lat: ruangBaru?.lat ?? target.lat,
        lng: ruangBaru?.lng ?? target.lng,
        radius: ruangBaru?.radius ?? target.radius,
      };

      const okKelas = await updateLab(kelasId, {
        lat: updated.lat,
        lng: updated.lng,
        radius: updated.radius,
        nama: updated.namaKelas,
        alamat: updated.alamat,
        mataKuliah: updated.mataKuliah,
        kodeKelas: updated.kodeKelas,
        hariRutin: updated.hariRutin,
        jamMulai: updated.jamMulai,
        jamSelesai: updated.jamSelesai,
        tanggalMulai: updated.tanggalMulai,
        ruanganLabId: updated.ruanganLabId,
        ruanganLab: updated.ruanganLabNama,
      });
      if (!okKelas) {
        return { ok: false, alasan: 'Perubahan kelas gagal disimpan.' };
      }

      if (sinkronSesiRutin) {
        const regenerated = bangunDaftarSesiRutin(
          updated,
          currentUser?.id ?? 'aslab',
          sesi,
        );
        const galat = await tulisSesiFirestore(
          regenerated,
          updated,
          asprakKelas(kelasId),
        );
        if (galat) {
          return {
            ok: false,
            alasan: `Kelas tersimpan, tetapi sesi belum lengkap (${galat}).`,
          };
        }
      }
      return { ok: true };
    },
    [
      kelasList,
      ruanganLabs,
      currentUser?.id,
      sesi,
      updateLab,
      tulisSesiFirestore,
      asprakKelas,
    ],
  );

  const hapusKelas = useCallback(
    async (kelasId: string): Promise<boolean> => deleteLab(kelasId),
    [deleteLab],
  );

  const tambahAnggotaKelas = useCallback(
    async (
      kelasId: string,
      peran: 'praktikan' | 'asprak',
      uids: string[],
    ): Promise<number> => {
      const kls = kelasList.find((k) => k.id === kelasId);
      if (!kls || uids.length === 0) return 0;
      const payload = uids
        .map((id) => users.find((u) => u.id === id))
        .filter(Boolean)
        .map((u) => ({ uid: u!.id, nim: u!.nim, email: u!.email }));
      if (payload.length === 0) return 0;
      try {
        const hasil = await addAnggotaBulk(kelasId, peran, payload);
        return hasil.berhasil;
      } catch {
        return 0;
      }
    },
    [kelasList, users, addAnggotaBulk],
  );

  const hapusAnggotaKelas = useCallback(
    async (kelasId: string, uid: string): Promise<boolean> =>
      hapusAnggota(kelasId, uid),
    [hapusAnggota],
  );

  const pindahKelasAnggota = useCallback(
    async (uid: string, dariKelasId: string, keKelasId: string) => {
      if (dariKelasId === keKelasId) {
        return {
          ok: false as const,
          alasan: 'Kelas tujuan sama dengan kelas asal.',
        };
      }
      const klsAsal = kelasList.find((k) => k.id === dariKelasId);
      const klsTujuan = kelasList.find((k) => k.id === keKelasId);
      if (!klsAsal || !klsTujuan) {
        return {
          ok: false as const,
          alasan: 'Kelas asal atau kelas tujuan tidak ditemukan.',
        };
      }
      if (
        klsAsal.mataKuliah.trim().toLowerCase() !==
        klsTujuan.mataKuliah.trim().toLowerCase()
      ) {
        return {
          ok: false as const,
          alasan:
            'Pindah kelas hanya dapat dilakukan antar kelas pada mata kuliah yang sama.',
        };
      }
      const terdaftarDiAsal = keanggotaanAll.some(
        (k) => k.labId === dariKelasId && k.uid === uid,
      );
      if (!terdaftarDiAsal) {
        return {
          ok: false as const,
          alasan: 'Anggota belum terdaftar pada kelas asal tersebut.',
        };
      }
      return pindahAnggota(uid, dariKelasId, keKelasId);
    },
    [kelasList, keanggotaanAll, pindahAnggota],
  );

  // Auto-generate / reset pertemuan 1..N sesuai hari rutin kelas (misal setiap Jumat).
  const generateSesiOtomatisKelas = useCallback(
    async (
      kelasId: string,
      tanggalAcuan?: string,
    ): Promise<{ ok: true } | { ok: false; alasan: string }> => {
      const kls = kelasList.find((k) => k.id === kelasId);
      if (!kls) return { ok: false, alasan: 'Kelas tidak ditemukan.' };
      if (tanggalAcuan) {
        // Tanggal mulai disimpan di kelas, lalu sesi disusun ulang.
        return ubahJadwalDanInfoKelas(kelasId, { tanggalMulai: tanggalAcuan }, true);
      }
      const generated = bangunDaftarSesiRutin(kls, currentUser?.id ?? 'aslab', sesi);
      const galat = await tulisSesiFirestore(generated, kls, asprakKelas(kelasId));
      return galat ? { ok: false, alasan: galat } : { ok: true };
    },
    [
      kelasList,
      sesi,
      currentUser?.id,
      ubahJadwalDanInfoKelas,
      tulisSesiFirestore,
      asprakKelas,
    ],
  );

  // Simpan / reschedule satu sesi pertemuan (dari Kelola Sesi maupun Kalender Jadwal)
  const simpanSesiPertemuan = useCallback(
    async (input: {
      id?: string;
      kelasId?: string;
      pertemuanKe?: number;
      namaPraktikum: string;
      kelas: string;
      ruanganLabId: string;
      topik?: string;
      tanggal: string;
      jamMulai: string;
      jamSelesai: string;
      deskripsi?: string;
    }) => {
      const ruangPilihan = ruanganLabs.find((r) => r.id === input.ruanganLabId);
      const ruang = ruangPilihan ?? ruanganLabs[0];
      const labNama = ruang?.nama ?? 'Lab B';
      const idPakai = input.id ?? `sesi-custom-${Date.now()}`;
      const existing = sesi.find((s) => s.id === idPakai);
      const kelasIdPakai = input.kelasId ?? existing?.kelasId;
      // labId = id ruangan fisik (labs/{labId}) untuk GPS presensi.
      const kelasSesi = kelasList.find((k) => k.id === kelasIdPakai);
      const labId = ruangPilihan?.id ?? kelasSesi?.ruanganLabId ?? ruang?.id ?? 'lab-b';

      // Validasi bentrok jadwal: dilarang mengubah ke tanggal + lab sama dengan jam beririsan
      const bentrok = cariBentrokJadwalSesi(sesi, {
        id: idPakai,
        tanggal: input.tanggal,
        jamMulai: input.jamMulai,
        jamSelesai: input.jamSelesai,
        ruanganLabId: labId,
        ruanganLabNama: labNama,
      });
      if (bentrok) {
        const labelPertemuan = bentrok.pertemuanKe
          ? ` · P${bentrok.pertemuanKe}`
          : '';
        return {
          id: idPakai,
          gagalSimpan: `Bentrok di ${labNama} dengan ${bentrok.namaPraktikum} ${bentrok.kelas}${labelPertemuan} (${bentrok.jamMulai}–${bentrok.jamSelesai}). Pilih jam, hari, atau lab lain.`,
        };
      }

      const asistenPengampu =
        existing?.asistenId ??
        asprakKelas(kelasIdPakai ?? '')[0] ??
        currentUser?.id ??
        'a1';

      const itemSesi: SesiPertemuan = {
        id: idPakai,
        kelasId: kelasIdPakai,
        pertemuanKe: input.pertemuanKe ?? existing?.pertemuanKe,
        namaPraktikum: input.namaPraktikum.trim(),
        topik:
          input.topik?.trim() ||
          existing?.topik ||
          (input.pertemuanKe ? `Pertemuan ${input.pertemuanKe}` : 'Sesi Praktikum'),
        kelas: input.kelas.trim(),
        lab: labNama,
        labId,
        tanggal: input.tanggal.trim(),
        jamMulai: input.jamMulai.trim(),
        jamSelesai: input.jamSelesai.trim(),
        asistenId: asistenPengampu,
        status: existing?.status ?? 'TERJADWAL',
        deskripsi:
          input.deskripsi?.trim() ||
          existing?.deskripsi ||
          `${input.namaPraktikum.trim()} ${input.kelas.trim()} (${labNama})`,
        kapasitas: existing?.kapasitas ?? 40,
      };

      const payload = {
        namaPraktikum: itemSesi.namaPraktikum,
        topik: itemSesi.topik,
        kelas: itemSesi.kelas,
        lab: itemSesi.lab,
        labId: itemSesi.labId,
        kelasId: itemSesi.kelasId,
        pertemuanKe: itemSesi.pertemuanKe,
        tanggal: itemSesi.tanggal,
        jamMulai: itemSesi.jamMulai,
        jamSelesai: itemSesi.jamSelesai,
        deskripsi: itemSesi.deskripsi,
      };
      const hasil = existing
        ? await updateSession(idPakai, payload)
        : await createSession({
          ...payload,
          id: idPakai,
          asistenId: asistenPengampu,
          kapasitas: itemSesi.kapasitas,
        });

      if (!hasil.ok) {
        return { ...itemSesi, gagalSimpan: hasil.alasan as string | undefined };
      }
      return { ...itemSesi, gagalSimpan: undefined as string | undefined };
    },
    [
      ruanganLabs,
      kelasList,
      sesi,
      currentUser?.id,
      asprakKelas,
      updateSession,
      createSession,
    ],
  );

  const hapusSesiPertemuan = useCallback(
    async (sesiId: string): Promise<boolean> => {
      if (!sesi.some((s) => s.id === sesiId)) return true;
      return deleteSession(sesiId);
    },
    [sesi, deleteSession],
  );

  return {
    ruanganLabs,
    mataKuliahList,
    kelasList,
    keanggotaanAll,
    sesiAll,
    simpanRadiusRuang,
    tambahRuangLab,
    hapusRuangLab,
    simpanMataKuliah,
    hapusMataKuliah,
    buatKelasBaru,
    ubahJadwalDanInfoKelas,
    hapusKelas,
    tambahAnggotaKelas,
    hapusAnggotaKelas,
    pindahKelasAnggota,
    generateSesiOtomatisKelas,
    simpanSesiPertemuan,
    hapusSesiPertemuan,
  };
}
