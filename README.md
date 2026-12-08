# PRAS BATTLE LIVE

Dashboard battle dua tim untuk TikTok LIVE. UI dapat dipakai dalam mode demo; event Like, Gift, dan Chat diterima melalui server Node.js yang tersambung ke akun LIVE.

## Jalankan

1. Pasang Node.js 20 atau lebih baru.
2. Di folder proyek: `npm install`
3. Jalankan: `npm start`
4. Buka `http://localhost:3000` dari browser.
5. Pastikan akun TikTok sedang LIVE, masukkan username tanpa @, lalu tekan **Hubungkan LIVE**.

## Event dan aturan

- Gift: skor memakai `diamondCount × pengali × repeatCount`.
- Like: diarahkan sesuai pilihan tim dan rasio Like pada dashboard.
- Like dan Gift bisa diarahkan bergantian.
- Chat LIVE ditampilkan pada feed aktivitas.
- Tombol manual tersedia untuk uji tampilan.

## Catatan penting

Koneksi TikTok menggunakan pustaka komunitas `tiktok-live-connector`, bukan API resmi TikTok. Ketersediaan event bergantung pada akses LIVE dan perubahan layanan TikTok. Uji saat siaran sebelum dipakai sungguhan. Jangan masukkan password atau cookie TikTok ke aplikasi ini. Jangan publikasikan port server tanpa pengamanan; untuk penggunaan publik tambahkan autentikasi dan HTTPS.

Dashboard statis saja belum dapat menerima Gift/Like LIVE. Server Node.js harus tetap berjalan dan terhubung ke internet.
