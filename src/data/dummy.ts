export type Peran = 'asisten' | 'praktikan' | 'aslab';
export type StatusSesi = 'TERJADWAL' | 'DIBUKA' | 'SELESAI';
export type StatusIzin = 'MENUNGGU' | 'DITERIMA' | 'DITOLAK';

export type User = {
  id: string;
  nama: string;
  email?: string;
  nim?: string;
  peran: Peran;
  kelas?: string;
  pushToken?: string;
  statusAkun?: 'AKTIF' | 'NONAKTIF';
};

export type Sesi = {
  id: string;
  namaPraktikum: string;
  topik?: string;
  kelas: string;
  lab: string;
  labId?: string;
  /** Format YYYY-MM-DD */
  tanggal: string;
  /** Format HH:mm */
  jamMulai: string;
  /** Format HH:mm */
  jamSelesai: string;
  /** Asprak pertama. Dipertahankan agar layar lama tidak patah; sumber utama kini asprakIds. */
  asistenId: string;
  /** Dua asprak pengampu kelas (Sprint 4). */
  asprakIds?: string[];
  status: StatusSesi;
  deskripsi: string;
  kapasitas?: number;
  /** Token unik QR presensi yang berlaku terbatas (maks. 15 menit) */
  qrToken?: string;
  /** Epoch ms batas waktu berlaku QR (maks. 15 menit atau jam selesai sesi) */
  qrExpiresAt?: number;
  kelasId?: string;
  mataKuliahId?: string;
  pertemuanKe?: number;
  /** Disalin dari mata kuliah saat sesi dibuat. */
  graceMenit?: number;
  dendaNominal?: number;
  /** uid asprak yang membuka / menutup sesi */
  dibukaOleh?: string;
  ditutupOleh?: string;
  /**
   * Epoch ms saat sesi pertama kali dibuka (waktu server terkoreksi).
   * Menjadi acuan grace period: 15 menit dihitung dari sini, bukan dari jam
   * jadwal. Sesi lama tanpa field ini memakai `jamMulai` sebagai fallback.
   */
  dibukaPada?: number;
};

export type SesiInput = {
  namaPraktikum: string;
  topik?: string;
  kelas: string;
  lab: string;
  labId?: string;
  tanggal: string;
  jamMulai: string;
  jamSelesai: string;
  deskripsi: string;
  kapasitas?: number;
  id?: string;
  asistenId?: string;
  asprakIds?: string[];
  kelasId?: string;
  mataKuliahId?: string;
  pertemuanKe?: number;
  graceMenit?: number;
  dendaNominal?: number;
};

export type Kehadiran = {
  id: string;
  sesiId: string;
  kelasId?: string;
  labId?: string;
  praktikanId: string;
  namaPraktikan?: string;
  nimPraktikan?: string;
  kelasPraktikan?: string;
  /** ISO string, diisi otomatis saat presensi */
  waktuHadir: string;
  lat?: number;
  lng?: number;
  jarak?: number;
  akurasi?: number;
  statusKehadiran?: 'TEPAT_WAKTU' | 'TERLAMBAT';
  menitTerlambat?: number;
  tagihanId?: string;
};

export type Izin = {
  id: string;
  sesiId: string;
  praktikanId: string;
  namaPraktikan?: string;
  nimPraktikan?: string;
  kelasPraktikan?: string;
  alasan: string;
  /** Prediksi kategori dari model AI (sebagai informasi pendukung asisten) */
  kategoriAi: string;
  ringkasanAi?: string;
  status: StatusIzin;
  waktuPengajuan: string;
  waktuKeputusan?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  sentimenAi?: string;
  /** true bila klasifikasi dibuat oleh fallback lokal (layanan AI tidak tersedia). */
  aiFallback?: boolean;
};

/**
 * Lab = ruangan fisik (nama, alamat, lat, lng, radius).
 * Field di bawah komentar "DEPRECATED" masih dipakai oleh kelasKeLab di
 * SessionContext, yang memproyeksikan kelas praktikum ke bentuk Lab untuk layar
 * lama. Dihapus di issue lanjutan setelah layar itu pindah ke kelasList.
 */
export type Lab = {
  id: string;
  nama: string;
  alamat: string;
  lat: number;
  lng: number;
  /** Radius presensi dalam meter */
  radius: number;
  updatedAt?: string;
  // DEPRECATED (pindah ke MataKuliah / KelasPraktikum)
  mataKuliah?: string;
  ruanganLab?: string;
  jumlahPertemuan?: number;
  aslabId?: string;
  graceMenit?: number;
  dendaNominal?: number;
  ruanganLabId?: string;
  kodeKelas?: string;
  hariRutin?: number;
  jamMulai?: string;
  jamSelesai?: string;
  tanggalMulai?: string;
};

/** Master mata kuliah + aturan seragam (koleksi mataKuliah). */
export type MataKuliah = {
  id: string;
  nama: string;
  jumlahPertemuan: number;
  graceMenit: number;
  dendaNominal: number;
  createdBy?: string;
  updatedAt?: string;
};

/** Kelas praktikum + jadwal rutin mingguan (koleksi kelasPraktikum). */
export type KelasPraktikum = {
  id: string;
  mataKuliahId: string;
  mataKuliahNama: string;
  kodeKelas: string;
  namaKelas: string;
  labId: string;
  labNama: string;
  /** 0=Minggu ... 6=Sabtu */
  hariRutin: number;
  jamMulai: string;
  jamSelesai: string;
  /** YYYY-MM-DD, tanggal pertemuan ke-1 */
  tanggalMulai: string;
  jumlahPertemuan: number;
  graceMenit: number;
  dendaNominal: number;
  /** Wajib 2 asprak pengampu */
  asprakIds: string[];
  createdBy?: string;
  updatedAt?: string;
};

/** Anggota kelas (koleksi keanggotaanKelas, ID = {kelasId}_{uid}). */
export type KeanggotaanKelas = {
  id: string;
  kelasId: string;
  mataKuliahId: string;
  mataKuliahNama: string;
  uid: string;
  peran: 'praktikan' | 'asprak';
  createdAt?: string;
};

export type Koordinat = {
  lat: number;
  lng: number;
  /** Akurasi GPS dalam meter */
  akurasi?: number;
};

export type AlasanTolak =
  | 'LUAR_RADIUS'
  | 'SUDAH_PRESENSI'
  | 'SESI_TIDAK_DIBUKA'
  | 'SESI_SUDAH_DITUTUP'
  | 'BELUM_WAKTUNYA'
  | 'WAKTU_HABIS'
  | 'KOORDINAT_TIDAK_ADA'
  | 'JARINGAN'
  | 'LAB_BELUM_DIATUR'
  | 'SUDAH_IZIN'
  | 'DI_LUAR_JAM_OPERASIONAL'
  | 'SUDAH_DIBUKA'
  | 'SUDAH_DITUTUP'
  | 'TIDAK_BERHAK';


export type HasilAksi =
  | { ok: true; jarak?: number; notifGagal?: boolean }
  | { ok: false; alasan: AlasanTolak };

/** Skema lama (keanggotaanLab). Dipertahankan sementara selama migrasi. */
export type Keanggotaan = {
  id: string; labId: string; uid: string;
  peran: 'praktikan' | 'asprak'; mataKuliah: string;
};
export type Tagihan = {
  id: string; praktikanId: string; sesiId: string; labId: string;
  kelasId?: string;
  kehadiranId: string; nominal: number; menitTerlambat: number;
  status: 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'DIBEBASKAN';
  dibuatPada: string; dibayarPada?: string; izinId?: string;
};
export type Pembayaran = {
  id: string; tagihanId: string; praktikanId: string; nominal: number;
  status: 'pending' | 'success' | 'failed'; statusMidtrans: string;
  metode?: string; dibuatPada: string; diperbaruiPada: string;
};
export type HasilBulk = {
  berhasil: number; gagal: { baris: number; alasan: string }[];
};

/** Default bila mata kuliah / sesi belum punya graceMenit / dendaNominal. Satu sumber untuk seluruh app. */
export const GRACE_DEFAULT_MENIT = 15;
export const DENDA_DEFAULT_NOMINAL = 5000;
export const RADIUS_DEFAULT_LAB = 100;

const WIB_MS = 7 * 60 * 60 * 1000;
const HARI_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

const tanggalOffset = (hari: number): string => {
  const d = new Date(Date.now() + WIB_MS + hari * HARI_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

const jamOffset = (menit: number): string => {
  const d = new Date(Date.now() + WIB_MS);
  const total = d.getUTCHours() * 60 + d.getUTCMinutes() + menit;
  const c = Math.min(Math.max(total, 0), 23 * 60 + 59);
  return `${pad(Math.floor(c / 60))}:${pad(c % 60)}`;
};

const waktuWib = (tanggal: string, jam: string, detik = '00'): string =>
  `${tanggal}T${jam}:${detik}+07:00`;

const HARI_INI = tanggalOffset(0);
const KEMARIN = tanggalOffset(-1);
const DUA_HARI_LALU = tanggalOffset(-2);
const BESOK = tanggalOffset(1);
const LUSA = tanggalOffset(2);

const user = (
  id: string, nama: string, email: string, peran: Peran, nim?: string, kelas?: string,
): User => ({ id, nama, email, peran, ...(nim ? { nim } : {}), ...(kelas ? { kelas } : {}) });

export const USERS: User[] = [
  user('a1', 'Budi Santoso', 'budi.santoso@tapin.ac.id', 'asisten', '2210512001'),
  user('a2', 'Siti Rahma', 'siti.rahma@tapin.ac.id', 'asisten', '2210512002'),
  user('al1', 'Aslab Utama', 'aslab@tapin.ac.id', 'aslab'),
  user('p1', 'Andi Pratama', 'andi.pratama@tapin.ac.id', 'praktikan', '2310512001', 'IF-2A'),
  user('p2', 'Bella Putri', 'bella.putri@tapin.ac.id', 'praktikan', '2310512002', 'IF-2A'),
  user('p3', 'Citra Dewi', 'citra.dewi@tapin.ac.id', 'praktikan', '2310512003', 'IF-2A'),
  user('p4', 'Dimas Saputra', 'dimas.saputra@tapin.ac.id', 'praktikan', '2310512004', 'IF-2A'),
  user('p5', 'Eka Lestari', 'eka.lestari@tapin.ac.id', 'praktikan', '2310512005', 'IF-2B'),
  user('p6', 'Fajar Nugroho', 'fajar.nugroho@tapin.ac.id', 'praktikan', '2310512006', 'IF-2B'),
  user('p7', 'Gita Maharani', 'gita.maharani@tapin.ac.id', 'praktikan', '2310512007', 'IF-2B'),
  user('p8', 'Hendra Wijaya', 'hendra.wijaya@tapin.ac.id', 'praktikan', '2310512008', 'IF-2B'),
];

export const SESI_SEED: Sesi[] = [
  {
    id: 'ses-1', namaPraktikum: 'Pemrograman Web', topik: 'React State & Event Handling',
    kelas: 'IF-2A', lab: 'Lab AP', labId: 'lab-ap', tanggal: HARI_INI,
    jamMulai: jamOffset(-30), jamSelesai: jamOffset(90), asistenId: 'a1', status: 'DIBUKA',
    deskripsi: 'Pertemuan 4: Layout responsif dengan flexbox dan komponen React.', kapasitas: 32,
  },
  {
    id: 'ses-2', namaPraktikum: 'Basis Data', topik: 'Query Lanjutan & Join',
    kelas: 'IF-2A', lab: 'Lab B', labId: 'lab-b', tanggal: BESOK,
    jamMulai: '10:15', jamSelesai: '12:15', asistenId: 'a1', status: 'TERJADWAL',
    deskripsi: 'Pertemuan 4: Normalisasi tabel dan relasi antar entitas.', kapasitas: 32,
  },
  {
    id: 'ses-3', namaPraktikum: 'Jaringan Komputer', topik: 'Konfigurasi Routing Dasar',
    kelas: 'IF-2B', lab: 'Lab C', labId: 'lab-c', tanggal: BESOK,
    jamMulai: '13:00', jamSelesai: '15:00', asistenId: 'a1', status: 'TERJADWAL',
    deskripsi: 'Pertemuan 3: Konfigurasi IP statis dan pengujian konektivitas.', kapasitas: 30,
  },
  {
    id: 'ses-4', namaPraktikum: 'Sistem Operasi', topik: 'Manajemen Proses Linux',
    kelas: 'IF-2B', lab: 'Lab D', labId: 'lab-d', tanggal: KEMARIN,
    jamMulai: '08:00', jamSelesai: '10:00', asistenId: 'a2', status: 'SELESAI',
    deskripsi: 'Pertemuan 3: Manajemen proses dan perintah dasar Linux.', kapasitas: 30,
  },
  {
    id: 'ses-5', namaPraktikum: 'Pemrograman Web', topik: 'Layout Responsif & Flexbox',
    kelas: 'IF-2B', lab: 'Lab AP', labId: 'lab-ap', tanggal: LUSA,
    jamMulai: '10:15', jamSelesai: '12:15', asistenId: 'a1', status: 'TERJADWAL',
    deskripsi: 'Pertemuan 4: Layout responsif dengan flexbox dan komponen React.', kapasitas: 32,
  },
  {
    id: 'ses-6', namaPraktikum: 'Basis Data', topik: 'Normalisasi & Relasi Entitas',
    kelas: 'IF-2A', lab: 'Lab B', labId: 'lab-b', tanggal: DUA_HARI_LALU,
    jamMulai: '13:00', jamSelesai: '15:00', asistenId: 'a1', status: 'SELESAI',
    deskripsi: 'Pertemuan 3: Pemodelan ERD dan transformasi skema relasional.', kapasitas: 32,
  },
  {
    id: 'ses-7', namaPraktikum: 'Sistem Operasi', topik: 'Penjadwalan Proses',
    kelas: 'IF-2A', lab: 'Lab C', labId: 'lab-c', tanggal: KEMARIN,
    jamMulai: '13:00', jamSelesai: '15:00', asistenId: 'a2', status: 'DIBUKA',
    deskripsi: 'Pertemuan 4: Algoritma penjadwalan FCFS, SJF, dan Round Robin.', kapasitas: 32,
  },
];

export const KEHADIRAN_SEED: Kehadiran[] = [
  { id: 'kehadiran-ses-4-p5', sesiId: 'ses-4', praktikanId: 'p5', waktuHadir: waktuWib(KEMARIN, '08:03'), lat: -7.04818, lng: 110.44077, jarak: 6, akurasi: 10 },
  { id: 'kehadiran-ses-4-p6', sesiId: 'ses-4', praktikanId: 'p6', waktuHadir: waktuWib(KEMARIN, '08:07'), lat: -7.04834, lng: 110.44084, jarak: 14, akurasi: 15 },
  { id: 'kehadiran-ses-4-p7', sesiId: 'ses-4', praktikanId: 'p7', waktuHadir: waktuWib(KEMARIN, '08:15'), lat: -7.04812, lng: 110.44077, jarak: 13, akurasi: 12 },
  { id: 'kehadiran-ses-6-p1', sesiId: 'ses-6', praktikanId: 'p1', waktuHadir: waktuWib(DUA_HARI_LALU, '13:04'), lat: -7.04817, lng: 110.44078, jarak: 8, akurasi: 9 },
  { id: 'kehadiran-ses-1-p2', sesiId: 'ses-1', praktikanId: 'p2', waktuHadir: waktuWib(HARI_INI, jamOffset(-25)), lat: -7.049, lng: 110.44149, jarak: 4, akurasi: 8 },
];

export const IZIN_SEED: Izin[] = [
  {
    id: 'izin-ses-1-p3', sesiId: 'ses-1', praktikanId: 'p3',
    alasan: 'Tidak dapat mengikuti praktikum karena sedang demam tinggi dan disarankan istirahat oleh dokter klinik kampus.',
    kategoriAi: 'Sakit / Medis',
    ringkasanAi: 'Alasan berkaitan dengan kondisi kesehatan medis (demam tinggi & pemeriksaan klinik).',
    status: 'MENUNGGU', waktuPengajuan: waktuWib(HARI_INI, jamOffset(-60)),
  },
  {
    id: 'izin-ses-2-p4', sesiId: 'ses-2', praktikanId: 'p4',
    alasan: 'Mewakili jurusan dalam lomba pemrograman tingkat nasional sesuai surat tugas dekanat.',
    kategoriAi: 'Kegiatan Akademik / Delegasi',
    ringkasanAi: 'Alasan berkaitan dengan penugasan resmi kampus atau kompetisi akademik.',
    status: 'DITERIMA', waktuPengajuan: waktuWib(KEMARIN, '19:15'),
    waktuKeputusan: waktuWib(KEMARIN, '20:10'), reviewedAt: waktuWib(KEMARIN, '20:10'), reviewedBy: 'a1',
  },
];

const labSeed = (
  id: string, nama: string, alamat: string, lat: number, lng: number, mataKuliah: string,
): Lab => ({
  id, nama, alamat, lat, lng, radius: RADIUS_DEFAULT_LAB, mataKuliah, aslabId: 'al1',
  graceMenit: GRACE_DEFAULT_MENIT, dendaNominal: DENDA_DEFAULT_NOMINAL,
});

export const LABS_SEED: Lab[] = [
  labSeed('lab-ap', 'Lab AP', 'Gedung Dekanat FSM UNDIP', -7.0490375, 110.441484375, 'Pemrograman Web'),
  labSeed('lab-b', 'Lab B', 'Gedung E FSM UNDIP, lantai 2', -7.0482375, 110.440765625, 'Basis Data'),
  labSeed('lab-c', 'Lab C', 'Gedung E FSM UNDIP, lantai 2', -7.0482375, 110.440765625, 'Jaringan Komputer'),
  labSeed('lab-d', 'Lab D', 'Gedung E FSM UNDIP, lantai 2', -7.0482375, 110.440765625, 'Sistem Operasi'),
];

const anggotaLab = (
  labId: string,
  mataKuliah: string,
  peran: Keanggotaan['peran'],
  uids: string[],
): Keanggotaan[] =>
  uids.map((uid) => ({ id: `${labId}_${uid}`, labId, uid, peran, mataKuliah }));

/** Keanggotaan awal untuk mode dummy (id dokumen = {labId}_{uid}). */
export const KEANGGOTAAN_SEED: Keanggotaan[] = [
  ...anggotaLab('lab-ap', 'Pemrograman Web', 'praktikan', ['p1', 'p2', 'p3', 'p4']),
  ...anggotaLab('lab-ap', 'Pemrograman Web', 'asprak', ['a1']),
  ...anggotaLab('lab-b', 'Basis Data', 'praktikan', ['p1', 'p2', 'p3', 'p4']),
  ...anggotaLab('lab-b', 'Basis Data', 'asprak', ['a1']),
  ...anggotaLab('lab-c', 'Jaringan Komputer', 'praktikan', ['p5', 'p6', 'p7', 'p8']),
  ...anggotaLab('lab-c', 'Jaringan Komputer', 'asprak', ['a1']),
  ...anggotaLab('lab-d', 'Sistem Operasi', 'praktikan', ['p5', 'p6', 'p7', 'p8']),
  ...anggotaLab('lab-d', 'Sistem Operasi', 'asprak', ['a2']),
];
