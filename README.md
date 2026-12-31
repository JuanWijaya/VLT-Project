# VLT (Velgryn Learning Tracking)

Aplikasi web personal untuk mengelola pembelajaran mandiri dalam satu alur terpadu: **Plan** (roadmap course, jadwal, deadline, prioritas harian), **Execute** (sesi fokus Pomodoro dengan pelacakan aktual), dan **Track** (analitik progres dan konsistensi berbasis data nyata), dilengkapi asisten input **Velda AI**.

---

## Tujuan Platform

Belajar mandiri sering kali terpecah di banyak alat: daftar materi di catatan, jadwal di kalender, timer di aplikasi terpisah, dan progres yang hanya dikira-kira. VLT menyatukan seluruh alur tersebut dalam satu sumber data yang konsisten dengan beberapa prinsip inti:

* **Pemisahan tegas antara rencana, target, dan realisasi:** Jadwal (blok waktu belajar), Deadline (target penyelesaian), dan Study Session (durasi fokus aktual) disimpan terpisah sehingga rencana selalu bisa dibandingkan dengan pelaksanaan nyata.
* **Data aktual tanpa angka palsu:** Seluruh statistik dan grafik di Analytics dihitung langsung dari sesi fokus dan status lesson yang tersimpan.
* **Kendali penuh di tangan pengguna:** Pembaruan roadmap selalu melewati validasi skema dan pratinjau diff (Preview & Merge), aksi dari Velda AI selalu meminta konfirmasi 1-klik sebelum disimpan, dan penghapusan lesson tidak menghapus riwayat sesi fokus historis.
* **Personal dan aman:** Dirancang untuk penggunaan pribadi (single-user) dengan autentikasi wajib dan isolasi data menggunakan Row-Level Security (RLS) pada setiap tabel di Supabase.

---

## Fitur Utama

### 1. Dashboard
* Ringkasan prioritas harian yang menggabungkan perhitungan skor deterministik (kedekatan deadline, jadwal hari ini, status lesson) dengan dukungan pengurutan manual.
* Widget jadwal hari ini, deadline terdekat, progres seluruh course aktif, serta ringkasan waktu fokus 7 hari terakhir.
* Pencarian global cepat untuk course, jadwal, dan deadline langsung dari header.

### 2. My Learning & AI Roadmap Generator
* **Impor Roadmap JSON v1.0:** Validasi struktur, versi skema (`schemaVersion: "1.0"`), keunikan `stable_id`, dan pratinjau perubahan (**Preview & Merge**) sebelum data diterapkan secara atomik. Status belajar lesson lama tetap dipertahankan saat impor ulang.
* **Susun & Kembangkan Course dengan AI:** Menyusun roadmap baru dari topik atau silabus mentah, maupun mengembangkan course yang sudah ada. Mendukung revisi berkali-kali lewat prompt, riwayat versi dengan tombol Undo, unduh draf `.json`, lalu masuk ke alur Preview & Merge.
* **Manajemen Course & Lesson:** Edit judul dan deskripsi course, edit judul serta link referensi (`referenceUrl`) lesson, atur urutan manual lesson, ubah status (`Belum dimulai`, `Sedang dipelajari`, `Selesai`), dan hapus course/lesson dengan dialog konfirmasi yang menampilkan relasi data terkait.

### 3. Calendar
* Pengelolaan **Jadwal** (rencana blok belajar) dan **Deadline** (target batas waktu) secara terpisah dalam tampilan kalender.
* Mendukung aktivitas umum maupun jadwal/deadline yang ditautkan ke course dan lesson tertentu.

### 4. Focus Room (Pomodoro)
* Timer Pomodoro (Fokus, Istirahat Pendek, Istirahat Panjang) dengan durasi yang dapat disesuaikan dan kaitan opsional ke course/lesson.
* Perhitungan durasi berbasis timestamp aktual dan checkpoint berkala, tetap berjalan di latar belakang saat berpindah tab/aplikasi belajar, mendukung pemulihan sesi sebagai dijeda saat browser tertutup mendadak, serta menjaga aturan satu sesi aktif per akun lintas perangkat.

### 5. Analytics
* Visualisasi total waktu fokus, grafik fokus harian, distribusi jam belajar (pagi, siang, sore, malam), tingkat konsistensi hari aktif, serta rincian progres per course untuk rentang 7 hari, 30 hari, maupun seluruh periode.

### 6. Velda AI (Asisten Percakapan VLT)
* Halaman asisten percakapan khusus VLT yang dapat diakses langsung dari sidebar (di atas tombol Log Out) maupun tombol pintas di header mobile.
* Membaca snapshot data aktual pengguna di Supabase (courses, lessons, jadwal aktif, deadline pending, dan ringkasan fokus 7 hari terakhir) untuk menjawab pertanyaan seputar rencana dan progres belajar.
* Mempermudah input lewat bahasa natural dengan **Kartu Konfirmasi 1-Klik** sebelum data disimpan:
  * Tambah jadwal ke Calendar.
  * Tambah deadline ke Calendar (termasuk memisahkan 1 deadline + 1 jadwal dari satu kalimat perintah).
  * Susun atau kembangkan roadmap course (dapat direvisi lewat chat sebelum disimpan).
  * Ubah status satu atau beberapa lesson sekaligus.

### 7. Settings & Backup
* Pengaturan tema tampilan (**Light**, **Dark**, atau **System**).
* Pengaturan durasi default timer Pomodoro.
* Ekspor dan pemulihan (**Backup & Restore**) data belajar dalam format JSON.

---

## Tech Stack

* **Frontend:** React 19, TypeScript, Vite 6, Vanilla CSS (Design Tokens Light/Dark), Lucide React.
* **Backend & Database:** Supabase (PostgreSQL, Row-Level Security, Authentication, RPC PostgreSQL, Edge Functions).
* **Integrasi AI:** Supabase Edge Functions (`ai-roadmap` dan `velda-chat`) yang memanggil API model Claude (mendukung Anthropic API maupun router kompatibel seperti NextRouter) dengan Structured Tool Use.
* **Deployment:** Vercel (Frontend SPA) dan Supabase Cloud (Database & Edge Functions).

---

## Struktur Proyek

```text
├── examples/
│   └── roadmap-react19.json          # Contoh file roadmap JSON skema v1.0
├── scripts/                          # Skrip pengujian logika domain (roadmap, calendar, focus, stage 5)
├── src/
│   ├── components/
│   │   ├── auth/                     # Halaman login
│   │   ├── backup/                   # Modal restore backup JSON
│   │   ├── calendar/                 # Modal jadwal dan deadline
│   │   ├── common/                   # Komponen UI reusable (Card, Badge, EmptyState)
│   │   ├── layout/                   # Sidebar, Header, MobileNav, AppLayout
│   │   ├── roadmap/                  # CourseCard, CourseDetailView, Import, AI Generator, Manage Modals
│   │   └── velda/                    # Kartu konfirmasi aksi Velda AI
│   ├── context/                      # AuthContext, FocusContext, ThemeContext
│   ├── lib/
│   │   ├── analytics/                # Perhitungan metrik analitik aktual
│   │   ├── backup/                   # Layanan ekspor dan restore backup
│   │   ├── calendar/                 # Layanan CRUD jadwal dan deadline
│   │   ├── focus/                    # Layanan sesi fokus, heartbeat, dan recovery
│   │   ├── priorities/               # Algoritma skor prioritas harian dan urutan manual
│   │   ├── roadmap/                  # Validator v1.0, diff merger, CRUD roadmap, dan layanan AI roadmap
│   │   ├── velda/                    # Klien sesi Velda AI dan eksekutor aksi terkonfirmasi
│   │   └── supabase.ts               # Inisialisasi Supabase client
│   ├── pages/                        # Dashboard, MyLearning, Calendar, FocusRoom, Analytics, Settings, Velda
│   ├── types/                        # Definisi tipe TypeScript per domain
│   ├── App.tsx                       # Root app dan navigasi halaman
│   ├── index.css                     # Design tokens (Light/Dark) dan gaya global
│   └── main.tsx                      # Entry point aplikasi
├── supabase/
│   ├── functions/
│   │   ├── ai-roadmap/index.ts       # Edge Function generator & revisi roadmap
│   │   └── velda-chat/index.ts       # Edge Function asisten percakapan Velda AI
│   └── migrations/                   # Skrip migrasi skema Postgres, RLS, dan RPC
├── .env.example                      # Template environment variables frontend
├── vercel.json                       # Konfigurasi SPA rewrite untuk Vercel
└── vite.config.ts                    # Konfigurasi build Vite
```

---

## Cara Menjalankan Secara Lokal

### Prasyarat
* Node.js v18 atau lebih baru
* Proyek Supabase aktif (untuk Auth, Database, dan Edge Functions)

### 1. Instalasi Dependensi
```bash
npm install
```

### 2. Konfigurasi Environment Variables
Salin `.env.example` menjadi `.env.local`, lalu isi kredensial publik proyek Supabase:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-or-anon-key>
```

> API key model AI tidak pernah disimpan di frontend. Seluruh pemanggilan AI berjalan melalui Supabase Edge Functions menggunakan Supabase Secrets.

### 3. Siapkan Database Supabase
Jalankan file migrasi SQL di folder `supabase/migrations/` secara berurutan melalui SQL Editor Supabase atau Supabase CLI:
1. `20261027000000_init_vlt_schema.sql`
2. `20261027010000_roadmap_import_rpc.sql`
3. `20261027020000_calendar_and_scheduling.sql`
4. `20261029000000_study_sessions_and_focus_room.sql`

### 4. Deploy Edge Functions & Pasang Secrets (Untuk Fitur AI)
```bash
npx supabase login
npx supabase link --project-ref <project-ref>

# Secret wajib
npx supabase secrets set ANTHROPIC_API_KEY="<api-key-kamu>"

# Secret opsional (jika memakai router pihak ketiga atau ingin mengganti model default)
npx supabase secrets set ANTHROPIC_BASE_URL="https://api.nextrouter.site"
npx supabase secrets set CLAUDE_MODEL="claude-haiku-4-5"
# npx supabase secrets set AI_API_FORMAT="openai"

# Deploy kedua Edge Function
npx supabase functions deploy ai-roadmap
npx supabase functions deploy velda-chat
```

### 5. Jalankan Aplikasi
```bash
# Mode pengembangan
npm run dev

# Build produksi (pengecekan TypeScript + bundle Vite)
npm run build
```

---

## Format Skema Roadmap JSON v1.0

Setiap impor roadmap manual maupun hasil generate AI mengikuti kontrak skema v1.0 (lihat contoh lengkap di `examples/roadmap-react19.json`):

```json
{
  "schemaVersion": "1.0",
  "course": {
    "id": "crs-react-19-mastery",
    "title": "React 19 & Next-Gen Patterns",
    "description": "Roadmap pembelajaran fitur utama React 19."
  },
  "lessons": [
    {
      "id": "lsn-r19-001",
      "title": "Fondasi React 19: useActionState & Server Functions",
      "order": 1,
      "referenceUrl": "https://react.dev/reference/rsc/server-functions"
    }
  ]
}
```
