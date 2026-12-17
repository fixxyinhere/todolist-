# Orbit — Daftar Tugas 3D

Aplikasi to-do list interaktif dengan adegan 3D dari Three.js. Setiap proyek adalah planet yang mengorbit matahari, dan setiap tugas adalah bulan yang mengorbit planetnya. Bisa dipasang di layar utama (PWA) dan tetap jalan offline.

## Fitur
- **Planet per proyek:** Kerja, Kuliah, dan Pribadi. Klik planet (atau pilih proyek di panel) dan kamera terbang ke sana.
- **Mode fokus (Pomodoro 3D):** pilih ikon timer di sebuah tugas. Kamera zoom ke bulannya, yang lain meredup, dan sisa waktu berjalan sebagai cincin cahaya (15, 25, atau 50 menit). Saat selesai, muncul ledakan partikel, bunyi lonceng, dan notifikasi.
- **Tema waktu:** warna langit dan cahaya 3D berganti mengikuti jam (pagi, siang, sore, malam), atau dipilih manual.
- **Daftar tugas:** prioritas, tenggat, ubah nama (dobel-klik), hapus dengan urungkan, filter, cari, urutkan, dan geser urutan.
- **Pengingat:** pilih jam dan hari untuk notifikasi tugas yang belum selesai. Isi pesan disusun di perangkat dari tugas lokal. (Pengiriman terjadwal butuh server push; sedang disiapkan dengan Supabase.)
- **Angka di ikon aplikasi:** jumlah tugas yang belum selesai (jika didukung perangkat).
- **PWA:** ikon di layar utama, layar penuh tanpa bilah browser, dan bekerja offline setelah kunjungan pertama.
- Data tersimpan di `localStorage` browser.
- Pintasan: `N` tugas baru, `/` cari, `Esc` kembali ke semua proyek.

## Menjalankan
Buka lewat server lokal (modul ES dan service worker tidak jalan dari `file://`):

```
python -m http.server 8000
```

Lalu buka http://localhost:8000.

## Teknologi
HTML, CSS, dan JavaScript murni, plus Three.js 0.170 (dari CDN) dengan efek bloom. Tanpa proses build.

Dibuat oleh [fixxy](https://github.com/fixxyinhere).
