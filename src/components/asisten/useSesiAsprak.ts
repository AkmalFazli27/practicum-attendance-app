import { useMemo } from 'react';

import { useSession } from '@/context/SessionContext';
import type { Lab, Sesi } from '@/data/dummy';
import { getStatusEfektif } from '@/utils/statusSesi';

/** Peringkat tampilan: sesi berjalan dulu, lalu terjadwal, sesi selesai paling bawah. */
const PERINGKAT_STATUS = { DIBUKA: 0, TERJADWAL: 1, SELESAI: 2 } as const;

/**
 * Urutan daftar sesi di sisi asisten:
 * 1. Sesi DIBUKA (sedang berlangsung) paling atas.
 * 2. Sesi TERJADWAL, yang paling dekat waktunya lebih dulu.
 * 3. Sesi SELESAI di paling bawah, yang paling baru selesai lebih dulu.
 */
export function urutkanSesiAsisten(a: Sesi, b: Sesi, now = Date.now()): number {
  const statusA = getStatusEfektif(a, now);
  const statusB = getStatusEfektif(b, now);
  if (statusA !== statusB) {
    return PERINGKAT_STATUS[statusA] - PERINGKAT_STATUS[statusB];
  }
  const waktuA = `${a.tanggal} ${a.jamMulai}`;
  const waktuB = `${b.tanggal} ${b.jamMulai}`;
  return statusA === 'SELESAI'
    ? waktuB.localeCompare(waktuA)
    : waktuA.localeCompare(waktuB);
}

/** Sesi & lab yang boleh dikelola Asprak: hanya dari lab tempat ia terdaftar (peran 'asprak'). */
export function useSesiAsprak() {
  const { currentUser, sesi, labs, keanggotaanLab } = useSession();

  return useMemo(() => {
    const uid = currentUser?.id;
    const labIds = new Set(
      keanggotaanLab
        .filter((k) => k.uid === uid && k.peran === 'asprak')
        .map((k) => k.labId),
    );
    // Fallback sementara selama keanggotaanLab belum terisi dari PM
    const pakaiKeanggotaan = keanggotaanLab.length > 0;

    const labsSaya: Lab[] = pakaiKeanggotaan
      ? labs.filter((l) => labIds.has(l.id))
      : labs;

    // Sprint 4: asprak pengampu ditentukan lewat sesi.asprakIds (2 asprak per kelas).
    const bolehKelola = (s: Sesi): boolean => {
      if (!uid) return false;
      if (s.asprakIds && s.asprakIds.length > 0) return s.asprakIds.includes(uid);
      return pakaiKeanggotaan ? !!s.labId && labIds.has(s.labId) : s.asistenId === uid;
    };

    const sesiSaya = sesi.filter(bolehKelola).sort(urutkanSesiAsisten);

    return { sesiSaya, labsSaya, bolehKelola };
  }, [currentUser?.id, sesi, labs, keanggotaanLab]);
}