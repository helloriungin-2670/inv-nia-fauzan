# Wedding Embroidery

Tema undangan baru dengan struktur yang mengikuti Pearl, dibuat sebagai project terpisah.

Jalankan `npm run dev` atau `node server.mjs`, lalu buka http://localhost:8789/.
Tanpa instalasi dependency tambahan. `preview.html` menyediakan pratinjau HP 390px, HP 320px, dan desktop.

## Data ilustratif
Aditya Pratama & Kirana Ayuningtyas. Sabtu, 20 November 2027, Yogyakarta. Nama keluarga, tempat, kisah cinta, rekening, ucapan, dan foto semuanya merupakan data dummy. Foto pasangan dibuat dengan AI. Tautan peta membuka pencarian Yogyakarta, karena lokasi acara bersifat ilustratif.

Teks dan markup ada di `index.html`; konfigurasi tanggal, rekening, foto, dan contoh ucapan ada di `data.js`. Perilaku interaktif ada di `app.js`. Gaya dan animasi ada di `style.css`.

## Aset dan gerak
Sepuluh gambar dibuat satu per satu melalui built-in Imagegen. Prompt lengkap serta sumber file tercatat dalam `generated-assets.json`. Aset PNG asli mempertahankan transparansi; ekspor WebP yang lebih ringan digunakan oleh halaman. `motion-manifest.json` menjelaskan urutan, kedalaman, serta gerakan tiap lapisan.

Pembuka terdiri dari badan amplop dan tutup renda yang ditumpuk. Segel dilepas, tutup terangkat ke atas pada engsel atas (rotateX positif), kemudian kertas ivory bertuliskan “You are cordially invited” muncul. Transisi memudar ke warm ivory sebelum membuka hero. Tombol Lewati animasi tersedia. Keepsake memakai lapisan tersendiri: kantong amplop, kartu undangan bergaris, bingkai dan foto, mawar, kartu tanggal renda, bunga menjuntai, dan wax seal. Kartu muncul dari dalam amplop secara berurutan; rangkaian bunga bergerak sangat pelan setelah kemunculan selesai. Tombol putar ulang tersedia. Preferensi reduced motion dihormati.

## Interaksi
Galeri memiliki lightbox, kontrol sebelumnya/berikutnya, Escape, dan tombol panah. Tombol kalender memakai waktu WIB yang tepat. Tombol salin rekening menyalin nomor contoh. RSVP demo menyimpan satu jawaban pada browser perangkat ini dan menambah ucapan ke daftar. Ini bukan backend produksi dan tidak mengirim ke event Arfid & Arin.

Font disimpan lokal; berkas lisensi ada di `licenses/`.
