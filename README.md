# Orbit — Daftar Tugas 3D

Aplikasi to-do list interaktif dengan adegan 3D dari Three.js: setiap tugas jadi satu titik yang mengorbit inti kristal. Tugas yang selesai pindah ke lintasan dalam, dan inti makin terang seiring progres.

## Fitur
- Prioritas (rendah, sedang, tinggi) dan tenggat, dengan penanda lewat tenggat
- Centang, ubah nama (dobel-klik), hapus dengan tombol urungkan
- Filter Semua / Aktif / Selesai, pencarian, urutan manual / prioritas / tenggat
- Geser urutan dengan seret atau tombol panah
- Titik 3D dan daftar saling terhubung (hover dan klik)
- Tersimpan otomatis di `localStorage`
- Pintasan: `N` tugas baru, `/` cari
- Menghormati setelan *reduced motion*; daftar tetap jalan tanpa WebGL

## Menjalankan
Buka lewat server lokal (modul ES tidak bisa dibuka langsung dari `file://`):

```
python -m http.server 8000
```

Lalu buka http://localhost:8000.

## Teknologi
HTML, CSS, dan JavaScript murni, plus Three.js 0.170 (dari CDN) dengan efek bloom.
