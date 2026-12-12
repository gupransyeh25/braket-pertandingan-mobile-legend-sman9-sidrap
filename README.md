# Sidrap Arena — Bagan Turnamen

Aplikasi bracket turnamen statis tanpa dependensi untuk SMAN 9 Sidrap. Aplikasi hanya membaca spreadsheet Google publik; tidak mengubah spreadsheet. Belum ada roster yang dimasukkan ke aplikasi: tab yang tersedia saat ini berisi panduan.

Wallpaper hero pada halaman utama disediakan oleh pengguna; pengguna mengonfirmasi memiliki hak atau izin untuk memublikasikannya pada situs ini.

## Menjalankan lokal

Jalankan server HTTP dari folder proyek (browser memerlukan origin HTTP untuk mengambil data Google Sheets):

```powershell
python -m http.server 4173
```

Buka `http://localhost:4173`. Data diperiksa ulang setiap 30 detik dan dapat diperbarui manual. Spreadsheet harus memiliki izin lihat “siapa saja dengan link”.

## Format spreadsheet

- **Tab roster:** satu tim per baris, dengan header `Nama Tim`, `Team Name`, `Team`, `Tim`, `Squad`, `Nama Squad`, atau `Nama Regu`. Kolom `Status` bersifat opsional; status batal, ditolak, dan tidak valid tidak dihitung. Bagan mendukung 4–7 nama tim unik.
- **Tab hasil (opsional):** masukkan GID tab hasil secara terpisah di aplikasi. Header wajib `Tim 1` / `Team 1` dan `Tim 2` / `Team 2`; header opsional `Skor 1`, `Skor 2`, `Pemenang`, dan `Status`. Hasil dicocokkan berdasarkan pasangan nama tim.
- GID adalah angka setelah `gid=` pada URL Google Sheets. Masukkan GID tab roster di panel sumber setelah tab roster tersedia; tab yang saat ini aktif hanya berisi panduan. Preferensi disimpan di browser.

Format bagan single elimination, dengan bye otomatis untuk unggulan teratas jika jumlah tim bukan pangkat dua. Urutan roster menentukan unggulan. Juara ditampilkan setelah pemenang final dapat ditentukan dari tab hasil.

## Pengujian

```powershell
node --test .\tests\bracket.test.js
```
