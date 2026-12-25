---
name: Makalin Ops, gelap monokrom
colors:
  latar: '#09090A'
  isi: '#101011'
  panel: '#18181A'
  panel-2: '#1F1F22'
  panel-3: '#2B2B2F'
  tepi: '#2A2A2E'
  tepi-kuat: '#3D3D43'
  teks: '#F3F3F4'
  redup: '#A0A0A8'
  aksi: '#F3F3F4'
  di-aksi: '#111113'
  hijau: '#3DD598'
  merah: '#F98080'
  kuning: '#F2C14E'
  biru: '#8DB6FF'
  ungu: '#C0AEFB'
  oranye: '#FBA66B'
typography:
  fontFamily: Geist
  weights: [400, 500, 600]
radius:
  r: 14px
  r-k: 9px
  r-s: 6px
---

Berlaku untuk panel admin, app sales, login, dan form lamaran publik (`/daftar`). Token ada di `:root` pada `src/styles.css`. Pakai token, jangan tulis kode warna langsung di JSX.

## Prinsip

1. **Kedalaman dari tingkat abu.** `latar` < `isi` < `panel` < `panel-2` < `panel-3`. Kartu tidak pakai garis tepi atau bayangan.
2. **Putih untuk aksi utama dan angka.** Satu tombol putih per area. Tombol lain abu.
3. **Warna untuk status.** Hijau berhasil/lunas, merah gagal/macet, kuning menunggu, biru dan ungu untuk kategori. Latar status pakai pasangan `-l`.
4. **Tipis.** Garis 1px, berat huruf paling tebal 600.

## Tata letak

- Sidebar menyatu dengan latar. Isi halaman satu lembar `isi` dengan sudut membulat. Sidebar bisa dilipat jadi ikon.
- Judul halaman (`.db-judul`) tampil di desktop. Di bawah 900px nama halaman ada di bar atas, judulnya tinggal untuk pembaca layar.
- Halaman admin urutannya sama: judul + aksi (`.adm-kepala`), tab bergaris, lajur angka (`.adm-lajur`), baris alat (`.adm-alat`), lalu satu lembar isi. Angka ringkasan hanya di tab pertama dan tidak pakai kotak; yang perlu ditindak diberi kelas `perlu`.
- Baris alat tanpa kartu. Kalau filternya lebih dari dua, masukkan ke tombol Filter (`Saring` di `komponen/Ui.jsx`).
- Data berurutan waktu (transaksi, notifikasi) pakai `.adm-buku`: tanggal di kiri, isinya di kanan.
- App sales: satu angka besar per halaman, sisanya baris di dalam satu lembar (`.sl-lembar`), bukan kartu satu-satu. Di HP menunya di bawah, tombol Catat misah di pojok kanan, penandanya geser pelan; mulai 1000px menu pindah ke samping.
- Tabel lebar digeser di dalam kartunya. Halaman tidak boleh meluber ke samping.

## Tulisan

- Huruf biasa, bukan kapital semua dan tanpa jarak huruf lebar.
- Angka dan kode pakai `tabular-nums`, bukan font monospace.
- Kontras teks minimal 4,5:1.

## Komponen

- **Tombol:** `.btn` abu, `.btn.utama` putih, `.btn.bahaya` merah redup untuk hapus.
- **Tab halaman:** teks dengan garis bawah putih di yang aktif. **Pilihan tampilan:** wadah `panel`, yang aktif `panel-3`.
- **Kolom isian:** `panel-2`, garis `tepi`, fokus pakai cincin `cincin`.
- **Chip:** latar redup, teks warna status, sudut `r-s`.
- **Modal:** lebar bawaan 560px, sudut 18px. Detail data dibuka di laci kanan.
- **Grafik:** garis utuh untuk masuk, putus-putus untuk keluar, jadi tetap terbaca tanpa warna. Bulan berjalan ditandai pil putih. Selalu ada tombol "Lihat angka".
- **Kosong:** kotak garis putus-putus, satu kalimat, dan tombol aksi kalau ada.
