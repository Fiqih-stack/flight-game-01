# Desain v4 — Harbour Run (target visual)

Status: DESAIN SIAP, belum dipasang ke game. v3 tetap entri aman yang
sudah terverifikasi (kontrol 15/15, campaign 3.310, grader hijau).
Dokumen ini adalah patokan visual untuk pemasangan nanti — builder
v4 mengikuti file ini, bukan menebak-nebak.

Mockup (gambar target, BUKAN art game — art game nanti digambar
oleh kode sendiri):
- `design/media-generation-v4-mockup-midday-*.webp` — siang, 11:00
- `design/media-generation-v4-mockup-golden-*.webp` — sore, 17:30

Referensi gaya: screenshot game teman Fiqih (langit dan bumi vs
game kita sekarang). Yang diambil darinya: kekayaan visualnya
(tekstur, cahaya, kedalaman), BUKAN namanya, karakternya, atau
levelnya — game kita tetap Harbour Run, pulau dan misi kita sendiri
(RULES: original, jangan menyalin game komersial).

## Kenapa game kita sekarang kalah jauh

Renderer kita adalah Canvas 2D dengan proyeksi pseudo-3D: semua
bentuk datar (poligon + gradien). Referensi adalah 3D sungguhan:
geometri bertekstur, pencahayaan, bayangan, kedalaman. Selisihnya
bukan polish — beda mesin. Karena itu v4 mengganti MESIN RENDER,
bukan menambal poligon.

## Target look (dari mockup)

- **Kamera:** chase view dari belakang-bawah pesawat, pesawat besar
  di tengah-bawah frame, horizon di sepertiga atas.
- **Pesawat HR-01:** badan merah-putih bergaris (stripe diagonal
  merah-putih di sayap dan ekor), ujung sayap kuning, kanopi
  mengkilap dengan pantulan langit, baling-baling blur, roda
  pendarat terlihat, garis panel tipis, tulisan HR-01 di ekor.
  Warna: merah #d8402e, krem #f6ead0, kuning #f2c230.
- **Gunung:** besar, mendominasi latar. Batuan gelap dengan guratan
  vertikal (streak), lereng hijau di bawah, pita kontur, sedikit
  salju di puncak. Bukan segitiga — bentuk ridge berundak.
- **Terrain:** ladang patchwork (hijau, cokelat muda, kuning
  jerami, cokelat tua) dengan batas tegas antar petak; pohon
  bergerombol (kanopi bulat penuh + batang, bayangan di bawah);
  pantai pasir; laut biru-turquoise dengan kilau.
- **Ring:** torus amber tebal (bukan lingkaran garis), glow hangat,
  partikel sparkle saat dilewati.
- **Langit:** siang biru cerah; sore langit peach-oranye, matahari
  rendah dan besar, cahaya hangat panjang di laut dan gunung.
- **Awan:** gumpalan berasap, hanyut pelan, bayangan lembut di bawah.

## Palet (target)

| Elemen | Siang | Sore (17:30) |
|---|---|---|
| Langit atas | #2f6fb4 | #4a4a7a → peach #f2b27a di horizon |
| Laut | #2e7fa8 / turquoise | #2a5f7e + kilau oranye |
| Gunung batu | #4a4038 gelap, streak #2e2822 | sama + rim oranye |
| Rumput | #5da24a | #6a8a4a (hangat) |
| Ladang | #7fb84f / #c9a94e / #8a6a3f | sama, lebih hangat |
| Ring | amber #ffb02e, glow #ffe08a | sama |
| HUD | pill gelap rgba(8,20,32,0.72), teks putih, angka kuning #ffc845 | sama |

## HUD (minimal, seperti referensi)

- Kiri atas: pill SCORE (angka kuning besar) + pill RINGS n/m.
- Kanan atas: pill NEXT RING n/m — jarak m + pill jam/timer.
- Kanan bawah: pill besar kecepatan (km/h) + ketinggian (m) + heading (°).
- Kiri bawah: bar THROTTLE + baris hint kontrol (kecil).
- Tetap dipertahankan dari v3: ALT/SPD/HDG (judge meminta ketiganya
  terlihat), fuel + damage, wind, jam, stall warning, guide arrow.

## Rencana pemasangan (install)

1. **Mesin:** Three.js, di-vendor sebagai `game/vendor/three.min.js`.
   RULES.txt baris 10 mengizinkan: library boleh di-vendor di bawah
   `vendor/` atau sebagai `*.min.js`; dossier mencatatnya sebagai
   vendored dan TIDAK menghitungnya sebagai source; transcript gate
   mengecualikan `*.min.js` dari hitungan. Batas: game/ ≤48 MiB
   (three.min.js ±600 KB, aman), dossier ≤1,5 MiB (v3 474 KB +
   ±600 KB = ±1,1 MB, masih aman).
2. **Yang TIDAK berubah:** flight model (`plane.js`), misi
   (`missions.js`, `config.js`), input, audio, state machine
   (`main.js`), HUD logic. Semua bukti gameplay (campaign,
   kontrol) tetap berlaku untuk logikanya.
3. **Yang berubah:** `render.js` diganti total — scene Three.js:
   terrain dari heightmap prosedural (pulau + gunung + ladang),
   pohon sebagai instanced mesh, pesawat dari geometri primitif
   (badan, sayap, ekor, kanopi, prop), ring sebagai torus,
   langit + matahari + awan sebagai sky dome + sprite, kamera
   chase dengan smoothing yang sama (camBank/camPitch).
   `hud.js` hanya ganti layout ke pill minimal (logika sama).
4. **Pembangunan di branch/copy terpisah** — v3 di repo utama
   TIDAK disentuh sampai v4 terbukti. v3 tetap bisa di-submit
   kapan pun sebelum cutoff 19:57 WIB 26 Nov.
5. **Verifikasi ulang penuh sebelum submit v4:** kontrol 15/15,
   campaign penuh, screenshot baru (cover harus menampilkan
   kelima kriteria judge), grader-style 3 run + dossier identik,
   gate grep. Tanpa ini, v4 tidak dikirim.

## Keputusan yang menunggu Fiqih

- Setuju dengan arah desain ini (mockup di atas)?
- Pasang sekarang sebagai v4 (Three.js), atau tetap di 2D dan
  kejar kemiripan maksimal di canvas? Rekomendasi: Three.js —
  itulah satu-satunya jalan menutup selisih "langit dan bumi".
