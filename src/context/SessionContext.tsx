import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  deleteField,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

import { auth, db, isFirebaseConfigured } from '@/config/firebase';
import {
  getActiveLanguage,
  usePreferences,
} from '@/context/PreferencesContext';
import {
  IZIN_SEED,
  KEHADIRAN_SEED,
  LABS_SEED,
  KEANGGOTAAN_SEED,
  GRACE_DEFAULT_MENIT,
  DENDA_DEFAULT_NOMINAL,
  SESI_SEED,
  USERS,
  type HasilAksi,
  type Izin,
  type Kehadiran,
  type Koordinat,
  type Lab,
  type Keanggotaan,
  type MataKuliah,
  type KelasPraktikum,
  type Tagihan,
  type Pembayaran,
  type HasilBulk,
  type Peran,
  type Sesi,
  type SesiInput,
  type StatusIzin,
  type StatusSesi,
  type User,
} from '@/data/dummy';
import { klasifikasikanAlasanIzin } from '@/services/ai';
import {
  notifyJadwalBerubah,
  notifyKeputusanIzin,
  notifySesiDibuka,
  notifyTagihanBaru
} from '@/services/notifications';
import { nowLocalISO } from '@/utils/format';
import { koordinatValid } from '@/utils/geo';
import { cariBentrokJadwal } from '@/utils/bentrokJadwal';
import { evaluasiPresensi, hitungKeterlambatan } from '@/utils/presensi';
import type { Rentang } from '@/utils/rentang';
import { hitungRingkasanLab, type RingkasanLab } from '@/utils/ringkasanLab';
import {
  alasanTidakBisaDibuka,
  dalamJamOperasional,
  buatQrToken,
  getStatusEfektif as hitungStatusEfektif,
  hitungQrExpiresAt,
  sudahLewat,
  validasiJadwal,
} from '@/utils/statusSesi';

export type { SesiInput };

export type HasilSimpan =
  | { ok: true; sesi?: Sesi; notifGagal?: boolean }
  | { ok: false; alasan: string };

export type HasilSesiBulk =
  | { ok: true; dibuat: number; dilewati: { tanggal: string; alasan: string }[] }
  | { ok: false; alasan: string };

export type AuthResult =
  | { ok: true; user: User }
  | { ok: false; alasan: string };

export type LogoutResult =
  | { ok: true }
  | { ok: false; alasan: string };

export type RegisterPayload = {
  nama: string;
  email: string;
  password: string;
  peran: Peran;
  nim?: string;
  kelas?: string;
};

export type IzinResult =
  | { ok: true; izin: Izin }
  | { ok: false; alasan: string };

export type SessionContextValue = {
  isLiveFirebase: boolean;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  errorAksi: string | null;
  clearErrorAksi: () => void;
  retrySync: () => void;
  users: User[];
  currentUser: User | null;
  labs: Lab[];
  mataKuliahList: MataKuliah[];
  kelasPraktikum: KelasPraktikum[];
  updateLab: (
    labId: string,
    data: {
      lat: number;
      lng: number;
      radius: number;
      nama?: string;
      alamat?: string;
      mataKuliah?: string;
      graceMenit?: number;
      dendaNominal?: number;
    } & Partial<Lab>,
  ) => Promise<boolean>;
  savePushToken: (token: string) => Promise<void>;
  getStatusEfektif: (sesi: Sesi) => StatusSesi;
  sesi: Sesi[];
  kehadiran: Kehadiran[];
  izin: Izin[];
  login: (userId: string) => void;
  loginWithEmail: (email: string, password: string) => Promise<AuthResult>;
  registerUser: (payload: RegisterPayload) => Promise<AuthResult>;
  logout: () => Promise<LogoutResult>;
  openSession: (sesiId: string) => Promise<HasilAksi>;
  closeSession: (sesiId: string) => Promise<HasilAksi>;
  reopenSession: (sesiId: string) => Promise<HasilAksi>;
  renewSessionQr: (sesiId: string) => Promise<HasilAksi>;
  createSession: (input: SesiInput) => Promise<HasilSimpan>;
  createSesiBulk: (items: SesiInput[]) => Promise<HasilSesiBulk>;
  updateSession: (
    sesiId: string,
    input: Partial<SesiInput>,
  ) => Promise<HasilSimpan>;
  deleteSession: (sesiId: string) => Promise<boolean>;
  markAttendance: (
    sesiId: string,
    koordinat: Koordinat | null,
  ) => Promise<HasilAksi>;
  submitIzin: (sesiId: string, alasan: string) => Promise<IzinResult>;
  reviewIzin: (
    izinId: string,
    status: Exclude<StatusIzin, 'MENUNGGU'>,
  ) => Promise<HasilSimpan>;
  getSesiById: (sesiId: string) => Sesi | undefined;
  getKehadiranSesi: (sesiId: string) => Kehadiran[];
  getKehadiranPraktikan: (praktikanId: string) => Kehadiran[];
  sudahPresensi: (sesiId: string, praktikanId: string) => Kehadiran | undefined;
  getIzinSesi: (sesiId: string) => Izin[];
  getIzinPraktikan: (praktikanId: string) => Izin[];
  getIzinBySesiPraktikan: (
    sesiId: string,
    praktikanId: string,
  ) => Izin | undefined;
  keanggotaanLab: Keanggotaan[];
  tagihan: Tagihan[];
  pembayaran: Pembayaran[];
  deleteLab: (labId: string) => Promise<boolean>;
  createLab: (input: Omit<Lab, 'id'> & { asprakIds?: string[] }) => Promise<{ ok: true; labId: string } | { ok: false; alasan: string }>;
  createLabsBulk: (mataKuliah: string, baris: Omit<Lab, 'id'>[]) => Promise<HasilBulk>;
  addAnggotaBulk: (labId: string, peran: Keanggotaan['peran'], baris: { uid?: string; nim?: string; email?: string }[]) => Promise<HasilBulk>;
  pindahAnggota: (uid: string, dariLabId: string, keLabId: string) => Promise<{ ok: true } | { ok: false; alasan: string }>;
  simpanMataKuliah: (input: {
    nama: string;
    jumlahPertemuan: number;
    graceMenit: number;
    dendaNominal: number;
  }) => Promise<{ ok: true; sesiGagal?: string } | { ok: false; alasan: string }>;
  hapusMataKuliah: (mataKuliahId: string) => Promise<boolean>;
  hapusAnggota: (kelasId: string, uid: string) => Promise<boolean>;
  mulaiPembayaran: (tagihanId: string) => Promise<{ ok: true; redirectUrl: string; orderId: string } | { ok: false; alasan: string }>;
  sinkronPembayaran: (orderId: string) => Promise<void>;
  getRingkasanLab: (rentang: Rentang) => RingkasanLab;
};

const AUTH_LOAD_TIMEOUT_MS = 9000;

const msg = (idText: string, enText: string): string =>
  getActiveLanguage() === 'en' ? enText : idText;

/**
 * Menerjemahkan kode error Firestore / Firebase sesuai bahasa aktif
 * (default Bahasa Indonesia di perangkat baru, atau bahasa sesi terakhir jika pernah login).
 */
function terjemahkanErrorFirestore(
  err: any,
  pesanDefaultId: string,
  pesanDefaultEn?: string,
): string {
  const isEn = getActiveLanguage() === 'en';
  const rawCode = String(err?.code || '').toLowerCase();
  const code = rawCode.replace(/^(firestore|auth)\//, '');

  switch (code) {
    case 'permission-denied':
    case 'unauthenticated':
      return isEn
        ? 'Access denied by server. Make sure your account role is valid and your session is active.'
        : 'Akses ditolak oleh server. Pastikan peran akun Anda sesuai dan sesi masih aktif.';
    case 'unavailable':
    case 'network-request-failed':
      return isEn
        ? 'Service is currently unreachable. Check your internet connection and try again.'
        : 'Layanan tidak dapat dijangkau saat ini. Periksa koneksi internet Anda lalu coba lagi.';
    case 'failed-precondition':
      return isEn
        ? 'Operation cannot be completed because data prerequisites are not met.'
        : 'Operasi tidak dapat dijalankan karena prasyarat data belum terpenuhi.';
    case 'resource-exhausted':
    case 'too-many-requests':
      return isEn
        ? 'Request quota reached. Please wait a moment and try again.'
        : 'Batas kuota permintaan tercapai. Silakan tunggu beberapa saat lalu coba lagi.';
    case 'deadline-exceeded':
      return isEn
        ? 'Server connection timed out. Check your network and try again.'
        : 'Waktu koneksi ke server habis. Periksa jaringan Anda lalu coba lagi.';
    case 'not-found':
      return isEn
        ? 'The requested data was not found on the server.'
        : 'Data yang diminta tidak ditemukan di server.';
    case 'already-exists':
      return isEn
        ? 'This record already exists.'
        : 'Data tersebut sudah tercatat sebelumnya.';
    default:
      return isEn && pesanDefaultEn ? pesanDefaultEn : pesanDefaultId;
  }
}

type AlasanAksi = Extract<HasilAksi, { ok: false }>['alasan'];

async function aman(kirim: () => Promise<boolean>): Promise<boolean> {
  try {
    return await kirim();
  } catch {
    return false;
  }
}

function mapSesi(id: string, d: Record<string, any>): Sesi {
  return {
    id,
    namaPraktikum: d.namaPraktikum || '',
    topik: d.topik || '',
    kelas: d.kelas || '',
    lab: d.lab || '',
    labId: d.labId || undefined,
    tanggal: d.tanggal || '',
    jamMulai: d.jamMulai || '',
    jamSelesai: d.jamSelesai || '',
    kapasitas: typeof d.kapasitas === 'number' ? d.kapasitas : 30,
    asistenId: d.asistenId || (Array.isArray(d.asprakIds) ? d.asprakIds[0] : '') || '',
    asprakIds: Array.isArray(d.asprakIds)
      ? d.asprakIds.filter((x: unknown): x is string => typeof x === 'string')
      : undefined,
    mataKuliahId: typeof d.mataKuliahId === 'string' ? d.mataKuliahId : undefined,
    graceMenit: typeof d.graceMenit === 'number' ? d.graceMenit : undefined,
    dendaNominal: typeof d.dendaNominal === 'number' ? d.dendaNominal : undefined,
    status: d.status || 'TERJADWAL',
    deskripsi: d.deskripsi || '',
    qrToken: typeof d.qrToken === 'string' ? d.qrToken : undefined,
    qrExpiresAt: typeof d.qrExpiresAt === 'number' ? d.qrExpiresAt : undefined,
    kelasId: d.kelasId || undefined,
    pertemuanKe: typeof d.pertemuanKe === 'number' ? d.pertemuanKe : undefined,
    dibukaOleh: typeof d.dibukaOleh === 'string' ? d.dibukaOleh : undefined,
    ditutupOleh: typeof d.ditutupOleh === 'string' ? d.ditutupOleh : undefined,
    dibukaPada: typeof d.dibukaPada === 'number' ? d.dibukaPada : undefined,
  };
}

const KUNCI_KELAS = [
  'ruanganLab', 'ruanganLabId', 'kodeKelas', 'jumlahPertemuan',
  'hariRutin', 'jamMulai', 'jamSelesai', 'tanggalMulai',
] as const;

function fieldKelas(input: Record<string, any>): Partial<Lab> {
  const hasil: Record<string, any> = {};
  KUNCI_KELAS.forEach((k) => {
    if (input[k] !== undefined && input[k] !== '') hasil[k] = input[k];
  });
  return hasil as Partial<Lab>;
}

function mapLab(id: string, d: Record<string, any>): Lab {
  return {
    id,
    nama: d.nama || '',
    alamat: d.alamat || '',
    lat: Number(d.lat),
    lng: Number(d.lng),
    radius: Number(d.radius),
    graceMenit: typeof d.graceMenit === 'number' ? d.graceMenit : undefined,
    dendaNominal: typeof d.dendaNominal === 'number' ? d.dendaNominal : undefined,
    mataKuliah: typeof d.mataKuliah === 'string' ? d.mataKuliah : undefined,
    aslabId: typeof d.aslabId === 'string' ? d.aslabId : undefined,
    ...fieldKelas(d),
  };
}

function mapTagihan(id: string, d: Record<string, any>): Tagihan {
  return {
    id,
    praktikanId: d.praktikanId || '',
    sesiId: d.sesiId || '',
    labId: d.labId || '',
    kehadiranId: d.kehadiranId || '',
    nominal: Number(d.nominal) || 0,
    menitTerlambat: Number(d.menitTerlambat) || 0,
    status: d.status || 'UNPAID',
    dibuatPada: d.dibuatPada || '',
    dibayarPada: d.dibayarPada || undefined,
    izinId: d.izinId || undefined,
  };
}

function mapPembayaran(id: string, d: Record<string, any>): Pembayaran {
  return {
    id,
    tagihanId: d.tagihanId || '',
    praktikanId: d.praktikanId || '',
    nominal: Number(d.nominal) || 0,
    status: d.status || 'pending',
    statusMidtrans: d.statusMidtrans || '',
    metode: d.metode || undefined,
    dibuatPada: d.dibuatPada || '',
    diperbaruiPada: d.diperbaruiPada || '',
  };
}

function mapKeanggotaan(id: string, d: Record<string, any>): Keanggotaan {
  return {
    id,
    labId: d.labId || '',
    uid: d.uid || '',
    peran: d.peran === 'asprak' ? 'asprak' : 'praktikan',
    mataKuliah: d.mataKuliah || '',
  };
}

function mapMataKuliah(id: string, d: Record<string, any>): MataKuliah {
  return {
    id,
    nama: d.nama || '',
    jumlahPertemuan: Number(d.jumlahPertemuan) || 8,
    graceMenit: typeof d.graceMenit === 'number' ? d.graceMenit : GRACE_DEFAULT_MENIT,
    dendaNominal: typeof d.dendaNominal === 'number' ? d.dendaNominal : DENDA_DEFAULT_NOMINAL,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
  };
}

function mapKelasPraktikum(id: string, d: Record<string, any>): KelasPraktikum {
  return {
    id,
    mataKuliahId: d.mataKuliahId || '',
    mataKuliahNama: d.mataKuliahNama || '',
    kodeKelas: d.kodeKelas || '',
    namaKelas: d.namaKelas || '',
    labId: d.labId || '',
    labNama: d.labNama || '',
    hariRutin: Number(d.hariRutin) || 0,
    jamMulai: d.jamMulai || '',
    jamSelesai: d.jamSelesai || '',
    tanggalMulai: d.tanggalMulai || '',
    jumlahPertemuan: Number(d.jumlahPertemuan) || 8,
    graceMenit: typeof d.graceMenit === 'number' ? d.graceMenit : GRACE_DEFAULT_MENIT,
    dendaNominal: typeof d.dendaNominal === 'number' ? d.dendaNominal : DENDA_DEFAULT_NOMINAL,
    asprakIds: Array.isArray(d.asprakIds)
      ? d.asprakIds.filter((x: unknown): x is string => typeof x === 'string')
      : [],
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
  };
}

/** keanggotaanKelas dipetakan ke bentuk lama: labId = id kelas (layar lama tidak berubah). */
function mapKeanggotaanKelas(id: string, d: Record<string, any>): Keanggotaan {
  return {
    id,
    labId: d.kelasId || '',
    uid: d.uid || '',
    peran: d.peran === 'asprak' ? 'asprak' : 'praktikan',
    mataKuliah: d.mataKuliahNama || '',
  };
}

/** Kelas praktikum diproyeksikan ke bentuk Lab lama (koordinat/radius dari ruangan fisik). */
function kelasKeLab(k: KelasPraktikum, ruangan: Lab[]): Lab {
  const r = ruangan.find((x) => x.id === k.labId);
  return {
    id: k.id,
    nama: k.namaKelas,
    alamat: r?.alamat ?? '',
    lat: r?.lat ?? 0,
    lng: r?.lng ?? 0,
    radius: r?.radius ?? 100,
    mataKuliah: k.mataKuliahNama,
    ruanganLab: k.labNama || r?.nama,
    ruanganLabId: k.labId,
    kodeKelas: k.kodeKelas,
    hariRutin: k.hariRutin,
    jamMulai: k.jamMulai,
    jamSelesai: k.jamSelesai,
    tanggalMulai: k.tanggalMulai,
    jumlahPertemuan: k.jumlahPertemuan,
    graceMenit: k.graceMenit,
    dendaNominal: k.dendaNominal,
    aslabId: k.createdBy,
  };
}

const GRACE_DEFAULT = GRACE_DEFAULT_MENIT;
const DENDA_DEFAULT = DENDA_DEFAULT_NOMINAL;

type LabTervalidasi = Partial<Lab> & {
  nama: string;
  alamat: string;
  mataKuliah: string;
  lat: number;
  lng: number;
  radius: number;
  graceMenit: number;
  dendaNominal: number;
};

function normalisasiLab(
  input: Partial<Omit<Lab, 'id'>>,
  mataKuliah?: string,
): { ok: true; data: LabTervalidasi } | { ok: false; alasan: string } {
  const nama = (input.nama ?? '').trim();
  if (!nama) return { ok: false, alasan: 'Nama lab wajib diisi.' };
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!koordinatValid({ lat, lng })) {
    return { ok: false, alasan: 'Koordinat tidak valid.' };
  }
  const radius = Number(input.radius);
  if (!(radius > 0)) return { ok: false, alasan: 'Radius harus lebih dari 0.' };
  const graceMenit = input.graceMenit ?? GRACE_DEFAULT;
  if (!Number.isInteger(graceMenit) || graceMenit < 0 || graceMenit > 60) {
    return { ok: false, alasan: 'Grace period harus bilangan bulat 0-60 menit.' };
  }
  const dendaNominal = input.dendaNominal ?? DENDA_DEFAULT;
  if (!Number.isInteger(dendaNominal) || dendaNominal <= 0) {
    return { ok: false, alasan: 'Nominal denda harus bilangan bulat lebih dari 0.' };
  }
  return {
    ok: true,
    data: {
      nama,
      alamat: (input.alamat ?? '').trim(),
      mataKuliah: (mataKuliah ?? input.mataKuliah ?? '').trim(),
      lat,
      lng,
      radius,
      graceMenit,
      dendaNominal,
      ...fieldKelas(input),
    },
  };
}
const PAYMENT_API = (process.env.EXPO_PUBLIC_PAYMENT_API_URL || '').replace(/\/+$/, '');
const ALASAN_BAYAR = [
  'TAGIHAN_TIDAK_DITEMUKAN',
  'SUDAH_LUNAS',
  'TIDAK_BERHAK',
  'JARINGAN',
  'SERVER_ERROR',
];

type HasilServer =
  | { ok: true; data: Record<string, any> }
  | { ok: false; alasan: string };

async function panggilServerBayar(
  path: string,
  body: Record<string, unknown>,
): Promise<HasilServer> {
  if (!isFirebaseConfigured || !PAYMENT_API) {
    return { ok: false, alasan: 'SERVER_ERROR' };
  }
  const fbUser = auth.currentUser;
  if (!fbUser) return { ok: false, alasan: 'TIDAK_BERHAK' };

  const kontrol = new AbortController();
  // Server gratis Render bisa butuh sekitar satu menit saat bangun dari tidur.
  const timer = setTimeout(() => kontrol.abort(), 60000);
  try {
    const token = await fbUser.getIdToken();
    const res = await fetch(`${PAYMENT_API}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: kontrol.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) {
      const alasan = ALASAN_BAYAR.includes(data?.alasan) ? data.alasan : 'SERVER_ERROR';
      return { ok: false, alasan };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, alasan: 'JARINGAN' };
  } finally {
    clearTimeout(timer);
  }
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { markLoggedIn } = usePreferences();
  const [loading, setLoading] = useState<boolean>(true);
  // Menandai muat awal sudah selesai agar pull-to-refresh (`retrySync`) tidak
  // menyetel `loading = true` lagi yang dapat meng-unmount navigator & bottom bar.
  const initialLoadDoneRef = useRef<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorAksi, setErrorAksi] = useState<string | null>(null);
  const [syncVersion, setSyncVersion] = useState<number>(0);

  const [users, setUsers] = useState<User[]>(
    isFirebaseConfigured ? [] : USERS,
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [sesi, setSesi] = useState<Sesi[]>(
    isFirebaseConfigured ? [] : SESI_SEED,
  );
  const [kehadiran, setKehadiran] = useState<Kehadiran[]>(
    isFirebaseConfigured ? [] : KEHADIRAN_SEED,
  );
  const [izin, setIzin] = useState<Izin[]>(
    isFirebaseConfigured ? [] : IZIN_SEED,
  );
  // labsFisik = ruangan fisik. `labs` yang dibaca layar = ruangan + kelas (diproyeksikan ke bentuk Lab lama).
  const [labsFisik, setLabs] = useState<Lab[]>(
    isFirebaseConfigured ? [] : LABS_SEED,
  );
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliah[]>([]);
  const [kelasList, setKelasList] = useState<KelasPraktikum[]>([]);
  // Ref agar fungsi yang dipanggil tepat setelah kelas dibuat tidak memakai daftar kelas yang basi.
  const kelasRef = useRef<KelasPraktikum[]>([]);
  kelasRef.current = kelasList;
  const labs = useMemo<Lab[]>(
    () => [...labsFisik, ...kelasList.map((k) => kelasKeLab(k, labsFisik))],
    [labsFisik, kelasList],
  );
  const [tagihan, setTagihan] = useState<Tagihan[]>([]);
  const [pembayaran, setPembayaran] = useState<Pembayaran[]>([]);
  const [keanggotaanLab, setKeanggotaanLab] = useState<Keanggotaan[]>(
    isFirebaseConfigured ? [] : KEANGGOTAAN_SEED,
  );
  const [tick, setTick] = useState<number>(0);
  const serverOffsetRef = useRef<number>(0);
  const sekarang = () => Date.now() + serverOffsetRef.current;

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // Tandai perangkat pernah login agar bahasa sesi terakhir tetap diingat saat buka ulang
  useEffect(() => {
    if (currentUser?.id) {
      void markLoggedIn();
    }
  }, [currentUser?.id, markLoggedIn]);

  // Menyimpan profil sementara saat proses registrasi berlangsung untuk mencegah
  // race condition antara createUserWithEmailAndPassword dan onAuthStateChanged
  const pendingRegisterUserRef = useRef<User | null>(null);

  // Token generasi autentikasi untuk mencegah ghost user race condition
  // ketika hasil getDoc lama baru selesai setelah logout atau ganti akun
  const authGenRef = useRef<number>(0);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearErrorAksi = useCallback(() => {
    setErrorAksi(null);
  }, []);

  const retrySync = useCallback(() => {
    setError(null);
    setSyncVersion((v) => v + 1);
  }, []);

  // ===========================================================================
  // 1. LISTENER AUTH & KOLEKSI PUBLIK (`sesi`) DENGAN TIMEOUT (9 DETIK)
  // ===========================================================================
  useEffect(() => {
    if (!isFirebaseConfigured) {
      initialLoadDoneRef.current = true;
      setLoading(false);
      return;
    }

    let cancelled = false;
    if (!initialLoadDoneRef.current) {
      setLoading(true);
    }
    let authReady = false;
    let sesiReady = false;

    const timeoutId = setTimeout(() => {
      if (!cancelled && (!authReady || !sesiReady)) {
        authReady = true;
        sesiReady = true;
        setError(
          msg(
            'Waktu muat sesi habis. Periksa koneksi internet Anda lalu coba lagi.',
            'Session loading timed out. Check your internet connection and try again.',
          ),
        );
        initialLoadDoneRef.current = true;
        setLoading(false);
      }
    }, AUTH_LOAD_TIMEOUT_MS);

    const checkReady = () => {
      if (!cancelled && authReady && sesiReady) {
        clearTimeout(timeoutId);
        initialLoadDoneRef.current = true;
        setLoading(false);
      }
    };

    const unsubscribeAuth = onAuthStateChanged(
      auth,
      async (fbUser: FirebaseUser | null) => {
        const myGen = ++authGenRef.current;

        if (!fbUser) {
          pendingRegisterUserRef.current = null;
          if (!cancelled && authGenRef.current === myGen) {
            setCurrentUser(null);
          }
          authReady = true;
          checkReady();
          return;
        }

        // Jika sedang dalam proses registrasi dan profil sudah disiapkan di ref,
        // gunakan profil tersebut selama setDoc sedang berjalan
        const pendingUser = pendingRegisterUserRef.current;
        if (pendingUser && pendingUser.id === fbUser.uid) {
          if (!cancelled && authGenRef.current === myGen) {
            setCurrentUser(pendingUser);
          }
          authReady = true;
          checkReady();
          return;
        }

        try {
          const userDoc = await getDoc(doc(db, 'users', fbUser.uid));

          // Cegah ghost user: pastikan tidak ada perubahan auth state selama await getDoc
          if (
            cancelled ||
            authGenRef.current !== myGen ||
            auth.currentUser?.uid !== fbUser.uid
          ) {
            return;
          }

          if (userDoc.exists()) {
            const data = userDoc.data();
            if (!['asisten', 'praktikan', 'aslab'].includes(data.peran)) {
              await signOut(auth);
              setCurrentUser(null);
              setError(
                msg(
                  'Profil pengguna tidak ditemukan.',
                  'User profile not found.',
                ),
              );
            } else {
              setCurrentUser({
                id: fbUser.uid,
                nama: data.nama || fbUser.displayName || 'Pengguna TapIn',
                email: data.email || fbUser.email || '',
                nim: data.nim || undefined,
                kelas: data.kelas || undefined,
                peran: data.peran,
              });
              setError(null);
            }
          } else if (
            pendingRegisterUserRef.current &&
            pendingRegisterUserRef.current.id === fbUser.uid
          ) {
            setCurrentUser(pendingRegisterUserRef.current);
          } else {
            // Fail closed: akun Auth tanpa dokumen profil di koleksi `users` ditolak
            await signOut(auth);
            setCurrentUser(null);
            setError(
              msg(
                'Profil pengguna tidak ditemukan.',
                'User profile not found.',
              ),
            );
          }
        } catch (err: any) {
          if (
            !cancelled &&
            authGenRef.current === myGen &&
            auth.currentUser?.uid === fbUser.uid
          ) {
            if (
              pendingRegisterUserRef.current &&
              pendingRegisterUserRef.current.id === fbUser.uid
            ) {
              setCurrentUser(pendingRegisterUserRef.current);
            } else {
              setError(
                terjemahkanErrorFirestore(
                  err,
                  'Gagal memuat profil pengguna dari server.',
                  'Failed to load user profile from server.',
                ),
              );
            }
          }
        } finally {
          authReady = true;
          checkReady();
        }
      },
    );

    // Sesi praktikum bersifat public read di firestore.rules
    const sesiQuery = query(collection(db, 'sesi'));
    const unsubscribeSesi = onSnapshot(
      sesiQuery,
      (snapshot) => {
        if (cancelled) return;
        const liveSesi: Sesi[] = snapshot.docs.map((docSnap) =>
          mapSesi(docSnap.id, docSnap.data()),
        );
        setSesi(liveSesi);
        sesiReady = true;
        checkReady();
      },
      (err) => {
        if (cancelled) return;
        setError(
          terjemahkanErrorFirestore(
            err,
            'Gagal memuat jadwal sesi praktikum.',
            'Failed to load practicum session schedule.',
          ),
        );
        sesiReady = true;
        checkReady();
      },
    );

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      unsubscribeAuth();
      unsubscribeSesi();
    };
  }, [syncVersion]);

  // ===========================================================================
  // 2. LISTENER KOLEKSI TERAUTENTIKASI (`users`, `labs`, `kehadiran`, `izin`)
  // Dipasang hanya setelah pengguna login & disesuaikan perannya (privasi rules)
  // ===========================================================================
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    if (!currentUser?.id) {
      setKehadiran([]);
      setIzin([]);
      setUsers([]);
      setLabs([]);
      setTagihan([]);
      setPembayaran([]);
      setKeanggotaanLab([]);
      return;
    }

    const uid = currentUser.id;
    const isAsistenRole = currentUser.peran === 'asisten' || currentUser.peran === 'aslab';

    // Sinkronisasi dokumen profil pengguna aktif secara real-time
    const unsubscribeSelf = onSnapshot(
      doc(db, 'users', uid),
      (docSnap) => {
        if (!docSnap.exists()) return;
        const d = docSnap.data();
        if (!['asisten', 'praktikan', 'aslab'].includes(d.peran)) return;
        setCurrentUser((prev) => {
          if (!prev || prev.id !== uid) return prev;
          return {
            id: uid,
            nama: d.nama || prev.nama,
            email: d.email || prev.email,
            nim: d.nim || undefined,
            kelas: d.kelas || undefined,
            peran: d.peran,
          };
        });
      },
      () => { },
    );

    // Asisten membaca daftar pengguna untuk kebutuhan rekap; praktikan hanya membaca profilnya sendiri
    let unsubscribeUsers: (() => void) | null = null;
    if (isAsistenRole) {
      const usersQuery = query(collection(db, 'users'));
      unsubscribeUsers = onSnapshot(
        usersQuery,
        (snapshot) => {
          const liveUsers: User[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              nama: d.nama || 'Pengguna TapIn',
              email: d.email || '',
              nim: d.nim || undefined,
              kelas: d.kelas || undefined,
              peran: d.peran === 'asisten' || d.peran === 'aslab' ? d.peran : 'praktikan',
              pushToken: d.pushToken || undefined,
            };
          });
          setUsers(liveUsers);
        },
        (err) => {
          setError(
            terjemahkanErrorFirestore(
              err,
              'Gagal menyinkronkan daftar pengguna.',
            ),
          );
        },
      );
    } else {
      setUsers([currentUser]);
    }

    const unsubscribeLabs = onSnapshot(
      collection(db, 'labs'),
      (snapshot) => {
        setLabs(
          snapshot.docs
            .map((d) => mapLab(d.id, d.data()))
            .sort((a, b) => a.nama.localeCompare(b.nama)),
        );
      },
      (err) => {
        setError(
          terjemahkanErrorFirestore(err, 'Gagal memuat data laboratorium.'),
        );
      },
    );
    const unsubscribeMataKuliah = onSnapshot(
      collection(db, 'mataKuliah'),
      (snapshot) => {
        setMataKuliahList(
          snapshot.docs
            .map((d) => mapMataKuliah(d.id, d.data()))
            .sort((a, b) => a.nama.localeCompare(b.nama)),
        );
      },
      (err) => {
        setError(terjemahkanErrorFirestore(err, 'Gagal memuat data mata kuliah.'));
      },
    );
    const unsubscribeKelas = onSnapshot(
      collection(db, 'kelasPraktikum'),
      (snapshot) => {
        setKelasList(
          snapshot.docs
            .map((d) => mapKelasPraktikum(d.id, d.data()))
            .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas)),
        );
      },
      (err) => {
        setError(terjemahkanErrorFirestore(err, 'Gagal memuat data kelas praktikum.'));
      },
    );

    // Asisten menyinkronkan seluruh kehadiran; praktikan hanya menyinkronkan kehadirannya sendiri
    const kehadiranQuery = isAsistenRole
      ? query(collection(db, 'kehadiran'))
      : query(collection(db, 'kehadiran'), where('praktikanId', '==', uid));

    const unsubscribeKehadiran = onSnapshot(
      kehadiranQuery,
      (snapshot) => {
        const liveKehadiran: Kehadiran[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            sesiId: d.sesiId || '',
            praktikanId: d.praktikanId || '',
            namaPraktikan: d.namaPraktikan || undefined,
            nimPraktikan: d.nimPraktikan || undefined,
            kelasPraktikan: d.kelasPraktikan || undefined,
            waktuHadir: d.waktuHadir || '',
            lat: typeof d.lat === 'number' ? d.lat : undefined,
            lng: typeof d.lng === 'number' ? d.lng : undefined,
            jarak: typeof d.jarak === 'number' ? d.jarak : undefined,
            akurasi: typeof d.akurasi === 'number' ? d.akurasi : undefined,
            statusKehadiran:
              d.statusKehadiran === 'TERLAMBAT' || d.statusKehadiran === 'TEPAT_WAKTU'
                ? d.statusKehadiran
                : undefined,
            menitTerlambat: typeof d.menitTerlambat === 'number' ? d.menitTerlambat : undefined,
            tagihanId: typeof d.tagihanId === 'string' ? d.tagihanId : undefined,
          };
        });
        setKehadiran(liveKehadiran);
      },
      (err) => {
        setError(
          terjemahkanErrorFirestore(
            err,
            'Gagal menyinkronkan data kehadiran secara real-time.',
          ),
        );
      },
    );

    // Asisten menyinkronkan seluruh izin; praktikan hanya menyinkronkan izinnya sendiri
    const izinQuery = isAsistenRole
      ? query(collection(db, 'izin'))
      : query(collection(db, 'izin'), where('praktikanId', '==', uid));

    const unsubscribeIzin = onSnapshot(
      izinQuery,
      (snapshot) => {
        const liveIzin: Izin[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const waktuKeputusan = d.waktuKeputusan || d.reviewedAt || undefined;
          return {
            id: docSnap.id,
            sesiId: d.sesiId || '',
            praktikanId: d.praktikanId || '',
            namaPraktikan: d.namaPraktikan || undefined,
            nimPraktikan: d.nimPraktikan || undefined,
            kelasPraktikan: d.kelasPraktikan || undefined,
            alasan: d.alasan || '',
            kategoriAi: d.kategoriAi || 'Belum Terklasifikasi',
            ringkasanAi: d.ringkasanAi || undefined,
            status: d.status || 'MENUNGGU',
            waktuPengajuan: d.waktuPengajuan || '',
            waktuKeputusan,
            reviewedAt: d.reviewedAt || waktuKeputusan,
            reviewedBy: d.reviewedBy || undefined,
            sentimenAi: d.sentimenAi || undefined,
            aiFallback: d.aiFallback === true ? true : undefined,
          };
        });
        setIzin(liveIzin);
      },
      (err) => {
        setError(
          terjemahkanErrorFirestore(
            err,
            'Gagal menyinkronkan data perizinan secara real-time.',
          ),
        );
      },
    );
    const tagihanQuery = isAsistenRole
      ? query(collection(db, 'tagihan'))
      : query(collection(db, 'tagihan'), where('praktikanId', '==', uid));
    const unsubscribeTagihan = onSnapshot(
      tagihanQuery,
      (snapshot) => {
        setTagihan(snapshot.docs.map((d) => mapTagihan(d.id, d.data())));
      },
      (err) => {
        setError(terjemahkanErrorFirestore(err, 'Gagal menyinkronkan data tagihan.'));
      },
    );

    const pembayaranQuery = isAsistenRole
      ? query(collection(db, 'pembayaran'))
      : query(collection(db, 'pembayaran'), where('praktikanId', '==', uid));
    const keanggotaanQuery = isAsistenRole
      ? query(collection(db, 'keanggotaanKelas'))
      : query(collection(db, 'keanggotaanKelas'), where('uid', '==', uid));
    const unsubscribeKeanggotaan = onSnapshot(
      keanggotaanQuery,
      (snapshot) => {
        setKeanggotaanLab(snapshot.docs.map((d) => mapKeanggotaanKelas(d.id, d.data())));
      },
      (err) => {
        setError(terjemahkanErrorFirestore(err, 'Gagal menyinkronkan keanggotaan lab.'));
      },
    );
    const unsubscribePembayaran = onSnapshot(
      pembayaranQuery,
      (snapshot) => {
        setPembayaran(snapshot.docs.map((d) => mapPembayaran(d.id, d.data())));
      },
      (err) => {
        setError(terjemahkanErrorFirestore(err, 'Gagal menyinkronkan data pembayaran.'));
      },
    );
    return () => {
      unsubscribeSelf();
      if (unsubscribeUsers) unsubscribeUsers();
      unsubscribeLabs();
      unsubscribeKehadiran();
      unsubscribeIzin();
      unsubscribeTagihan();
      unsubscribePembayaran();
      unsubscribeKeanggotaan();
      unsubscribeMataKuliah();
      unsubscribeKelas();
    };
  }, [currentUser?.id, currentUser?.peran, syncVersion]);

  // Gabungkan daftar users dari koleksi `users` dengan fallback denormalisasi
  // dari dokumen `kehadiran` & `izin` agar tampilan Asisten tidak pernah kehilangan nama/NIM
  const mergedUsers = useMemo<User[]>(() => {
    const map = new Map<string, User>();
    for (const u of users) {
      map.set(u.id, u);
    }
    if (currentUser) {
      map.set(currentUser.id, currentUser);
    }
    for (const k of kehadiran) {
      if (k.praktikanId && !map.has(k.praktikanId) && k.namaPraktikan) {
        map.set(k.praktikanId, {
          id: k.praktikanId,
          nama: k.namaPraktikan,
          nim: k.nimPraktikan,
          kelas: k.kelasPraktikan,
          peran: 'praktikan',
        });
      }
    }
    for (const i of izin) {
      if (i.praktikanId && !map.has(i.praktikanId) && i.namaPraktikan) {
        map.set(i.praktikanId, {
          id: i.praktikanId,
          nama: i.namaPraktikan,
          nim: i.nimPraktikan,
          kelas: i.kelasPraktikan,
          peran: 'praktikan',
        });
      }
    }
    return Array.from(map.values());
  }, [users, currentUser, kehadiran, izin]);

  // ===========================================================================
  // FUNGSI AUTENTIKASI
  // ===========================================================================

  const login = (userId: string) => {
    const userDitemukan = mergedUsers.find((u) => u.id === userId);
    if (userDitemukan) {
      setCurrentUser(userDitemukan);
    }
  };

  const loginWithEmail = async (
    emailInput: string,
    passwordInput: string,
  ): Promise<AuthResult> => {
    const cleanEmail = emailInput.trim().toLowerCase();
    // Jangan trim password agar spasi yang disengaja di awal/akhir tidak berubah diam-diam
    const rawPassword = passwordInput;

    if (!cleanEmail || rawPassword.length === 0) {
      return {
        ok: false,
        alasan: msg(
          'Email dan kata sandi tidak boleh kosong.',
          'Email and password cannot be empty.',
        ),
      };
    }

    if (isFirebaseConfigured) {
      try {
        const userCredential = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          rawPassword,
        );
        const fbUid = userCredential.user.uid;

        const userDoc = await getDoc(doc(db, 'users', fbUid));

        // Cegah ghost user apabila sesi sudah berganti saat menunggu getDoc.
        // Jangan bandingkan authGenRef di sini: onAuthStateChanged juga
        // menaikkan generasi untuk sign-in ini, sehingga login akan menolak
        // keberhasilannya sendiri ("Sesi autentikasi berubah"). Pengecekan uid
        // sudah menutup kasus logout dan ganti akun saat getDoc berjalan.
        if (auth.currentUser?.uid !== fbUid) {
          return {
            ok: false,
            alasan: 'Sesi autentikasi berubah. Silakan coba masuk kembali.',
          };
        }

        // Fail closed jika dokumen profil users/{uid} tidak ada atau peran tidak valid
        if (!userDoc.exists()) {
          await signOut(auth);
          setCurrentUser(null);
          return {
            ok: false,
            alasan: 'Profil pengguna tidak ditemukan.',
          };
        }

        const d = userDoc.data();
        if (!['asisten', 'praktikan', 'aslab'].includes(d.peran)) {
          await signOut(auth);
          setCurrentUser(null);
          return {
            ok: false,
            alasan: 'Profil pengguna tidak ditemukan.',
          };
        }

        const peranAkun: Peran = d.peran;

        const userProfil: User = {
          id: fbUid,
          nama: d.nama || userCredential.user.displayName || 'Pengguna TapIn',
          email: d.email || cleanEmail,
          nim: d.nim || undefined,
          kelas: d.kelas || undefined,
          peran: peranAkun,
        };

        setCurrentUser(userProfil);
        setError(null);
        return { ok: true, user: userProfil };
      } catch (err: any) {
        let pesan = msg(
          'Gagal masuk. Periksa kembali email dan kata sandi Anda.',
          'Sign in failed. Please check your email and password.',
        );
        if (
          err?.code === 'auth/invalid-credential' ||
          err?.code === 'auth/invalid-login-credentials' ||
          err?.code === 'auth/wrong-password' ||
          err?.code === 'auth/user-not-found'
        ) {
          pesan = msg(
            'Email atau kata sandi salah.',
            'Incorrect email or password.',
          );
        } else if (
          err?.code === 'auth/invalid-email' ||
          err?.code === 'auth/missing-email'
        ) {
          pesan = msg(
            'Format alamat email tidak valid.',
            'Invalid email address format.',
          );
        } else if (err?.code === 'auth/too-many-requests') {
          pesan = msg(
            'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.',
            'Too many attempts. Please try again later.',
          );
        } else if (err?.code === 'auth/user-disabled') {
          pesan = msg(
            'Akun ini telah dinonaktifkan.',
            'This account has been disabled.',
          );
        } else if (err?.code === 'auth/network-request-failed') {
          pesan = msg(
            'Tidak dapat terhubung ke server Firebase. Periksa koneksi internetmu.',
            'Cannot connect to Firebase server. Please check your internet connection.',
          );
        }
        return { ok: false, alasan: pesan };
      }
    }

    // Fallback mode dummy / lokal (ketika .env belum dikonfigurasi)
    const userDitemukan = users.find(
      (u) => u.email?.toLowerCase() === cleanEmail,
    );

    // Samakan dengan mode Firebase: jangan bedakan email tidak dikenal dari
    // kata sandi salah agar keberadaan akun tidak bisa ditebak.
    if (!userDitemukan) {
      return {
        ok: false,
        alasan: msg(
          'Email atau kata sandi salah.',
          'Incorrect email or password.',
        ),
      };
    }

    setCurrentUser(userDitemukan);
    return { ok: true, user: userDitemukan };
  };

  const registerUser = async (
    payload: RegisterPayload,
  ): Promise<AuthResult> => {
    const cleanNama = payload.nama.trim();
    const cleanEmail = payload.email.trim().toLowerCase();
    // Jangan trim password agar karakter spasi pengguna tidak terpotong diam-diam
    const rawPassword = payload.password;
    const cleanNim = (payload.nim || '').trim();
    const cleanKelas = (payload.kelas || '').trim().toUpperCase();

    if (!cleanNama || !cleanEmail || rawPassword.length === 0) {
      return {
        ok: false,
        alasan: msg(
          'Nama, email, dan kata sandi wajib diisi.',
          'Name, email, and password are required.',
        ),
      };
    }

    if (payload.peran === 'praktikan' && (!cleanNim || !cleanKelas)) {
      return {
        ok: false,
        alasan: msg(
          'NIM dan Kelas wajib diisi untuk praktikan.',
          'Student ID (NIM) and Class are required for students.',
        ),
      };
    }

    if (rawPassword.length < 6) {
      return {
        ok: false,
        alasan: msg(
          'Kata sandi minimal 6 karakter.',
          'Password must be at least 6 characters.',
        ),
      };
    }

    if (isFirebaseConfigured) {
      try {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          cleanEmail,
          rawPassword,
        );
        const fbUid = userCredential.user.uid;

        const userObj: User = {
          id: fbUid,
          nama: cleanNama,
          email: cleanEmail,
          peran: payload.peran,
          nim: cleanNim || undefined,
          kelas: payload.peran === 'praktikan' ? cleanKelas : undefined,
        };

        // Simpan ke ref terlebih dahulu agar onAuthStateChanged tidak menimpa
        // peran pengguna sebelum dokumen Firestore selesai ditulis
        pendingRegisterUserRef.current = userObj;

        const dataDoc = {
          nama: cleanNama,
          email: cleanEmail,
          peran: payload.peran,
          nim: cleanNim,
          kelas: payload.peran === 'praktikan' ? cleanKelas : '',
          createdAt: serverTimestamp(),
        };

        try {
          await setDoc(doc(db, 'users', fbUid), dataDoc);
        } catch (firestoreErr: any) {
          // Rollback akun Firebase Auth yatim (orphan) jika penulisan profil ke Firestore gagal
          pendingRegisterUserRef.current = null;
          setCurrentUser(null);
          try {
            await deleteUser(userCredential.user);
          } catch {
            try {
              await signOut(auth);
            } catch { }
          }

          const isPermissionDenied = String(firestoreErr?.code || '')
            .toLowerCase()
            .includes('permission-denied');
          if (isPermissionDenied && payload.peran === 'asisten') {
            return {
              ok: false,
              alasan: msg(
                'Pendaftaran mandiri hanya untuk Praktikan. Akun Asisten dibuat melalui Admin/Console.',
                'Self-registration is only for Students. Assistant accounts are provisioned via Admin/Console.',
              ),
            };
          }

          return {
            ok: false,
            alasan: terjemahkanErrorFirestore(
              firestoreErr,
              'Gagal menyimpan profil pengguna ke database. Silakan coba lagi.',
              'Failed to save user profile to database. Please try again.',
            ),
          };
        }

        pendingRegisterUserRef.current = null;
        setCurrentUser(userObj);
        setError(null);
        return { ok: true, user: userObj };
      } catch (err: any) {
        pendingRegisterUserRef.current = null;
        let pesan = msg(
          'Gagal mendaftarkan akun.',
          'Failed to register account.',
        );
        if (err?.code === 'auth/email-already-in-use') {
          pesan = msg(
            'Email ini sudah terdaftar. Silakan masuk.',
            'This email is already registered. Please sign in.',
          );
        } else if (err?.code === 'auth/invalid-email') {
          pesan = msg(
            'Format alamat email tidak valid.',
            'Invalid email address format.',
          );
        } else if (err?.code === 'auth/weak-password') {
          pesan = msg(
            'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.',
            'Password is too weak. Use at least 6 characters.',
          );
        } else if (err?.code === 'auth/network-request-failed') {
          pesan = msg(
            'Tidak dapat terhubung ke server. Periksa koneksi internetmu.',
            'Cannot connect to server. Please check your internet connection.',
          );
        }
        return { ok: false, alasan: pesan };
      }
    }

    // Fallback mode dummy / lokal
    const sudahAda = users.some((u) => u.email?.toLowerCase() === cleanEmail);
    if (sudahAda) {
      return {
        ok: false,
        alasan: msg(
          'Email ini sudah terdaftar. Silakan masuk.',
          'This email is already registered. Please sign in.',
        ),
      };
    }

    const idBaru = `user-${Date.now()}`;
    const userBaru: User = {
      id: idBaru,
      nama: cleanNama,
      email: cleanEmail,
      peran: payload.peran,
      nim: cleanNim || undefined,
      kelas: payload.peran === 'praktikan' ? cleanKelas : undefined,
    };

    setUsers((prev) => [...prev, userBaru]);
    setCurrentUser(userBaru);
    return { ok: true, user: userBaru };
  };

  const logout = async (): Promise<LogoutResult> => {
    if (isFirebaseConfigured && currentUser?.id && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', currentUser.id), { pushToken: deleteField() });
      } catch (err: any) {
        const alasan = terjemahkanErrorFirestore(
          err,
          'Gagal menghapus token notifikasi. Periksa koneksi internet Anda lalu coba keluar lagi.',
          'Failed to remove the notification token. Check your internet connection and try again.',
        );
        setError(alasan);
        return { ok: false, alasan };
      }
    }
    pendingRegisterUserRef.current = null;
    authGenRef.current += 1;
    if (isFirebaseConfigured) {
      try {
        await signOut(auth);
      } catch (err: any) {
        const alasan = terjemahkanErrorFirestore(
          err,
          'Gagal keluar dari akun. Periksa koneksi internet Anda.',
          'Failed to log out. Check your internet connection.',
        );
        setError(alasan);
        return { ok: false, alasan };
      }
    }
    setCurrentUser(null);
    setError(null);
    return { ok: true };
  };

  // ===========================================================================
  // FUNGSI KELOLA SESI PRAKTIKUM (CRUD ASISTEN)
  // ===========================================================================

  const getStatusEfektif = (s: Sesi): StatusSesi =>
    hitungStatusEfektif(s, sekarang());

  const bacaSesi = async (sesiId: string): Promise<Sesi | undefined> => {
    if (!isFirebaseConfigured) return sesi.find((s) => s.id === sesiId);
    const snap = await getDoc(doc(db, 'sesi', sesiId));
    return snap.exists() ? mapSesi(snap.id, snap.data()) : undefined;
  };

  const adalahPengelolaSesi = () =>
    currentUser?.peran === 'asisten' || currentUser?.peran === 'aslab';

  // Buka sesi secara atomik: status dibaca dan ditulis dalam satu transaksi,
  // sehingga dua asprak yang menekan tombol bersamaan tidak saling menimpa.
  // bolehSudahDibuka hanya true untuk reopenSession (memperbarui QR sesi yang sudah dibuka).
  const bukaSesiAtomik = async (
    sesiId: string,
    bolehSudahDibuka: boolean,
  ): Promise<HasilAksi> => {
    if (!currentUser || !adalahPengelolaSesi()) {
      return { ok: false, alasan: 'TIDAK_BERHAK' };
    }
    type Hasil =
      | { ok: true; target: Sesi; qrToken: string; qrExpiresAt: number }
      | { ok: false; alasan: AlasanAksi };
    try {
      const now = sekarang();
      const periksa = (cur: Sesi): AlasanAksi | null => {
        if (cur.status === 'DIBUKA' && !bolehSudahDibuka) return 'SUDAH_DIBUKA';
        const alasan = alasanTidakBisaDibuka(cur, now);
        if (alasan) return alasan;
        if (!dalamJamOperasional(cur)) return 'DI_LUAR_JAM_OPERASIONAL';
        return null;
      };

      let hasil: Hasil;
      if (isFirebaseConfigured) {
        const ref = doc(db, 'sesi', sesiId);
        hasil = await runTransaction<Hasil>(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
          const cur = mapSesi(snap.id, snap.data());
          const alasan = periksa(cur);
          if (alasan) return { ok: false, alasan };
          const qrToken = buatQrToken();
          const qrExpiresAt = hitungQrExpiresAt(cur, now);
          const patch: Record<string, unknown> = {
            status: 'DIBUKA',
            qrToken,
            qrExpiresAt,
            dibukaOleh: currentUser.id,
          };
          // Grace period berpatokan pada pembukaan pertama. Reopen/renew hanya
          // memperbarui QR sehingga tidak boleh menggeser batas keterlambatan.
          if (cur.status !== 'DIBUKA' && typeof cur.dibukaPada !== 'number') {
            patch.dibukaPada = now;
          }
          tx.update(ref, patch);
          return { ok: true, target: cur, qrToken, qrExpiresAt };
        });
      } else {
        const cur = sesi.find((s) => s.id === sesiId);
        if (!cur) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
        const alasan = periksa(cur);
        if (alasan) return { ok: false, alasan };
        const qrToken = buatQrToken();
        const qrExpiresAt = hitungQrExpiresAt(cur, now);
        const patch: Partial<Sesi> = {
          status: 'DIBUKA',
          qrToken,
          qrExpiresAt,
          dibukaOleh: currentUser.id,
        };
        // Sama seperti jalur Firestore: hanya transisi menjadi DIBUKA yang
        // mencatat waktu buka sebagai acuan grace period.
        if (cur.status !== 'DIBUKA' && typeof cur.dibukaPada !== 'number') {
          patch.dibukaPada = now;
        }
        setSesi((prev) =>
          prev.map((s) => (s.id === sesiId ? { ...s, ...patch } : s)),
        );
        hasil = { ok: true, target: cur, qrToken, qrExpiresAt };
      }

      if (!hasil.ok) return hasil;
      // Notifikasi hanya dikirim setelah transaksi berhasil dan hanya untuk pembukaan pertama.
      const { target, qrToken, qrExpiresAt } = hasil;
      const notifOk =
        target.status === 'DIBUKA'
          ? true
          : await aman(() =>
            notifySesiDibuka({ ...target, status: 'DIBUKA', qrToken, qrExpiresAt }),
          );
      return { ok: true, notifGagal: !notifOk };
    } catch (err: any) {
      setError(terjemahkanErrorFirestore(err, 'Gagal membuka sesi praktikum.'));
      return { ok: false, alasan: 'JARINGAN' };
    }
  };

  const openSession = (sesiId: string): Promise<HasilAksi> =>
    bukaSesiAtomik(sesiId, false);

  const renewSessionQr = async (sesiId: string): Promise<HasilAksi> => {
    if (!currentUser || currentUser.peran !== 'asisten') {
      return { ok: false, alasan: 'TIDAK_BERHAK' };
    }
    try {
      const target = await bacaSesi(sesiId);
      if (!target) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
      const now = sekarang();
      if (target.status === 'SELESAI') {
        return { ok: false, alasan: 'SESI_SUDAH_DITUTUP' };
      }
      if (sudahLewat(target, now)) {
        return { ok: false, alasan: 'WAKTU_HABIS' };
      }
      if (hitungStatusEfektif(target, now) !== 'DIBUKA') {
        return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
      }
      const qrToken = buatQrToken();
      const qrExpiresAt = hitungQrExpiresAt(target, now);
      if (isFirebaseConfigured) {
        await updateDoc(doc(db, 'sesi', sesiId), { qrToken, qrExpiresAt });
      } else {
        setSesi((prev) =>
          prev.map((s) =>
            s.id === sesiId ? { ...s, qrToken, qrExpiresAt } : s,
          ),
        );
      }
      return { ok: true };
    } catch (err: any) {
      setError(
        terjemahkanErrorFirestore(err, 'Gagal memperbarui QR presensi.'),
      );
      return { ok: false, alasan: 'JARINGAN' };
    }
  };

  const closeSession = async (sesiId: string): Promise<HasilAksi> => {
    if (!currentUser || !adalahPengelolaSesi()) {
      return { ok: false, alasan: 'TIDAK_BERHAK' };
    }
    try {
      if (isFirebaseConfigured) {
        const ref = doc(db, 'sesi', sesiId);
        return await runTransaction<HasilAksi>(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
          if (snap.data().status === 'SELESAI') {
            return { ok: false, alasan: 'SUDAH_DITUTUP' };
          }
          tx.update(ref, { status: 'SELESAI', ditutupOleh: currentUser.id });
          return { ok: true };
        });
      }
      const cur = sesi.find((s) => s.id === sesiId);
      if (!cur) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
      if (cur.status === 'SELESAI') return { ok: false, alasan: 'SUDAH_DITUTUP' };
      setSesi((prev) =>
        prev.map((s) =>
          s.id === sesiId
            ? { ...s, status: 'SELESAI', ditutupOleh: currentUser.id }
            : s,
        ),
      );
      return { ok: true };
    } catch (err: any) {
      setError(terjemahkanErrorFirestore(err, 'Gagal menutup sesi praktikum.'));
      return { ok: false, alasan: 'JARINGAN' };
    }
  };

  const reopenSession = async (sesiId: string): Promise<HasilAksi> => {
    try {
      const target = await bacaSesi(sesiId);
      if (!target) return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
      if (hitungStatusEfektif(target, sekarang()) === 'SELESAI') {
        return { ok: false, alasan: 'SESI_SUDAH_DITUTUP' };
      }
      return bukaSesiAtomik(sesiId, true);
    } catch (err: any) {
      setError(
        terjemahkanErrorFirestore(err, 'Gagal membuka kembali sesi praktikum.'),
      );
      return { ok: false, alasan: 'JARINGAN' };
    }
  };

  const createSession = async (input: SesiInput): Promise<HasilSimpan> => {
    if (currentUser?.peran !== 'aslab') {
      return { ok: false, alasan: 'Hanya aslab yang dapat menambahkan sesi.' };
    }

    setErrorAksi(null);

    const cek = validasiJadwal(input, sekarang());
    if (!cek.ok) {
      return { ok: false, alasan: cek.alasan };
    }

    const labDipilih = labs.find((l) => l.id === input.labId);

    const bentrok = cariBentrokJadwal(
      {
        tanggal: input.tanggal.trim(),
        jamMulai: input.jamMulai.trim(),
        jamSelesai: input.jamSelesai.trim(),
        kelas: input.kelas,
        labId: input.labId,
        lab: labDipilih?.ruanganLab ?? labDipilih?.nama ?? input.lab,
        asistenId: currentUser.id,
      },
      sesi,
    );
    if (!bentrok.ok) {
      return { ok: false, alasan: bentrok.alasan };
    }

    const kelasSesi = input.kelasId ? kelasList.find((k) => k.id === input.kelasId) : undefined;
    const asprakIdsSesi =
      input.asprakIds && input.asprakIds.length > 0
        ? input.asprakIds
        : kelasSesi && kelasSesi.asprakIds.length > 0
          ? kelasSesi.asprakIds
          : [input.asistenId || currentUser.id];
    const mataKuliahIdSesi = input.mataKuliahId ?? kelasSesi?.mataKuliahId;
    const sesiBaruData = {
      namaPraktikum: input.namaPraktikum.trim(),
      topik: (input.topik || '').trim(),
      kelas: input.kelas.trim().toUpperCase(),
      lab: labDipilih?.ruanganLab ?? labDipilih?.nama ?? (input.lab ?? '').trim(),
      labId: input.labId || '',
      tanggal: input.tanggal.trim(),
      jamMulai: input.jamMulai.trim(),
      jamSelesai: input.jamSelesai.trim(),
      kapasitas: input.kapasitas || 30,
      asistenId: asprakIdsSesi[0],
      asprakIds: asprakIdsSesi,
      graceMenit: input.graceMenit ?? kelasSesi?.graceMenit ?? GRACE_DEFAULT,
      dendaNominal: input.dendaNominal ?? kelasSesi?.dendaNominal ?? DENDA_DEFAULT,
      ...(mataKuliahIdSesi ? { mataKuliahId: mataKuliahIdSesi } : {}),
      ...(input.kelasId ? { kelasId: input.kelasId } : {}),
      ...(input.pertemuanKe ? { pertemuanKe: input.pertemuanKe } : {}),
      status: 'TERJADWAL' as const,
      deskripsi: input.deskripsi.trim(),
    };

    if (isFirebaseConfigured) {
      try {
        const ref = input.id ? doc(db, 'sesi', input.id) : doc(collection(db, 'sesi'));
        await setDoc(ref, sesiBaruData);
        return { ok: true, sesi: { id: ref.id, ...sesiBaruData } };
      } catch (err: any) {
        return {
          ok: false,
          alasan: terjemahkanErrorFirestore(
            err,
            'Gagal menambahkan sesi praktikum baru. Periksa koneksi Anda.',
          ),
        };
      }
    }

    const sesiBaru: Sesi = {
      id: input.id ?? `sesi-${Date.now()}`,
      ...sesiBaruData,
    };
    setSesi((prev) => [sesiBaru, ...prev]);
    return { ok: true, sesi: sesiBaru };
  };

  // Menulis banyak sesi (pertemuan 1..N satu kelas) dalam satu batch.
  // Tiap sesi divalidasi seperti createSession; yang tidak lolos dilewati dan
  // dilaporkan, supaya kegagalan tidak diam-diam.
  const createSesiBulk = async (items: SesiInput[]): Promise<HasilSesiBulk> => {
    if (currentUser?.peran !== 'aslab') {
      return { ok: false, alasan: 'Hanya aslab yang dapat menambahkan sesi.' };
    }
    if (items.length === 0) return { ok: true, dibuat: 0, dilewati: [] };
    setErrorAksi(null);

    const kelasId = items[0].kelasId;
    let kelasSesi = kelasId ? kelasRef.current.find((k) => k.id === kelasId) : undefined;
    if (!kelasSesi && kelasId && isFirebaseConfigured) {
      // Kelas baru dibuat: snapshot listener bisa belum sampai. Baca langsung.
      try {
        const snapKelas = await getDoc(doc(db, 'kelasPraktikum', kelasId));
        if (snapKelas.exists()) {
          kelasSesi = mapKelasPraktikum(snapKelas.id, snapKelas.data());
        }
      } catch {
        // dilanjutkan dengan nilai dari input
      }
    }

    const diterima: Sesi[] = [];
    const dilewati: { tanggal: string; alasan: string }[] = [];
    const batch = isFirebaseConfigured ? writeBatch(db) : null;

    for (const input of items) {
      const cek = validasiJadwal(input, sekarang());
      if (!cek.ok) {
        dilewati.push({ tanggal: input.tanggal, alasan: cek.alasan });
        continue;
      }
      const labDipilih = labs.find((l) => l.id === input.labId);
      const bentrok = cariBentrokJadwal(
        {
          tanggal: input.tanggal.trim(),
          jamMulai: input.jamMulai.trim(),
          jamSelesai: input.jamSelesai.trim(),
          kelas: input.kelas,
          labId: input.labId,
          lab: labDipilih?.ruanganLab ?? labDipilih?.nama ?? input.lab,
          asistenId: currentUser.id,
        },
        [...sesi, ...diterima],
      );
      if (!bentrok.ok) {
        dilewati.push({ tanggal: input.tanggal, alasan: bentrok.alasan });
        continue;
      }
      const asprakIdsSesi =
        input.asprakIds && input.asprakIds.length > 0
          ? input.asprakIds
          : kelasSesi && kelasSesi.asprakIds.length > 0
            ? kelasSesi.asprakIds
            : [input.asistenId || currentUser.id];
      const mataKuliahIdSesi = input.mataKuliahId ?? kelasSesi?.mataKuliahId;
      const data = {
        namaPraktikum: input.namaPraktikum.trim(),
        topik: (input.topik || '').trim(),
        kelas: input.kelas.trim().toUpperCase(),
        lab: labDipilih?.ruanganLab ?? labDipilih?.nama ?? (input.lab ?? '').trim(),
        labId: input.labId || '',
        tanggal: input.tanggal.trim(),
        jamMulai: input.jamMulai.trim(),
        jamSelesai: input.jamSelesai.trim(),
        kapasitas: input.kapasitas || 30,
        asistenId: asprakIdsSesi[0],
        asprakIds: asprakIdsSesi,
        graceMenit: input.graceMenit ?? kelasSesi?.graceMenit ?? GRACE_DEFAULT,
        dendaNominal: input.dendaNominal ?? kelasSesi?.dendaNominal ?? DENDA_DEFAULT,
        ...(mataKuliahIdSesi ? { mataKuliahId: mataKuliahIdSesi } : {}),
        ...(input.kelasId ? { kelasId: input.kelasId } : {}),
        ...(input.pertemuanKe ? { pertemuanKe: input.pertemuanKe } : {}),
        status: 'TERJADWAL' as const,
        deskripsi: input.deskripsi.trim(),
      };
      if (batch) {
        const ref = input.id ? doc(db, 'sesi', input.id) : doc(collection(db, 'sesi'));
        batch.set(ref, data);
        diterima.push({ id: ref.id, ...data });
      } else {
        diterima.push({ id: input.id ?? `sesi-${Date.now()}-${diterima.length}`, ...data });
      }
    }

    if (diterima.length === 0) return { ok: true, dibuat: 0, dilewati };
    try {
      if (batch) {
        await batch.commit();
      } else {
        setSesi((prev) => [...diterima, ...prev]);
      }
    } catch (err: any) {
      return {
        ok: false,
        alasan: terjemahkanErrorFirestore(
          err,
          'Gagal menulis sesi pertemuan. Periksa koneksi Anda.',
        ),
      };
    }
    return { ok: true, dibuat: diterima.length, dilewati };
  };

  const updateSession = async (
    sesiId: string,
    input: Partial<SesiInput>,
  ): Promise<HasilSimpan> => {
    if (currentUser?.peran !== 'aslab') {
      return { ok: false, alasan: 'Hanya aslab yang dapat mengubah sesi.' };
    }
    setErrorAksi(null);
    const target = sesi.find((s) => s.id === sesiId);
    if (target && getStatusEfektif(target) === 'SELESAI') {
      return { ok: false, alasan: 'Sesi yang sudah selesai tidak dapat diubah.' };
    }
    const patch: Record<string, any> = {};
    if (typeof input.namaPraktikum === 'string') {
      patch.namaPraktikum = input.namaPraktikum.trim();
    }
    if (typeof input.topik === 'string') patch.topik = input.topik.trim();
    if (typeof input.kelas === 'string') {
      patch.kelas = input.kelas.trim().toUpperCase();
    }
    if (typeof input.tanggal === 'string') patch.tanggal = input.tanggal.trim();
    if (typeof input.jamMulai === 'string') {
      patch.jamMulai = input.jamMulai.trim();
    }
    if (typeof input.jamSelesai === 'string') {
      patch.jamSelesai = input.jamSelesai.trim();
    }
    if (typeof input.deskripsi === 'string') {
      patch.deskripsi = input.deskripsi.trim();
    }
    if (typeof input.kapasitas === 'number') patch.kapasitas = input.kapasitas;
    if (typeof input.kelasId === 'string') patch.kelasId = input.kelasId;
    if (typeof input.pertemuanKe === 'number') patch.pertemuanKe = input.pertemuanKe;
    if (typeof input.lab === 'string') patch.lab = input.lab.trim();
    if (typeof input.labId === 'string') {
      patch.labId = input.labId;
      const l = labs.find((x) => x.id === input.labId);
      if (l) patch.lab = l.ruanganLab ?? l.nama;
    }

    const kunciJadwal = ['tanggal', 'jamMulai', 'jamSelesai'] as const;
    const jadwalBerubah =
      !!target && kunciJadwal.some((k) => k in patch && patch[k] !== target[k]);
    if (target && jadwalBerubah) {
      const cek = validasiJadwal({ ...target, ...patch }, sekarang());
      if (!cek.ok) {
        return { ok: false, alasan: cek.alasan };
      }
    }

    const kunciBentrok = ['tanggal', 'jamMulai', 'jamSelesai', 'kelas', 'lab', 'labId'] as const;
    const bentrokBerubah =
      !!target && kunciBentrok.some((k) => k in patch && patch[k] !== target[k]);
    if (target && bentrokBerubah) {
      const bentrok = cariBentrokJadwal({ ...target, ...patch }, sesi, sesiId);
      if (!bentrok.ok) {
        return { ok: false, alasan: bentrok.alasan };
      }
    }

    try {
      if (isFirebaseConfigured) {
        await updateDoc(doc(db, 'sesi', sesiId), patch);
      } else {
        setSesi((prev) =>
          prev.map((s) => (s.id === sesiId ? { ...s, ...patch } : s)),
        );
      }
    } catch (err: any) {
      return {
        ok: false,
        alasan: terjemahkanErrorFirestore(
          err,
          'Gagal memperbarui data sesi praktikum. Periksa koneksi Anda.',
        ),
      };
    }

    const notifOk =
      jadwalBerubah && target
        ? await aman(() => notifyJadwalBerubah({ ...target, ...patch }))
        : true;
    return { ok: true, notifGagal: !notifOk };
  };

  const deleteSession = async (sesiId: string): Promise<boolean> => {
    if (currentUser?.peran !== 'aslab') return false;
    if (isFirebaseConfigured) {
      try {
        // Hapus seluruh dokumen anak (kehadiran & izin) beserta dokumen sesi dalam satu batch
        const [kehadiranSnap, izinSnap] = await Promise.all([
          getDocs(
            query(collection(db, 'kehadiran'), where('sesiId', '==', sesiId)),
          ),
          getDocs(query(collection(db, 'izin'), where('sesiId', '==', sesiId))),
        ]);

        const batch = writeBatch(db);
        kehadiranSnap.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        izinSnap.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        batch.delete(doc(db, 'sesi', sesiId));

        await batch.commit();
        return true;
      } catch (err: any) {
        setError(
          terjemahkanErrorFirestore(err, 'Gagal menghapus sesi praktikum.'),
        );
        return false;
      }
    }
    setSesi((prev) => prev.filter((s) => s.id !== sesiId));
    setKehadiran((prev) => prev.filter((k) => k.sesiId !== sesiId));
    setIzin((prev) => prev.filter((i) => i.sesiId !== sesiId));
    return true;
  };

  // ===========================================================================
  // FUNGSI PRESENSI PRAKTIKAN
  // ===========================================================================

  const markAttendance = async (
    sesiId: string,
    koordinat: Koordinat | null,
  ): Promise<HasilAksi> => {
    if (!currentUser) return { ok: false, alasan: 'TIDAK_BERHAK' };
    const user = currentUser;
    const docId = `${sesiId}_${user.id}`;
    const now = sekarang();

    if (!isFirebaseConfigured) {
      const target = sesi.find((s) => s.id === sesiId) ?? null;
      const hasil = evaluasiPresensi({
        sesi: target,
        lab: labs.find((l) => l.id === target?.labId) ?? null,
        user,
        koordinat,
        sudahHadir: kehadiran.some((k) => k.id === docId),
        sudahIzin: izin.some((i) => i.id === docId),
        anggotaKelas: keanggotaanLab.some(
          (k) =>
            k.labId === target?.kelasId && k.uid === user.id && k.peran === 'praktikan',
        ),
        now,
      });
      if (!hasil.ok) return hasil;
      const k = koordinat as Koordinat;
      const labDummy = labs.find((l) => l.id === target?.labId) ?? null;
      const denda = hitungKeterlambatan(target as Sesi, labDummy, now);
      setKehadiran((prev) => [
        ...prev,
        {
          id: docId,
          sesiId,
          praktikanId: user.id,
          namaPraktikan: user.nama,
          nimPraktikan: user.nim || '',
          kelasPraktikan: user.kelas || '',
          waktuHadir: nowLocalISO(),
          lat: k.lat,
          lng: k.lng,
          jarak: hasil.jarak,
          akurasi: k.akurasi,
          statusKehadiran: denda.statusKehadiran,
          menitTerlambat: denda.menitTerlambat,
          ...(denda.nominal > 0 ? { tagihanId: docId } : {}),
        },
      ]);
      if (denda.nominal > 0) {
        setTagihan((prev) =>
          prev.some((t) => t.id === docId)
            ? prev
            : [
              ...prev,
              {
                id: docId,
                praktikanId: user.id,
                sesiId,
                labId: target?.labId ?? '',
                kehadiranId: docId,
                nominal: denda.nominal,
                menitTerlambat: denda.menitTerlambat,
                status: 'UNPAID',
                dibuatPada: nowLocalISO(),
              },
            ],
        );
      }
      return hasil;
    }

    try {
      const tagihanBaru: { nilai: Tagihan | null } = { nilai: null };
      const hasilTx = await runTransaction<HasilAksi>(db, async (tx) => {
        const sesiSnap = await tx.get(doc(db, 'sesi', sesiId));
        const sesiData = sesiSnap.exists()
          ? mapSesi(sesiSnap.id, sesiSnap.data())
          : null;
        const labSnap = sesiData?.labId
          ? await tx.get(doc(db, 'labs', sesiData.labId))
          : null;
        const hadirSnap = await tx.get(doc(db, 'kehadiran', docId));
        const izinSnap = await tx.get(doc(db, 'izin', docId));
        const anggotaSnap = sesiData?.kelasId
          ? await tx.get(doc(db, 'keanggotaanKelas', `${sesiData.kelasId}_${user.id}`))
          : null;
        const hasil = evaluasiPresensi({
          sesi: sesiData,
          lab: labSnap?.exists() ? mapLab(labSnap.id, labSnap.data()) : null,
          user,
          koordinat,
          sudahHadir: hadirSnap.exists(),
          sudahIzin: izinSnap.exists(),
          anggotaKelas: anggotaSnap?.exists()
            ? anggotaSnap.data()?.peran === 'praktikan'
            : false,
          now,
        });
        if (!hasil.ok) return hasil;

        const k = koordinat as Koordinat;
        const labData = labSnap?.exists() ? mapLab(labSnap.id, labSnap.data()) : null;
        const denda = hitungKeterlambatan(sesiData as Sesi, labData, now);
        tx.set(doc(db, 'kehadiran', docId), {
          sesiId,
          ...(sesiData?.kelasId ? { kelasId: sesiData.kelasId } : {}),
          ...(sesiData?.labId ? { labId: sesiData.labId } : {}),
          praktikanId: user.id,
          namaPraktikan: user.nama,
          nimPraktikan: user.nim || '',
          kelasPraktikan: user.kelas || '',
          waktuHadir: nowLocalISO(),
          lat: k.lat,
          lng: k.lng,
          jarak: hasil.jarak,
          akurasi: k.akurasi ?? null,
          statusKehadiran: denda.statusKehadiran,
          menitTerlambat: denda.menitTerlambat,
          ...(denda.nominal > 0 ? { tagihanId: docId } : {}),
        });
        if (denda.nominal > 0) {
          tx.set(doc(db, 'tagihan', docId), {
            praktikanId: user.id,
            sesiId,
            ...(sesiData?.kelasId ? { kelasId: sesiData.kelasId } : {}),
            labId: sesiData?.labId ?? '',
            kehadiranId: docId,
            nominal: denda.nominal,
            menitTerlambat: denda.menitTerlambat,
            status: 'UNPAID',
            dibuatPada: nowLocalISO(),
          });
          tagihanBaru.nilai = {
            id: docId,
            praktikanId: user.id,
            sesiId,
            labId: sesiData?.labId ?? '',
            kehadiranId: docId,
            nominal: denda.nominal,
            menitTerlambat: denda.menitTerlambat,
            status: 'UNPAID',
            dibuatPada: nowLocalISO(),
          };
        }
        return hasil;
      });
      if (hasilTx.ok && tagihanBaru.nilai) {
        const t = tagihanBaru.nilai;
        const notifOk = await aman(() => notifyTagihanBaru(t));
        // Notif ke Aslab dikirim server (praktikan tidak boleh membaca token Aslab).
        void panggilServerBayar('/notifikasi/denda-baru', { tagihanId: t.id });
        return { ...hasilTx, notifGagal: !notifOk };
      }
      return hasilTx;
    } catch (err: any) {
      const code = String(err?.code || '').replace(/^firestore\//, '');
      if (code === 'permission-denied') {
        return { ok: false, alasan: 'SESI_TIDAK_DIBUKA' };
      }
      return { ok: false, alasan: 'JARINGAN' };
    }
  };

  // ===========================================================================
  // FUNGSI PENGAJUAN & PEMERIKSAAN IZIN (BERBANTUAN MODEL AI)
  // ===========================================================================

  const submitIzin = async (
    sesiId: string,
    alasanInput: string,
  ): Promise<IzinResult> => {
    if (!currentUser) {
      return {
        ok: false,
        alasan: msg('Pengguna belum masuk.', 'User is not signed in.'),
      };
    }
    if (currentUser.peran !== 'praktikan') {
      return {
        ok: false,
        alasan: msg(
          'Hanya praktikan yang dapat mengajukan izin.',
          'Only students can submit leave requests.',
        ),
      };
    }

    const sesiTarget = sesi.find((s) => s.id === sesiId);
    if (!sesiTarget) {
      return {
        ok: false,
        alasan: msg(
          'Sesi praktikum tidak ditemukan.',
          'Practicum session not found.',
        ),
      };
    }
    if (getStatusEfektif(sesiTarget) === 'SELESAI') {
      return {
        ok: false,
        alasan: msg(
          'Tidak dapat mengajukan izin pada sesi yang sudah selesai.',
          'Cannot submit a leave request for a completed session.',
        ),
      };
    }

    const sudahHadir = kehadiran.find(
      (k) => k.sesiId === sesiId && k.praktikanId === currentUser.id,
    );
    if (sudahHadir) {
      return {
        ok: false,
        alasan: msg(
          'Kamu sudah tercatat hadir pada sesi ini.',
          'You are already marked present for this session.',
        ),
      };
    }

    const izinLama = izin.find(
      (i) => i.sesiId === sesiId && i.praktikanId === currentUser.id,
    );
    if (izinLama) {
      return {
        ok: false,
        alasan: msg(
          'Kamu sudah mengajukan izin untuk sesi ini.',
          'You have already submitted a leave request for this session.',
        ),
      };
    }

    const teksAlasan = alasanInput.trim();
    if (teksAlasan.length < 10) {
      return {
        ok: false,
        alasan: msg(
          'Alasan izin minimal 10 karakter.',
          'Leave reason must be at least 10 characters.',
        ),
      };
    }

    // Panggil service integrasi API AI pengajar (dengan timeout & fallback "Belum Terklasifikasi")
    const hasilAi = await klasifikasikanAlasanIzin(teksAlasan);

    const waktuPengajuan = nowLocalISO();
    const docId = `${sesiId}_${currentUser.id}`;
    const izinBaruData = {
      sesiId,
      praktikanId: currentUser.id,
      namaPraktikan: currentUser.nama,
      nimPraktikan: currentUser.nim || '',
      kelasPraktikan: currentUser.kelas || '',
      alasan: teksAlasan,
      kategoriAi: hasilAi.kategori,
      ringkasanAi: hasilAi.keterangan || 'Hasil klasifikasi inferensi AI',
      sentimenAi: hasilAi.sentimen ?? 'netral',
      aiFallback: hasilAi.isFallback,
      status: 'MENUNGGU' as const,
      waktuPengajuan,
    };

    if (isFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'izin', docId), izinBaruData);
        const izinTersimpan: Izin = { id: docId, ...izinBaruData };
        return { ok: true, izin: izinTersimpan };
      } catch (err: any) {
        return {
          ok: false,
          alasan: terjemahkanErrorFirestore(
            err,
            'Gagal menyimpan pengajuan izin ke server. Periksa koneksi internet Anda.',
          ),
        };
      }
    }

    const izinBaru: Izin = {
      id: docId,
      ...izinBaruData,
    };

    setIzin((prev) =>
      prev.some((i) => i.id === docId) ? prev : [izinBaru, ...prev],
    );
    return { ok: true, izin: izinBaru };
  };

  const reviewIzin = async (
    izinId: string,
    status: Exclude<StatusIzin, 'MENUNGGU'>,
  ): Promise<HasilSimpan> => {
    if (!currentUser || currentUser.peran !== 'asisten') {
      return { ok: false, alasan: 'Hanya asisten yang dapat memeriksa izin.' };
    }

    const izinTarget = izin.find((item) => item.id === izinId);
    if (izinTarget && izinTarget.status !== 'MENUNGGU') {
      return { ok: false, alasan: 'Pengajuan izin ini sudah diputuskan.' };
    }
    if (izinTarget && izinTarget.praktikanId === currentUser.id) {
      return { ok: false, alasan: 'Kamu tidak dapat memeriksa izin milikmu sendiri.' };
    }
    if (
      izinTarget &&
      currentUser.nim &&
      (izinTarget.nimPraktikan ?? '').trim() === currentUser.nim.trim()
    ) {
      return {
        ok: false,
        alasan: 'Izin ini milik pemilik NIM yang sama denganmu, tidak dapat kamu periksa.',
      };
    }
    const sesiIzin = sesi.find((s) => s.id === izinTarget?.sesiId);
    if (
      isFirebaseConfigured &&
      sesiIzin &&
      !(sesiIzin.asprakIds ?? []).includes(currentUser.id)
    ) {
      return { ok: false, alasan: 'Kamu bukan asprak pengampu sesi ini.' };
    }
    const waktuKeputusan = nowLocalISO();
    const patch = {
      status,
      reviewedAt: waktuKeputusan,
      reviewedBy: currentUser.id,
    };

    if (isFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'izin', izinId), patch);
      } catch (err: any) {
        return {
          ok: false,
          alasan: terjemahkanErrorFirestore(
            err,
            'Gagal menyimpan keputusan izin. Periksa koneksi Anda.',
          ),
        };
      }
    } else {
      setIzin((prev) =>
        prev.map((i) => (i.id === izinId ? { ...i, ...patch } : i)),
      );
    }

    // FR-40: izin diterima membebaskan tagihan yang belum dibayar.
    if (status === 'DITERIMA' && izinTarget && isFirebaseConfigured) {
      try {
        const refTagihan = doc(db, 'tagihan', izinId); // id tagihan = id izin = {sesiId}_{praktikanId}
        const snapTagihan = await getDoc(refTagihan);
        if (
          snapTagihan.exists() &&
          ['UNPAID', 'FAILED'].includes(snapTagihan.data().status)
        ) {
          await updateDoc(refTagihan, { status: 'DIBEBASKAN', izinId });
        }
      } catch {
        // Keputusan izin sudah tersimpan; kegagalan membebaskan tidak membatalkannya.
      }
    }

    const notifOk = izinTarget
      ? await aman(() => notifyKeputusanIzin({ ...izinTarget, ...patch }, status))
      : true;
    return { ok: true, notifGagal: !notifOk };
  };

  // ===========================================================================
  // LAB & PUSH TOKEN
  // ===========================================================================

  const updateLab = async (
    labId: string,
    data: {
      lat: number;
      lng: number;
      radius: number;
      nama?: string;
      alamat?: string;
      mataKuliah?: string;
      graceMenit?: number;
      dendaNominal?: number;
    } & Partial<Lab>,
  ): Promise<boolean> => {
    if (!currentUser) return false;
    const adalahAslab = currentUser.peran === 'aslab';
    if (!adalahAslab && currentUser.peran !== 'asisten') return false;

    if (!(data.radius > 0) || !koordinatValid(data)) {
      setError(msg('Koordinat atau radius lab tidak valid.', 'Invalid lab coordinates or radius.'));
      return false;
    }

    let patch: Record<string, any> = { lat: data.lat, lng: data.lng, radius: data.radius };
    if (adalahAslab) {
      const lama = labs.find((l) => l.id === labId);
      const v = normalisasiLab(
        {
          nama: data.nama ?? lama?.nama,
          alamat: data.alamat ?? lama?.alamat,
          lat: data.lat,
          lng: data.lng,
          radius: data.radius,
          graceMenit: data.graceMenit ?? lama?.graceMenit,
          dendaNominal: data.dendaNominal ?? lama?.dendaNominal,
        },
        data.mataKuliah ?? lama?.mataKuliah,
      );
      if (!v.ok) {
        setError(v.alasan);
        return false;
      }
      patch = { ...v.data, ...fieldKelas(data) };
    }

    if (isFirebaseConfigured) {
      try {
        if (kelasList.some((k) => k.id === labId)) {
          const kp: Record<string, any> = { updatedAt: nowLocalISO() };
          if (typeof patch.nama === 'string') kp.namaKelas = patch.nama;
          if (typeof patch.mataKuliah === 'string' && patch.mataKuliah) kp.mataKuliahNama = patch.mataKuliah;
          ['kodeKelas', 'hariRutin', 'jamMulai', 'jamSelesai', 'tanggalMulai', 'jumlahPertemuan', 'graceMenit', 'dendaNominal'].forEach((key) => {
            if (patch[key] !== undefined) kp[key] = patch[key];
          });
          if (patch.ruanganLabId) {
            kp.labId = patch.ruanganLabId;
            if (patch.ruanganLab) kp.labNama = patch.ruanganLab;
          }
          await updateDoc(doc(db, 'kelasPraktikum', labId), kp);
          return true;
        }
        await updateDoc(doc(db, 'labs', labId), {
          ...(typeof patch.nama === 'string' ? { nama: patch.nama } : {}),
          ...(typeof patch.alamat === 'string' ? { alamat: patch.alamat } : {}),
          lat: patch.lat,
          lng: patch.lng,
          radius: patch.radius,
          updatedAt: nowLocalISO(),
        });
        return true;
      } catch (err: any) {
        setError(terjemahkanErrorFirestore(err, 'Gagal menyimpan data laboratorium.'));
        return false;
      }
    }
    setLabs((prev) => prev.map((l) => (l.id === labId ? { ...l, ...patch } : l)));
    return true;
  };

  const savePushToken = async (token: string): Promise<void> => {
    if (!currentUser || !token) return;
    if (!isFirebaseConfigured) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === currentUser.id ? { ...u, pushToken: token } : u,
        ),
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'users', currentUser.id), { pushToken: token });
    } catch { }
  };

  // Helper getters
  function getSesiById(sesiId: string) {
    return sesi.find((item) => item.id === sesiId);
  }

  function getKehadiranSesi(sesiId: string) {
    return kehadiran.filter((item) => item.sesiId === sesiId);
  }

  function getKehadiranPraktikan(praktikanId: string) {
    return kehadiran.filter((item) => item.praktikanId === praktikanId);
  }

  function sudahPresensi(sesiId: string, praktikanId: string) {
    return kehadiran.find(
      (item) => item.sesiId === sesiId && item.praktikanId === praktikanId,
    );
  }

  function getIzinSesi(sesiId: string) {
    return izin.filter((item) => item.sesiId === sesiId);
  }

  function getIzinPraktikan(praktikanId: string) {
    return izin.filter((item) => item.praktikanId === praktikanId);
  }

  function getIzinBySesiPraktikan(sesiId: string, praktikanId: string) {
    return izin.find(
      (item) => item.sesiId === sesiId && item.praktikanId === praktikanId,
    );
  }

  // ===========================================================================
  // MANAJEMEN LAB DAN KEANGGOTAAN (ASLAB)
  // ===========================================================================

  const kodeGagalTulis = (err: any): string =>
    String(err?.code || '').includes('permission-denied') ? 'TIDAK_BERHAK' : 'JARINGAN';

  const labSudahAda = (nama: string, mataKuliah: string) =>
    labs.some(
      (l) =>
        l.nama.trim().toLowerCase() === nama.toLowerCase() &&
        (l.mataKuliah ?? '').trim().toLowerCase() === mataKuliah.toLowerCase(),
    );

  // Mata kuliah = master aturan seragam (koleksi mataKuliah). Perubahan
  // diteruskan ke kelas turunannya dan sesi kelas yang masih TERJADWAL.
  const simpanMataKuliah = async (input: {
    nama: string;
    jumlahPertemuan: number;
    graceMenit: number;
    dendaNominal: number;
  }): Promise<{ ok: true; sesiGagal?: string } | { ok: false; alasan: string }> => {
    if (currentUser?.peran !== 'aslab') return { ok: false, alasan: 'TIDAK_BERHAK' };
    const nama = input.nama.trim();
    if (!nama) return { ok: false, alasan: 'DATA_TIDAK_VALID' };
    const lama = mataKuliahList.find(
      (m) => m.nama.trim().toLowerCase() === nama.toLowerCase(),
    );
    const aturan = {
      jumlahPertemuan: input.jumlahPertemuan,
      graceMenit: input.graceMenit,
      dendaNominal: input.dendaNominal,
    };
    if (!isFirebaseConfigured) {
      const id = lama?.id ?? `mk-${Date.now()}`;
      setMataKuliahList((prev) =>
        lama
          ? prev.map((m) => (m.id === id ? { ...m, nama, ...aturan } : m))
          : [...prev, { id, nama, ...aturan }],
      );
      return { ok: true };
    }
    const refMk = lama ? doc(db, 'mataKuliah', lama.id) : doc(collection(db, 'mataKuliah'));
    const idKelas = kelasList.filter((k) => k.mataKuliahId === refMk.id).map((k) => k.id);
    try {
      const batch = writeBatch(db);
      batch.set(refMk, {
        nama,
        ...aturan,
        createdBy: lama?.createdBy ?? currentUser.id,
        updatedAt: nowLocalISO(),
      });
      idKelas.forEach((id) =>
        batch.update(doc(db, 'kelasPraktikum', id), { ...aturan, updatedAt: nowLocalISO() }),
      );
      await batch.commit();
    } catch (err: any) {
      return { ok: false, alasan: kodeGagalTulis(err) };
    }

    // Sesi kelas yang belum berjalan ikut memakai aturan baru (presensi membaca dari sesi).
    const sesiTarget = sesi.filter(
      (x) => x.kelasId && idKelas.includes(x.kelasId) && x.status === 'TERJADWAL',
    );
    if (sesiTarget.length === 0) return { ok: true };
    try {
      const batchSesi = writeBatch(db);
      sesiTarget.forEach((x) =>
        batchSesi.update(doc(db, 'sesi', x.id), {
          graceMenit: input.graceMenit,
          dendaNominal: input.dendaNominal,
        }),
      );
      await batchSesi.commit();
      return { ok: true };
    } catch (err: any) {
      return { ok: true, sesiGagal: kodeGagalTulis(err) };
    }
  };

  const hapusMataKuliah = async (mataKuliahId: string): Promise<boolean> => {
    if (currentUser?.peran !== 'aslab') return false;
    const idKelas = kelasList.filter((k) => k.mataKuliahId === mataKuliahId).map((k) => k.id);
    if (!isFirebaseConfigured) {
      setMataKuliahList((prev) => prev.filter((m) => m.id !== mataKuliahId));
      setKeanggotaanLab((prev) => prev.filter((k) => !idKelas.includes(k.labId)));
      setSesi((prev) => prev.filter((x) => !(x.kelasId && idKelas.includes(x.kelasId))));
      return true;
    }
    try {
      for (const id of idKelas) {
        const [anggota, sesiKelas] = await Promise.all([
          getDocs(query(collection(db, 'keanggotaanKelas'), where('kelasId', '==', id))),
          getDocs(query(collection(db, 'sesi'), where('kelasId', '==', id))),
        ]);
        const batch = writeBatch(db);
        anggota.docs.forEach((d) => batch.delete(d.ref));
        sesiKelas.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'kelasPraktikum', id));
        await batch.commit();
      }
      await deleteDoc(doc(db, 'mataKuliah', mataKuliahId));
      return true;
    } catch (err: any) {
      setError(terjemahkanErrorFirestore(err, 'Gagal menghapus mata kuliah.'));
      return false;
    }
  };

  const sinkronAsprakKelasFirestore = async (kelasId: string): Promise<void> => {
    try {
      const [asprakSnap, sesiSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'keanggotaanKelas'),
            where('kelasId', '==', kelasId),
            where('peran', '==', 'asprak'),
          ),
        ),
        getDocs(query(collection(db, 'sesi'), where('kelasId', '==', kelasId))),
      ]);
      const daftarAsprak = Array.from(
        new Set(
          asprakSnap.docs
            .map((d) => String(d.data().uid || '').trim())
            .filter(Boolean),
        ),
      );

      const batch = writeBatch(db);
      let adaTulis = false;

      // firestore.rules mensyaratkan kelasPraktikum.asprakIds berukuran tepat 2.
      if (daftarAsprak.length >= 2) {
        batch.update(doc(db, 'kelasPraktikum', kelasId), {
          asprakIds: daftarAsprak.slice(0, 2),
          updatedAt: nowLocalISO(),
        });
        adaTulis = true;
      }

      sesiSnap.docs.forEach((docSnap) => {
        const dataSesi = docSnap.data();
        const patchSesi: Record<string, any> = { asprakIds: daftarAsprak };
        if (
          daftarAsprak.length > 0 &&
          !daftarAsprak.includes(String(dataSesi.asistenId || ''))
        ) {
          patchSesi.asistenId = daftarAsprak[0];
        }
        batch.update(docSnap.ref, patchSesi);
        adaTulis = true;
      });

      if (adaTulis) {
        await batch.commit();
      }
    } catch {
      // Sinkronisasi tambahan tidak membatalkan aksi utama keanggotaanKelas.
    }
  };

  const hapusAnggota = async (kelasId: string, uid: string): Promise<boolean> => {
    if (currentUser?.peran !== 'aslab') return false;
    if (!isFirebaseConfigured) {
      setKeanggotaanLab((prev) => prev.filter((k) => !(k.labId === kelasId && k.uid === uid)));
      setKelasList((prev) =>
        prev.map((k) =>
          k.id === kelasId
            ? { ...k, asprakIds: (k.asprakIds ?? []).filter((id) => id !== uid) }
            : k,
        ),
      );
      setSesi((prev) =>
        prev.map((s) =>
          s.kelasId === kelasId
            ? {
                ...s,
                asprakIds: (s.asprakIds ?? []).filter((id) => id !== uid),
              }
            : s,
        ),
      );
      return true;
    }
    try {
      await deleteDoc(doc(db, 'keanggotaanKelas', `${kelasId}_${uid}`));
      await sinkronAsprakKelasFirestore(kelasId);
      return true;
    } catch (err: any) {
      setError(terjemahkanErrorFirestore(err, 'Gagal mengeluarkan anggota dari kelas.'));
      return false;
    }
  };

  const deleteLab = async (labId: string): Promise<boolean> => {
    if (currentUser?.peran !== 'aslab') return false;
    if (!isFirebaseConfigured) {
      setLabs((prev) => prev.filter((l) => l.id !== labId));
      setSesi((prev) => prev.filter((s) => s.labId !== labId));
      return true;
    }
    try {
      if (kelasList.some((k) => k.id === labId)) {
        const [anggota, sesiKelas] = await Promise.all([
          getDocs(query(collection(db, 'keanggotaanKelas'), where('kelasId', '==', labId))),
          getDocs(query(collection(db, 'sesi'), where('kelasId', '==', labId))),
        ]);
        const batch = writeBatch(db);
        anggota.docs.forEach((d) => batch.delete(d.ref));
        sesiKelas.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'kelasPraktikum', labId));
        await batch.commit();
        return true;
      }
      if (kelasList.some((k) => k.labId === labId)) {
        setError(msg('Ruangan masih dipakai kelas praktikum.', 'This room is still used by a class.'));
        return false;
      }
      await deleteDoc(doc(db, 'labs', labId));
      return true;
    } catch (err: any) {
      setError(terjemahkanErrorFirestore(err, 'Gagal menghapus lab.'));
      return false;
    }
  };

  const createLab = async (
    input: Omit<Lab, 'id'> & { asprakIds?: string[] },
  ): Promise<{ ok: true; labId: string } | { ok: false; alasan: string }> => {
    if (currentUser?.peran !== 'aslab') return { ok: false, alasan: 'TIDAK_BERHAK' };
    const v = normalisasiLab(input);
    if (!v.ok || labSudahAda(v.data.nama, v.data.mataKuliah)) {
      return { ok: false, alasan: 'DATA_TIDAK_VALID' };
    }
    const data = { ...v.data, aslabId: currentUser.id };
    if (!isFirebaseConfigured) {
      const id = `lab-${Date.now()}`;
      setLabs((prev) => [...prev, { id, ...data }]);
      return { ok: true, labId: id };
    }
    try {
      const mkNama = (v.data.mataKuliah ?? '').trim();
      if (!mkNama) {
        // Ruangan fisik murni
        const refRuang = await addDoc(collection(db, 'labs'), {
          nama: v.data.nama,
          alamat: v.data.alamat,
          lat: v.data.lat,
          lng: v.data.lng,
          radius: v.data.radius,
          updatedAt: nowLocalISO(),
        });
        return { ok: true, labId: refRuang.id };
      }

      // Kelas praktikum: butuh ruangan fisik, jadwal rutin, dan tepat 2 asprak.
      const ruanganId = input.ruanganLabId;
      const ruangan = labsFisik.find((l) => l.id === ruanganId);
      const asprakIds = Array.from(new Set(input.asprakIds ?? []));
      if (
        !ruangan ||
        asprakIds.length !== 2 ||
        typeof v.data.hariRutin !== 'number' ||
        !v.data.jamMulai ||
        !v.data.jamSelesai
      ) {
        return { ok: false, alasan: 'DATA_TIDAK_VALID' };
      }
      const mkLama = mataKuliahList.find(
        (m) => m.nama.trim().toLowerCase() === mkNama.toLowerCase(),
      );
      const jumlahPertemuan = mkLama?.jumlahPertemuan ?? v.data.jumlahPertemuan ?? 8;
      const graceMenit = mkLama?.graceMenit ?? v.data.graceMenit;
      const dendaNominal = mkLama?.dendaNominal ?? v.data.dendaNominal;
      const batch = writeBatch(db);
      let mataKuliahId = mkLama?.id;
      if (!mataKuliahId) {
        const refMk = doc(collection(db, 'mataKuliah'));
        mataKuliahId = refMk.id;
        batch.set(refMk, {
          nama: mkNama,
          jumlahPertemuan,
          graceMenit,
          dendaNominal,
          createdBy: currentUser.id,
          updatedAt: nowLocalISO(),
        });
      }
      const refKelas = doc(collection(db, 'kelasPraktikum'));
      batch.set(refKelas, {
        mataKuliahId,
        mataKuliahNama: mkNama,
        kodeKelas: v.data.kodeKelas ?? '',
        namaKelas: v.data.nama,
        labId: ruangan.id,
        labNama: input.ruanganLab || ruangan.nama,
        hariRutin: v.data.hariRutin,
        jamMulai: v.data.jamMulai,
        jamSelesai: v.data.jamSelesai,
        tanggalMulai: v.data.tanggalMulai ?? '',
        jumlahPertemuan,
        graceMenit,
        dendaNominal,
        asprakIds,
        createdBy: currentUser.id,
        updatedAt: nowLocalISO(),
      });
      await batch.commit();
      return { ok: true, labId: refKelas.id };
    } catch (err: any) {
      return { ok: false, alasan: kodeGagalTulis(err) };
    }
  };

  const createLabsBulk = async (
    mataKuliah: string,
    baris: Omit<Lab, 'id'>[],
  ): Promise<HasilBulk> => {
    if (currentUser?.peran !== 'aslab') {
      return {
        berhasil: 0,
        gagal: baris.map((_, i) => ({ baris: i + 1, alasan: 'TIDAK_BERHAK' })),
      };
    }
    const idAslab = currentUser.id;
    const mk = mataKuliah.trim();
    if (!mk) {
      return {
        berhasil: 0,
        gagal: baris.map((_, i) => ({ baris: i + 1, alasan: 'Mata kuliah wajib diisi.' })),
      };
    }

    const gagal: HasilBulk['gagal'] = [];
    const sah: { baris: number; data: LabTervalidasi & { aslabId: string } }[] = [];
    const namaTerpakai = new Set(
      labsFisik.map((l) => l.nama.trim().toLowerCase()),
    );

    baris.forEach((b, i) => {
      const v = normalisasiLab(b, mk);
      if (!v.ok) {
        gagal.push({ baris: i + 1, alasan: v.alasan });
        return;
      }
      const kunci = v.data.nama.toLowerCase();
      if (namaTerpakai.has(kunci)) {
        gagal.push({ baris: i + 1, alasan: 'Nama lab sudah ada pada mata kuliah ini.' });
        return;
      }
      namaTerpakai.add(kunci);
      sah.push({ baris: i + 1, data: { ...v.data, aslabId: idAslab } });
    });

    if (!isFirebaseConfigured) {
      setLabs((prev) => [
        ...prev,
        ...sah.map((s) => ({ id: `lab-${Date.now()}-${s.baris}`, ...s.data })),
      ]);
      return { berhasil: sah.length, gagal };
    }

    let berhasil = 0;
    for (let i = 0; i < sah.length; i += 500) {
      const potong = sah.slice(i, i + 500);
      try {
        const batch = writeBatch(db);
        potong.forEach((s) =>
          batch.set(doc(collection(db, 'labs')), {
            nama: s.data.nama,
            alamat: s.data.alamat,
            lat: s.data.lat,
            lng: s.data.lng,
            radius: s.data.radius,
            updatedAt: nowLocalISO(),
          }),
        );
        await batch.commit();
        berhasil += potong.length;
      } catch (err: any) {
        potong.forEach((s) => gagal.push({ baris: s.baris, alasan: kodeGagalTulis(err) }));
      }
    }
    gagal.sort((a, b) => a.baris - b.baris);
    return { berhasil, gagal };
  };

  const addAnggotaBulk = async (
    labId: string,
    peran: Keanggotaan['peran'],
    baris: { uid?: string; nim?: string; email?: string }[],
  ): Promise<HasilBulk> => {
    const semuaGagal = (alasan: string): HasilBulk => ({
      berhasil: 0,
      gagal: baris.map((_, i) => ({ baris: i + 1, alasan })),
    });
    if (currentUser?.peran !== 'aslab') return semuaGagal('TIDAK_BERHAK');
    let kelasTarget = kelasRef.current.find((k) => k.id === labId);
    if (!kelasTarget && isFirebaseConfigured) {
      // Kelas baru dibuat: snapshot listener bisa belum sampai. Baca langsung dari Firestore.
      try {
        const snapKelas = await getDoc(doc(db, 'kelasPraktikum', labId));
        if (snapKelas.exists()) kelasTarget = mapKelasPraktikum(snapKelas.id, snapKelas.data());
      } catch {
        // dibiarkan: ditangani oleh pengecekan di bawah
      }
    }
    const lab =
      labs.find((l) => l.id === labId) ??
      (kelasTarget ? kelasKeLab(kelasTarget, labsFisik) : undefined);
    if (!lab) return semuaGagal('DATA_TIDAK_VALID');
    const mk = lab.mataKuliah ?? '';
    const mkKey = mk.trim().toLowerCase();
    if (isFirebaseConfigured && !kelasTarget) return semuaGagal('DATA_TIDAK_VALID');
    const peranAkun = peran === 'asprak' ? 'asisten' : 'praktikan';

    const cariUser = (b: { uid?: string; nim?: string; email?: string }) => {
      const uid = (b.uid ?? '').trim();
      if (uid) {
        const byUid = mergedUsers.find((u) => u.id === uid);
        if (byUid) return byUid;
      }
      const nim = (b.nim ?? '').trim();
      const email = (b.email ?? '').trim().toLowerCase();
      if (nim && email) {
        const exactBoth = mergedUsers.filter(
          (u) =>
            (u.nim ?? '').trim() === nim &&
            (u.email ?? '').trim().toLowerCase() === email,
        );
        if (exactBoth.length > 0) {
          return exactBoth.find((u) => u.peran === peranAkun) ?? exactBoth[0];
        }
      }
      if (email) {
        const byEmail = mergedUsers.filter(
          (u) => (u.email ?? '').trim().toLowerCase() === email,
        );
        if (byEmail.length > 0) {
          return byEmail.find((u) => u.peran === peranAkun) ?? byEmail[0];
        }
      }
      const cocok = mergedUsers.filter(
        (u) =>
          (nim && (u.nim ?? '').trim() === nim) ||
          (email && (u.email ?? '').trim().toLowerCase() === email),
      );
      // NIM yang sama bisa dimiliki dua akun (asprak dan praktikan): pilih yang perannya sesuai.
      return cocok.find((u) => u.peran === peranAkun) ?? cocok[0];
    };

    const gagal: HasilBulk['gagal'] = [];
    const sah: { baris: number; uid: string }[] = [];
    const dalamFile = new Set<string>();

    baris.forEach((b, i) => {
      const nomor = i + 1;
      if (!(b.uid ?? '').trim() && !(b.nim ?? '').trim() && !(b.email ?? '').trim()) {
        gagal.push({ baris: nomor, alasan: 'NIM atau email wajib diisi.' });
        return;
      }
      const u = cariUser(b);
      if (!u) {
        gagal.push({ baris: nomor, alasan: 'Belum terdaftar di aplikasi.' });
        return;
      }
      if (u.peran !== peranAkun) {
        gagal.push({ baris: nomor, alasan: `Akun ini berperan ${u.peran}, bukan ${peran}.` });
        return;
      }
      const uidSama = new Set(
        mergedUsers
          .filter((x) => x.id === u.id || (u.nim && x.nim === u.nim))
          .map((x) => x.id),
      );
      if (
        mkKey &&
        keanggotaanLab.some(
          (k) =>
            uidSama.has(k.uid) &&
            k.mataKuliah.trim().toLowerCase() === mkKey &&
            k.peran !== peran,
        )
      ) {
        gagal.push({
          baris: nomor,
          alasan: 'Konflik peran: NIM ini sudah memiliki peran berlawanan pada mata kuliah ini.',
        });
        return;
      }
      if (dalamFile.has(u.id)) {
        gagal.push({ baris: nomor, alasan: 'Duplikat di dalam file.' });
        return;
      }
      if (keanggotaanLab.some((k) => k.uid === u.id && k.labId === labId)) {
        gagal.push({ baris: nomor, alasan: 'Sudah terdaftar di lab ini.' });
        return;
      }
      if (
        peran === 'praktikan' &&
        mkKey &&
        keanggotaanLab.some(
          (k) =>
            k.uid === u.id &&
            k.peran === 'praktikan' &&
            k.mataKuliah.trim().toLowerCase() === mkKey &&
            k.labId !== labId,
        )
      ) {
        gagal.push({
          baris: nomor,
          alasan: 'Sudah di lab lain untuk mata kuliah ini. Gunakan fitur pindah.',
        });
        return;
      }
      dalamFile.add(u.id);
      sah.push({ baris: nomor, uid: u.id });
    });

    if (!isFirebaseConfigured) {
      setKeanggotaanLab((prev) => [
        ...prev,
        ...sah.map((s) => ({
          id: `${labId}_${s.uid}`,
          labId,
          uid: s.uid,
          peran,
          mataKuliah: mk,
        })),
      ]);
      return { berhasil: sah.length, gagal };
    }

    let berhasil = 0;
    for (let i = 0; i < sah.length; i += 500) {
      const potong = sah.slice(i, i + 500);
      try {
        const batch = writeBatch(db);
        potong.forEach((s) =>
          batch.set(doc(db, 'keanggotaanKelas', `${labId}_${s.uid}`), {
            kelasId: labId,
            mataKuliahId: kelasTarget?.mataKuliahId ?? '',
            mataKuliahNama: mk,
            uid: s.uid,
            peran,
            createdAt: nowLocalISO(),
          }),
        );
        await batch.commit();
        berhasil += potong.length;
      } catch (err: any) {
        potong.forEach((s) => gagal.push({ baris: s.baris, alasan: kodeGagalTulis(err) }));
      }
    }
    if (peran === 'asprak' && berhasil > 0) {
      await sinkronAsprakKelasFirestore(labId);
    }
    gagal.sort((a, b) => a.baris - b.baris);
    return { berhasil, gagal };
  };

  const pindahAnggota = async (
    uid: string,
    dariLabId: string,
    keLabId: string,
  ): Promise<{ ok: true } | { ok: false; alasan: string }> => {
    if (currentUser?.peran !== 'aslab') return { ok: false, alasan: 'TIDAK_BERHAK' };
    if (dariLabId === keLabId) return { ok: false, alasan: 'SUDAH_DI_LAB_TUJUAN' };

    if (!isFirebaseConfigured) {
      const tujuan = labs.find((l) => l.id === keLabId);
      if (!tujuan) return { ok: false, alasan: 'LAB_TUJUAN_TIDAK_DITEMUKAN' };
      if (keanggotaanLab.some((k) => k.uid === uid && k.labId === keLabId)) {
        return { ok: false, alasan: 'SUDAH_DI_LAB_TUJUAN' };
      }
      const lama = keanggotaanLab.find((k) => k.uid === uid && k.labId === dariLabId);
      if (!lama) return { ok: false, alasan: 'ANGGOTA_TIDAK_DITEMUKAN' };
      setKeanggotaanLab((prev) => [
        ...prev.filter((k) => k.id !== lama.id),
        { ...lama, id: `${keLabId}_${uid}`, labId: keLabId, mataKuliah: tujuan.mataKuliah ?? lama.mataKuliah },
      ]);
      return { ok: true };
    }

    try {
      const hasilTx = await runTransaction<
        { ok: true; peranAnggota: string } | { ok: false; alasan: string }
      >(
        db,
        async (tx) => {
          const refLama = doc(db, 'keanggotaanKelas', `${dariLabId}_${uid}`);
          const refBaru = doc(db, 'keanggotaanKelas', `${keLabId}_${uid}`);
          const tujuan = await tx.get(doc(db, 'kelasPraktikum', keLabId));
          const baru = await tx.get(refBaru);
          const lama = await tx.get(refLama);
          if (!tujuan.exists()) return { ok: false, alasan: 'LAB_TUJUAN_TIDAK_DITEMUKAN' };
          if (baru.exists()) return { ok: false, alasan: 'SUDAH_DI_LAB_TUJUAN' };
          if (!lama.exists()) return { ok: false, alasan: 'ANGGOTA_TIDAK_DITEMUKAN' };
          const peranAnggota = String(lama.data().peran || 'praktikan');
          tx.delete(refLama);
          tx.set(refBaru, {
            kelasId: keLabId,
            mataKuliahId: tujuan.data().mataKuliahId || '',
            mataKuliahNama: tujuan.data().mataKuliahNama || lama.data().mataKuliahNama || '',
            uid,
            peran: peranAnggota,
            createdAt: nowLocalISO(),
          });
          return { ok: true, peranAnggota };
        },
      );
      if (!hasilTx.ok) return hasilTx;
      if (hasilTx.peranAnggota === 'asprak') {
        await Promise.all([
          sinkronAsprakKelasFirestore(dariLabId),
          sinkronAsprakKelasFirestore(keLabId),
        ]);
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, alasan: kodeGagalTulis(err) };
    }
  };
  const mulaiPembayaran = async (
    tagihanId: string,
  ): Promise<
    { ok: true; redirectUrl: string; orderId: string } | { ok: false; alasan: string }
  > => {
    if (!tagihanId) return { ok: false, alasan: 'TAGIHAN_TIDAK_DITEMUKAN' };
    const hasil = await panggilServerBayar('/pembayaran/buat', { tagihanId });
    if (!hasil.ok) return hasil;
    const { redirectUrl, orderId } = hasil.data;
    if (typeof redirectUrl !== 'string' || typeof orderId !== 'string') {
      return { ok: false, alasan: 'SERVER_ERROR' };
    }
    return { ok: true, redirectUrl, orderId };
  };

  // Melempar Error saat gagal supaya UI bisa menampilkan Toast.
  const sinkronPembayaran = async (orderId: string): Promise<void> => {
    const hasil = await panggilServerBayar('/pembayaran/sinkron', { orderId });
    if (!hasil.ok) throw new Error(hasil.alasan);
  };

  const getRingkasanLab = (rentang: Rentang): RingkasanLab =>
    hitungRingkasanLab({
      rentang,
      labs,
      sesi,
      keanggotaan: keanggotaanLab,
      tagihan,
      users: mergedUsers,
      aslabId: currentUser?.peran === 'aslab' ? currentUser.id : undefined,
      now: sekarang(),
    });

  const value = useMemo<SessionContextValue>(
    () => ({
      isLiveFirebase: isFirebaseConfigured,
      loading,
      error,
      clearError,
      errorAksi,
      clearErrorAksi,
      retrySync,
      users: mergedUsers,
      currentUser,
      labs,
      mataKuliahList,
      kelasPraktikum: kelasList,
      sesi,
      kehadiran,
      izin,
      updateLab,
      savePushToken,
      getStatusEfektif,
      login,
      loginWithEmail,
      registerUser,
      logout,
      openSession,
      closeSession,
      reopenSession,
      renewSessionQr,
      createSession,
      createSesiBulk,
      updateSession,
      deleteSession,
      markAttendance,
      submitIzin,
      reviewIzin,
      getSesiById,
      getKehadiranSesi,
      getKehadiranPraktikan,
      sudahPresensi,
      getIzinSesi,
      getIzinPraktikan,
      getIzinBySesiPraktikan,
      keanggotaanLab,
      tagihan,
      pembayaran,
      deleteLab,
      createLab,
      createLabsBulk,
      addAnggotaBulk,
      pindahAnggota,
      simpanMataKuliah,
      hapusMataKuliah,
      hapusAnggota,
      mulaiPembayaran,
      sinkronPembayaran,
      getRingkasanLab,

    }),
    [
      loading,
      error,
      errorAksi,
      mergedUsers,
      currentUser,
      labs,
      mataKuliahList,
      kelasList,
      sesi,
      kehadiran,
      izin,
      keanggotaanLab,
      tagihan,
      pembayaran,
      tick,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession harus dipakai di dalam <SessionProvider>');
  }
  return ctx;
}