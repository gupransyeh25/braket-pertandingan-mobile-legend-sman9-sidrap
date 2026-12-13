# Sidrap Arena — Bagan Turnamen

Aplikasi bracket turnamen statis tanpa dependensi untuk SMAN 9 Sidrap. Aplikasi membaca spreadsheet Google publik dan tidak mengubahnya; admin mengelola roster dan hasil langsung di spreadsheet. Tab yang tersedia saat ini berisi panduan.

Wallpaper hero pada halaman utama disediakan oleh pengguna; pengguna mengonfirmasi memiliki hak atau izin untuk memublikasikannya pada situs ini.

## Menjalankan lokal

Jalankan server HTTP dari folder proyek (browser memerlukan origin HTTP untuk mengambil data Google Sheets):

```powershell
python -m http.server 4173
```

Buka `http://localhost:4173`. Data diperiksa ulang setiap 30 detik dan dapat diperbarui manual. Spreadsheet harus memiliki izin lihat “siapa saja dengan link”.

## Format spreadsheet

- **Tab roster:** tepat enam tim unik, satu tim per baris, dengan header `Nama Tim`, `Team Name`, `Team`, `Tim`, `Squad`, `Nama Squad`, atau `Nama Regu`. Kolom `Status` bersifat opsional; status batal, ditolak, dan tidak valid tidak dihitung. Urutan roster menentukan unggulan; unggulan pertama dan kedua mendapat bye.
- **Tab hasil (opsional):** masukkan GID tab hasil secara terpisah di aplikasi. Header wajib `Tim 1` / `Team 1` dan `Tim 2` / `Team 2`; header opsional `Skor 1`, `Skor 2`, `ID Match`, `Pemenang`, dan `Status`. Admin menambahkan hasil pertandingan yang sudah dimainkan. Hasil dicocokkan berdasarkan pasangan nama tim; isi ID dari kartu (misalnya `W1-2`) jika pasangan yang sama bertemu lagi, seperti di Grand Final. Tandai pertandingan aktif sebagai `Berlangsung` agar belum memajukan tim.
- GID adalah angka setelah `gid=` pada URL Google Sheets. Masukkan GID tab roster di panel sumber setelah tab roster tersedia; tab yang saat ini aktif hanya berisi panduan. Preferensi disimpan di browser.

Bagan memakai format double elimination untuk enam tim: jalur pemenang, jalur pecundang, dan satu Grand Final tanpa reset. Hanya hasil dari pertandingan yang selesai memajukan tim. Juara ditampilkan setelah hasil Grand Final terbaca.

## Pengujian

```powershell
node --test .\tests\bracket.test.js
```
