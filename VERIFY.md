# Harbour Run — sistem verifikasi: game yang benar-benar jadi

Pelajaran dari game masak: v23 lolos semua cek lokal dan 29 dari 30 cek
server, lalu DITOLAK di fase final karena programnya tidak jalan di
grader. v12–v14 juga pernah punya bug yang membuat hidangan tidak bisa
diselesaikan dengan klik. Screenshot bagus + cek lokal bukan bukti game
bisa dimainkan. Jadi standar di sini berubah:

**Sebuah game baru dinyatakan jadi kalau dan hanya kalau campaign
penuhnya bisa diselesaikan dengan cara dimainkan** — input keyboard/mouse
asli, dari layar judul sampai layar selesai, tanpa teleport, tanpa ubah
state dari konsol, tanpa jalan pintas. Screenshot dan cek grader adalah
syarat perlu, bukan bukti.

## Checklist dari Rules (best-flight-game-20261126-0057)

### A. Bisa dimainkan (dibuktikan autopilot `playtest-full.mjs`)
- [x] Title → briefing → flying → landed → sortie berikut → done, semua
      dengan tombol asli (Enter, W/S, panah, Space, R, P, M).
      **Terbukti 26 Nov 12:07 WIB: campaign selesai, total 3.302.**
- [x] Sortie 1: takeoff dari Runway 09, 4 ring, mendarat di Runway 27.
      +392, total 952.
- [x] Sortie 2: crosswind, 5 ring, mendarat di Runway 09.
      +409, total 2.061.
- [x] Sortie 3: senja, 6 ring, mendarat di Runway 27.
      +401, total 3.302.
- [x] Crash → layar crash → R mengulang sortie yang sama.
      **Terbukti 26 Nov 12:25 WIB: crash (damage 100) → R → briefing
      sortie 0, score 0 → terbang lagi.**
- [x] Pause (P) membekukan permainan; M mematikan/menyalakan suara.
      **Terbukti 26 Nov 12:25 WIB: pause alt/fuel/heading diam 1,5
      detik; mute true → false.**
- [x] Mouse drag menggerakkan pesawat (deadzone 0,08).
      **Terbukti 26 Nov 12:25 WIB: drag kanan bank 12,1°, heading
      90,0 → 101,7. (Bug #5 diperbaiki dulu.)**
- [x] Fuel habis → dead stick, bukan freeze atau error.
      **Terbukti 26 Nov 12:25 WIB: fuel 0,0 → throttle 0,00, pesawat
      melayang 129 kt di 109 ft lalu crash; game jalan terus, nol
      error. (Bug #7 diperbaiki dulu.)**
- [x] Stall → peringatan muncul, pesawat tenggelam, bisa pulih dengan
      menundukkan hidung.
      **Terbukti 26 Nov 12:25 WIB: stall di 58 kt, pitch 21,7,
      vs -3.153 fpm; pulih di 68 kt, alt 797 ft.**
- [x] Tidak ada error konsol selama campaign penuh.
      **Terbukti sebagian 26 Nov 12:25 WIB: nol error selama sesi
      kontrol; bukti campaign penuh menyusul dari run ulang
      playtest-full (kini ikut menghitung console error).**

### B. Kriteria juri (dibuktikan screenshot + mata)
- [x] Cover menampilkan kelimanya sekaligus, terbaca di 768×480:
      chase view atas terrain, pesawat + instrumen menyala, ring/runway
      di depan, HUD ALT/SPD/HDG.
      **Terbukti 26 Nov 12:36 WIB: screenshot baru setelah polish —
      ring 1 besar di depan + ring 2 menjauh, runway 09 terlihat,
      HUD lengkap. Landing shot: runway 27 besar dengan angka 27.**
- [x] Misi beda-beda, fuel/damage memaksa keputusan (bukan pajangan).
      **Terbukti: 3 sortie (4/5/6 ring, angin 0/14/18, senja),
      fuel 100/88/82, damage dari hard landing, stall, fuel habis.**
- [x] Kontrol responsif, kamera tidak melawan pilot, landing/crash
      terbaca jelas.
      **Terbukti: 13/13 kontrol 26 Nov 12:25 WIB; kamera dihaluskan
      (camBank/camPitch exponential); landing/crash punya layar
      sendiri dengan alasan yang jelas.**
- [x] Terrain + langit satu gaya, pesawat terlihat dibangun.
      **Terbukti 26 Nov 12:36 WIB: gunung dua sisi, kilau matahari,
      bintik rumput, awan berbayang, pesawat lebih besar + stripe
      merah, HR-01 di ekor.**
- [x] Source dipecah per tugas, nama deskriptif, total <160 KiB.
      **Terbukti: 11 file src (config, random, terrain, plane, input,
      missions, audio, render, hud, shots, main), 65.784 byte.**

### C. Gate (dibuktikan skrip, bukan klaim)
- [x] `MAKEFUN_OUTPUT_DIR=out node main.ts` dari dalam repo: exit 0.
- [x] `node <repo>/main.ts` dari cwd=/: exit 0.
- [x] Dari salinan repo read-only: exit 0.
- [x] Dua run byte-identik (dossier sha sama).
      **Terbukti 26 Nov 12:36 WIB: ketiga run exit 0, dossier sha
      6188e879563a038d565b6e763692782f54bc609fb8cc5f29115581aee98dd18c
      identik di ketiganya; dossier 468.406 byte.**
- [x] game/ ≤993 file, ≤48 MiB; dossier ≤1,5 MiB; screenshot 3–4,
      masing-masing ≤256 KiB, 1280×720.
      **Terbukti: game/ 12 file, 69.202 byte; dossier 468.406 byte;
      4 JPEG 1280×720, 70–78 KiB.**
- [x] Tanpa referensi jaringan di game/ (grep: nol `http`, nol CDN,
      nol import map); tanpa eval/new Function/service worker/cookie.
      **Terbukti 26 Nov 12:27 WIB: grep nol temuan.**

## Aturan kerja
1. Kalau autopilot gagal, yang diperbaiki GAMENYA, bukan tesnya.
   Mengubah tes supaya lolos adalah omong kosong.
2. Autopilot membaca state lewat `window.__harbour` (pengganti mata
   pemain — HUD menampilkan angka yang sama) tapi inputnya SELALU
   keyboard asli lewat Playwright. Tidak ada `evaluate` yang mengubah
   posisi/alt/speed/score.
3. Satu submit = satu versi terbaik. Jangan submit tiap iterasi:
   kuota 10/hari, 20 total, dan batas reputasi akun sudah pernah
   menolak submit di dua bounty lain. Kembangkan dulu, submit sekali
   saat bukti A+B+C semuanya hijau, dan hanya atas perintah Fiqih.

## Audit Rules menyeluruh (26 Nov 12:27 WIB — lima sudut pandang)

Fiqih: jangan terkecoh Rules dan jangan hanya fokus satu sudut pandang.
Rules punya lima penilai yang berbeda, dan semuanya harus hijau:

1. **Gate (mesin, baca file saja)**: game/ 12 file, 65.784 byte
   (batas 993 file / 48 MiB) ✓; nol referensi jaringan di game/ ✓;
   nol eval/new Function/service worker/cookie ✓; screenshot 4 file
   65–77 KiB, 1280×720 (batas 256 KiB, sisi panjang ≤1280, sisi
   pendek ≥480) ✓; source 65.784 byte (batas dossier 160 KiB) ✓;
   main.ts pola starter (here dari import.meta.url, out =
   MAKEFUN_OUTPUT_DIR ?? '/output', buildDossier) ✓; Node v24.22.1 ✓.
   Masih harus dibuktikan ulang setelah polish: 2 run byte-identik,
   run dari cwd=/, run dari salinan read-only.
2. **Juri (gambar + outline)**: cover menampilkan kelimanya —
   chase view, pesawat + instrumen menyala, ring/runway di depan,
   ALT/SPD/HDG. Yang dilihat juri sebagian besar screenshot, jadi
   polish visual langsung menaikkan kriteria 1 dan 4. Outline source
   menunjukkan file per tugas dengan nama deskriptif ✓ (kriteria 5).
3. **Transcript gate**: kode ditulis Alfred di sesi ini, bukan
   di-copy — termasuk semua perbaikan dan polish yang menyusul.
   main.ts punya baris authored ✓. Jangan pernah paste kode dari
   luar ke game/.
4. **Finalist review (manusia, top 3)**: entri harus TERBUKTI game
   yang bisa dimainkan — bukti kita: campaign selesai dimainkan
   penuh (3.302) + 13/13 kontrol. Ini yang membedakan dari entri
   yang cuma bagus di screenshot.
5. **Hosting CSP (top 10)**: tanpa eval/new Function/service
   worker/cookie ✓ — game tetap jalan di makefun.gg.

## Rencana polish visual (presentasi saja, bukan gameplay)

Dilihat dari 4 screenshot 26 Nov 12:27 WIB:
- Gunung: segitiga coklat datar — beri dua sisi (terang/bayangan).
- Laut: biru datar — tambah kilau matahari + variasi sparkle.
- Rumput: hijau solid — tambah bintik (seeded) + garis tepi ladang.
- Pesawat: sedikit lebih besar, stripe merah di ujung sayap.
- HUD: label ATTITUDE mepet tepi panel; SPD merah "0" di layar judul;
  huruf kompas terpotong di tepi kanan; panah guide tampil di balik
  teks judul — perbaiki keempatnya.
- Ring yang sudah dilewati: terlalu mirip gelembung hijau — buat
  lebih tipis tanpa glow.
- Staging cover: ring 1 dan 2 bertumpuk di tengah — geser ring 2
  lebih jauh supaya terbaca sebagai garis ring yang menjauh.
- Staging landing: runway 27 kecil di 0,8 km — dekatkan pesawat ke
  ~0,6 km supaya strip terbaca besar.
- Awan: tambah bayangan tipis di bawahnya untuk kedalaman.

## Temuan autopilot (v2, 26 Nov 2026)

- Sortie 1 (First Light) **LANDED**: "Down safe." +335, total 895 —
  approach 3 derajat, flare pakai V/S, touchdown 8 m dari centreline.
- **Bug game #1 — ring sortie 2 tidak bisa diterbangkan**: weave
  lama menaruh ring 1 dan 2 hanya 143 m apart dengan belokan 135
  derajat. Autopilot mengorbit ring 2 sampai fuel habis (0%) lalu
  stall dan crash. Diperbaiki dengan desain ulang kursus: weave jadi
  kurva-S halus terhadap t; altitude jadi busur segitiga (naik pelan
  ke 800 ft, turun pelan ke gate); ring terakhir jadi gate final di
  centreline, 700 m sebelum threshold, 350 ft di atasnya. Dicek
  lewat /tmp/rings3.mjs: semua leg ≥392 m, semua belokan ≤34
  derajat, semua perubahan altitude butuh ≤1.418 fpm (batas
  full-stick 1.900 fpm).
- **Bug game #2 — brief sortie 2 berbohong**: brief bilang mendarat
  di Runway 27 pulau seberang, padahal tujuannya Runway 09 home.
  Diperbaiki teks briefnya.
- **Bug game #3 — sortie 2 start di lapangan yang salah**: pesawat
  selalu start di home runway, padahal sortie 2 berangkat dari pulau
  seberang. Diperbaiki: makePlane kini start di departure runway
  (350 m dari tengah, searah heading).
- Autopilot ikut diperbaiki: ring didekati dengan titik tembus 350 m
  di balik ring + melambat ke 85 kt dalam 400 m, supaya tidak orbit.
- **Bug game #4 — sortie 2 tidak bisa takeoff**: pesawat start 15,5
  kaki DI BAWAH tanah runway seberang (alt 96 ft, tanah 111,5 ft),
  dan friksi tanah menolkan speed tiap frame — pesawat full throttle
  tapi diam di tempat sampai fuel habis 0%. Diperbaiki: start alt
  dihitung dari tanah di bawah roda, dan friksi hanya menolkan speed
  saat throttle nyaris idle (bukan saat mau takeoff). **Terbukti
  26 Nov 11:57 WIB**: sortie 2 takeoff dari pulau seberang dan
  melewati semua 5 ring; landing gagal — crosswind mendorong pesawat
  68 m dari centreline dan autopilot tidak mengoreksi (deadband 8
  derajat terlalu kasar di final: 6 derajat di 500 m = 50 m
  meleset). Itu salah pilot, bukan game — diperbaiki deadband jadi
  3 derajat di final + zona flare 200 m. **Terbukti 26 Nov 12:02
  WIB**: sortie 1 mendarat +354 (total 914), sortie 2 mendarat
  +346 (total 1.960) — tapi touchdown sortie 2 cuma 30 m dari
  centreline, pas di batas toleransi strip. Sortie 3: semua 6 ring
  lewat, landing gagal — angin 18 mendorong pesawat 56 m dari
  centreline (sink lembut -241 fpm, damage 0, murni meleset
  lateral). Deadband derajat tidak bisa menahan centreline di final
  panjang: 3 derajat di 1.000 m = 52 m. Diperbaiki: final membidik
  titik di centreline 300 m di depan pesawat, jadi error bearing
  tumbuh bersama offset lateral dan drift terkoreksi. **CAMPAIGN
  SELESAI — 26 Nov 12:07 WIB, exit 0, total 3.302.** Sortie 1
  mendarat +392 (total 952), sortie 2 mendarat +409 (total 2.061),
  sortie 3 mendarat +401 (total 3.302) — layar DONE muncul. Semua
  ring (4+5+6) dilewati dengan input keyboard asli, tanpa teleport.
  Landing sortie 3 di angin 18: across -19/-11 m — perbaikan
  centreline-aim bekerja.
- **Campaign v2 — 26 Nov 12:35 WIB, exit 0, total 3.294, nol error
  konsol.** Setelah perbaikan wobble (#8), radius ring (58 m) dan
  polish visual: sortie 1 +441 (total 1.001), sortie 2 +401
  (total 2.102), sortie 3 +352 (total 3.294). Semua 15 ring lewat
  dengan radius yang diperketat — celah sudah tertutup dan game
  tetap bisa diselesaikan.
- **Grader-style 26 Nov 12:36 WIB: ketiga run exit 0, dossier
  identik (sha 6188e879…), 468.406 byte.** Screenshot baru diambil
  setelah polish (1-cover 77.905, 2-rings 75.054, 3-landing 70.070,
  4-title 73.794 byte).
- **v2.1 — 26 Nov 12:45 WIB, kontrol 15/15, campaign 3.300, nol
  error konsol.** Perbaikan: mute palsu (mesin terus berdengung
  setelah M — sekarang gain benar-benar 0, dibuktikan lewat
  `audio.levels()`), klik-untuk-mulai, R dari pause, mesin idle
  saat pause, indikator angin "WIND 14 kt FROM LEFT" di HUD,
  tiga teks layar yang menyesatkan diperbaiki. Kontrol: klik mulai
  game ✓, mute membungkam mesin 0,000 → 0,088 saat dibuka ✓.
- **v3 visual — 26 Nov 12:50 WIB (diminta Fiqih 12:47 WIB).**
  Gunung: profil ridge berundak + gradien dua sisi + garis ridge +
  topi salju bergelombang (bukan segitiga datar). Awan: 5 puff
  radial-gradient per awan (tepi berasap) + hanyut 8 m/detik +
  bayangan lembut. Pesawat: semua sisi kurva quadratic — ujung
  sayap membulat, badan menggelembung, hidung kubah, ekor
  membulat. Pohon: batang + kanopi dua warna + highlight +
  bayangan. Jam: tiap sortie punya jam (06:30 / 11:00 / 17:30),
  jam berjalan 1 menit per 10 detik terbang, matahari (azimuth,
  elevasi, warna oranye saat rendah) dan langit/laut mengikuti
  jam — sore oranye karena jam bilang begitu. Suara mesin: osilator
  kedua satu oktaf + gain meraung saat takeoff roll di darat
  (dulu gain darat mentok idle apa pun throttle-nya).
  **Bug saat build v3:** `rgbOf(sunColour(...))` memberi NaN —
  sunColour mengembalikan string `rgb(...)` yang diiris sebagai
  hex; diperbaiki dengan `mixRgb` yang mengembalikan triplet.
  **Bug visual v3:** pill jam menutupi label guide "NEXT RING"
  (cy 0.16 → 0.20).
- **v3 SELESAI — 26 Nov 13:01 WIB, kontrol 15/15, campaign 3.310
  (sortie 3 +352), nol error konsol.** Grader-style: ketiga run
  exit 0, dossier identik (sha df14a3c6…), 473.888 byte; game/ 12
  file, 80.410 byte (source 79.611); screenshot baru 4 file
  (1-cover 78.041, 2-rings 72.029, 3-landing 67.661, 4-title
  74.609 byte); gate grep 0 temuan.
- **Bug game #5 — mouse drag tidak membelokkan pesawat sama sekali**:
  `pointermove` mengubah `mouseX` tapi tidak memanggil `refresh()`,
  jadi stick tidak pernah dihitung ulang selama drag — pesawat diam
  sampai tombol keyboard ditekan atau pointer dilepas. Diperbaiki:
  `refresh()` di tiap `pointermove`. Ditemukan lewat
  `verify-controls.mjs` 26 Nov 12:12 WIB (bank 0,0°, heading tidak
  bergerak selama drag 2 detik).
- **Bug game #6 — pesawat tidak bisa takeoff tanpa pitch up**: di
  62 kt pesawat dinyatakan airborne, tapi climb 0 di pitch 0 membuat
  alt tetap di tanah+2 kaki, dan kode ground langsung menangkapnya
  lagi di frame yang sama — pesawat meluncur di darat 138 kt
  selamanya. Diperbaiki: touchdown hanya dihitung kalau pesawat
  benar-benar turun (sink > 30 fpm) atau terlalu lambat untuk terbang;
  friksi roda hanya untuk pesawat yang di darat, bukan yang melayang
  rendah. Ditemukan lewat `verify-controls.mjs` 26 Nov 12:12 WIB
  (takeoff FAIL: spd 138 kt alt 87 ft, airborne tidak pernah true).
  **Terbukti 26 Nov 12:20 WIB**: takeoff lolos (spd 91 kt).
- **Bug game #7 — fuel habis tidak mematikan mesin kalau W ditahan**:
  fuel cut mengurangi throttle 0,5/detik, persis secepat W
  menambahnya — keduanya saling meniadakan dan pesawat terbang
  selamanya dengan tangki kosong. Diperbaiki: throttle-up diabaikan
  saat fuel 0. Ditemukan lewat `verify-controls.mjs` 26 Nov 12:20
  WIB (fuel 0,0 tapi throttle tetap 0,97 dan pesawat tidak pernah
  dead-stick selama 120 detik).
- **Bug game #8 — garis pantai yang digambar dan yang dihitung
  beda sampai 200 m**: `buildTerrain` membangkitkan wobble pantai
  kedua yang urutan rng-nya beda, jadi pulau 2–4 digambar di tempat
  yang berbeda dari tempat `groundHeightAt` menghitung tanah —
  pesawat bisa menabrak tanah tak terlihat, atau terbang menembus
  daratan yang tergambar. Hanya pulau asal yang kebetulan cocok
  (10 draw pertama). Diperbaiki: `buildTerrain` memakai wobble yang
  sudah ditetapkan saat load. Ditemukan lewat baca kode 26 Nov
  12:30 WIB (komentar di kode mengklaim keduanya cocok — ternyata
  tidak).
- **Celah gameplay — ring bisa dilewati dari luar hoop**: radius
  lolos 72 m pada hoop 46 m, jadi pesawat bisa mencetak angka 26 m
  di luar ring tanpa menerobosnya. Diperketat jadi 58 m (masih
  memaafkan salah ketinggian, tapi pesawat harus di hoop).
  Dibuktikan ulang lewat campaign setelah perubahan.
- **Polish visual 26 Nov 12:30 WIB** (presentasi saja, bukan
  gameplay): gunung dua sisi terang/bayangan; kilau matahari di laut;
  bintik rumput + tepi ladang; awan berbayang; buoy bergoyang; ring
  yang sudah dilewati tipis tanpa glow; pesawat lebih besar dengan
  stripe merah di ujung sayap; HUD — SPD merah hanya saat terbang,
  panah guide tidak di layar judul, huruf kompas tidak terpotong,
  label ATTITUDE tidak mepet tepi; staging cover — ring 2 digeser
  jauh supaya terbaca sebagai garis ring; staging landing — pesawat
  lebih dekat (~0,6 km) supaya strip terbaca besar.

## v4 — dunia 3D (Three.js), 26 Nov 13:19 WIB ke atas

Fiqih mengirim screenshot game teman (render 3D sungguhan) dan
meminta desain dulu, baru pasang. v3 tetap utuh di repo aslinya.
v4 dibangun di salinan `flight-game-01-v4/` dari spek
`v4-design.md`: Three.js r149 di-vendor di `game/vendor/three.min.js`
(608.081 byte, diizinkan RULES baris 10, tidak dihitung transcript),
hanya `render.js` diganti + `hud.js` jadi layout pill minimal +
canvas overlay `#hud` di `index.html`. Model terbang, misi, input,
audio, state machine TIDAK berubah.

- **Insiden server basi, 26 Nov 13:26 WIB**: `shots-v4.mjs` "berhasil"
  menulis 4 JPEG, tapi gambarnya game v3 — server lama (pid 5927,
  cwd repo v3) masih menduduki port 8080, server baru gagal bind
  tanpa suara (stdio ignore) dan browser memuat dari server basi.
  Pelajaran: bunuh server basi sebelum tiap run, dan tiap skrip
  v4 memakai port sendiri (shots 8081, kontrol 8082, campaign
  8083). Setelah port dibersihkan, screenshot v4 asli diambil
  13:35 WIB: dunia 3D tampil (laut, pulau, gunung kerucut, ring
  torus amber, pesawat garis merah-putih) + HUD pill.
- **Iterasi visual 13:35–13:40 WIB**: kamera 26 m → 20 m, pesawat
  skala 1,3×; cover di-stage jam 10:30 (langit biru terang, bukan
  kabut fajar); sun sprite 1500 → 800; laut shininess 90 → 28
  (kilau jadi jalur cahaya yang menyilaukan → glitter lembut);
  gunung: warna abu-abu + streak lebih kuat + siluet dicekik ke
  dalam (tidak pernah keluar dari kerucut fisik); pohon kanopi
  3,1 → 4,6 m + 120 pohon tambahan per pulau; ladang diredam.
- **Kritik Fiqih 13:39 WIB — "hamparan tanah dari atas tidak
  terlihat dan kabur"**: benar. Bintik rumput terlalu halus
  (dari ketinggian menyatu jadi satu warna datar), kabut mulai
  terlalu dekat (2.000 m) sehingga pulau jauh larut ke langit,
  kamera agak terlalu tinggi. Diperbaiki 13:40 WIB: tekstur tanah
  kini bercak besar berkontras (repeat 3, bukan 8, + 14 patch
  lebar), kabut didorong ke 3.000–18.000 m, kamera 8 → 6,5 m.
  Screenshot ulang ditunda sampai tes kontrol selesai (dua
  Chromium berat bersamaan merusak timing tes).

## Temuan verifikasi v4 (kontrol)

- **Run 1, 26 Nov 13:34 WIB — 10/15, 179 detik, viewport
  1280×720.** Gagal: stall ("never stalled", speed 167 → 130 kt),
  stall recovery, crash (masih flying, damage 0), restarts fly
  again (state=crashed), fuel (state=crashed, fuel 100,0).
  Penyebab: renderer WebGL software (SwiftShader) di 1280×720
  jalan ~9 fps — dan cap dt 0,05 membuat jam game jalan ~1/4
  waktu nyata, jadi semua tunggu wall-clock tes kehabisan waktu
  (throttle tidak sempat ke idle, dive 563 ft butuh 16 detik
  game tapi cuma dapat 15). Bukan bug model terbang (plane.js
  tidak berubah; pesawat memang melambat 167 → 130 kt).
- **Bug game #9 — `wasAirborne` tidak direset saat restart**:
  restart setelah crash yang GAGAL mewarisi wasAirborne=true
  dari sortie lama, jadi frame terbang pertama "touchdown" di
  runway keberangkatan — tapi dinilai terhadap runway TUJUAN
  (jauh) → langsung crash. Di v3 tersembunyi karena crash selalu
  terjadi sebelum R. Diperbaiki: `wasAirborne = false` di
  `startSortie` (main.js). Terbukti di run 2: "restarts fly again"
  lolos.
- **Run 2, 26 Nov 13:37 WIB — 12/15, viewport 800×450.**
  Jam game naik ke ~0,44× waktu nyata (climb 482 ft vs 277 ft,
  stall 171 → 109 kt) — masih kurang: throttle cuma turun ke
  0,35 dalam 3 detik wall (target speed 94 kt, tidak pernah
  stall), dive 877 ft butuh 26 detik game vs 26 detik wall yang
  tersedia — gagal tipis lagi.
- **Perbaikan jam game — cap dt 0,05 → 0,1 (main.js)**:
  pada frame ~0,11 detik, cap 0,1 membuat jam game ~0,9× waktu
  nyata. Semua rate model ≤3,2/detik, jadi langkah 0,1 detik
  tetap stabil; di mesin cepat cap tidak pernah bekerja. Ini
  perbaikan game (membantu pemain di laptop lemah juga), bukan
  akal-akalan tes.
- **Run 3, 26 Nov 13:41 WIB — 13/13 sejauh ini, viewport
  800×450, cap dt 0,1.** Stall lolos (56 kt, pitch 22,0,
  vs −3.173 fpm — nyaris identik dengan v3: 58 kt / 21,7 /
  −3.153 fpm), recovery lolos (67 kt, 797 ft), crash lolos
  (damage 100), R + terbang lagi lolos. Sisa: cek fuel (drain +
  dead-stick) masih berjalan saat catatan ini ditulis.
- **Run 4 — 26 Nov 13:52 WIB, KONTROL 15/15, 292 detik, exit 0,
  nol error konsol.** Dengan budget fuel 210 detik: fuel habis
  (0,0, throttle 0,81), dead-stick lolos (throttle 0,00, 131 kt,
  110 ft), lalu crash, nol error. Stall 55 kt / pitch 22,0 /
  vs −3.179 fpm — tiga run berturut-turut konsisten (56, 55 kt),
  nyaris identik dengan v3. Semua 15 cek hijau di dunia 3D.
- **Campaign v4 dimulai 13:52 WIB** (`playtest-full-v4.mjs`,
  viewport 640×360 — lebih kecil lagi supaya jam game ~1× waktu
  nyata di renderer software; bukti campaign tidak butuh
  1280×720, screenshot iya, terpisah). Deadline autopilot 14
  menit wall.
- **Grader-style v4 — 26 Nov 13:49 WIB, tiga run exit 0,
  dossier identik (sha cb7aab09…), 451.843 byte (< 1,5 MiB).**
  game/ 13 file, 695.612 byte (< 993 file / 48 MiB); 4 screenshot
  57–79 KiB, 1280×720. Nol pelanggaran gate di source sendiri;
  tiga.min.js yang di-vendor hanya mengandung false positive
  substring (`evalSensitivity`/`evalIridescence` nama fungsi
  shader GLSL, `.evaluate(` nama method, `(new ae)` konstruktor
  minified) — bukan `eval()` atau `new Function`. (Dossier ini
  memakai screenshot sebelum perbaikan tekstur tanah 13:40 WIB;
  setelah screenshot ulang, grader diulang dan sha diperbarui.)

## Yang masih berjalan (diperbarui 26 Nov 14:00 WIB)

1. Campaign v4 — SELESAI, PASS 3241 (lihat update di atas).
2. Screenshot ulang — SELESAI, 4/4 bagus pasca-perbaikan winding.
3. Grader-style 3 run — SELESAI, dossier identik fe72ce3e….
4. Laporan v4 ke Fiqih — di side chat ini saja (bukan main chat).
5. Submit — menunggu perintah eksplisit Fiqih. Cutoff ronde 1:
   19:57 WIB 26 Nov 2026.

## Update 26 Nov 13:57–14:00 WIB — campaign PASS + bug pulau + grader ulang

- **Campaign v4 — 26 Nov 13:57 WIB, PASS, total 3241, nol error
  konsol, exit 0, 369 detik.** Autopilot keyboard asli, tanpa
  teleport, title → DONE. Sortie 1: 4/4 ring, mendarat "Down safe."
  +410 (total 970). Sortie 2: 5/5 ring, mendarat +372 (total 2042).
  Sortie 3 (senja, angin 18): 6/6 ring, mendarat +359 (total 3241).
  Total 3241 vs v3 3310 — selisih −69 hanya variasi bonus
  pendaratan (sisa fuel), bukan regresi: semua ring dan semua
  pendaratan lolos bersih.
- **Bug game #10 — kipas pulau menghadap ke BAWAH (fan winding).**
  `fanMesh` memakai indeks (0, i, i+1): normal menghadap −y,
  jadi dari kamera chase, permukaan atas pulau ter-cull
  (backface) — pulau TIDAK TERRender dari atas. Yang terlihat:
  laut biru + ladang, runway, dan pohon melayang di atasnya.
  Inilah penyebab sebenarnya kritik Fiqih "hamparan tanah kabur"
  — bukan tekstur, bukan kabut: tanahnya memang tidak digambar.
  (Perbaikan tekstur 13:40 hanya memperbesar bercak ladang;
  rumputnya tetap hilang.) Diperbaiki: indeks jadi
  (0, i+1, i), normal +y. Terbukti di cover baru: pulau hijau
  bertekstur + cincin pasir + pepohonan di atas tanah, dan dua
  pulau tetangga terlihat di kejauhan. Judul/landing/rings ikut
  membaik (rumput pulau jauh kini ter-render).
- **Screenshot ulang pasca-perbaikan, 13:59 WIB, 4/4 OK:**
  cover 112.834 byte, rings 70.482, landing 71.443, title 71.899 —
  semua ≤256 KiB, 1280×720. Cover kini: pulau hijau bermotif di
  depan, pantai pasir, gunung salju, pesawat besar berstrip,
  ring amber di atas pulau tetangga. Kritik tanah kabur TERJAWAB.
- **Grader-style v4 (ulang) — 26 Nov 14:00 WIB, tiga run exit 0,**
  dossier identik sha
  fe72ce3ea9fc3272dfdcf3b8b97a5c65000c421350e124693e2e9feda18b60c2,
  527.267 byte (< 1,5 MiB); game/ 13 file, 695.884 byte
  (< 993 file / 48 MiB); screenshot 70–113 KiB. Gate grep: nol
  network ref, nol eval/new Function/serviceWorker/cookie di
  file sendiri; three.min.js hanya false positive lama
  (evalSensitivity/evalIridescence/evaluate, `new X` minified).
  Dossier naik dari 451.843 → 527.267 byte karena JPEG baru
  lebih detail — masih jauh dari batas.
- **Laporan pindah ke side chat ini saja** (Fiqih 13:54 WIB):
  laporan v4 tidak lagi dikirim ke obrolan utama.
- **Status akhir v4: TERVERIFIKASI PENUH.** Kontrol 15/15, campaign
  PASS 3241, grader 3 run identik, 4 screenshot bagus. Submit
  TETAP menunggu perintah eksplisit Fiqih. Cutoff ronde 1:
  19:57 WIB 26 Nov 2026. v3 tetap utuh sebagai fallback aman.

## v5 — 26 Nov 14:04-14:15 WIB (salinan penuh v4; v4 utuh sebagai fallback)

Fiqih (14:04, membalas mockup): tingkatkan lagi grafis; gunung
terlalu kecil, terlihat seperti bukit; grafis setidaknya bertekstur
seperti mockup; awan seperti di gambar itu. Lalu (14:08, kirim crop
mockup senja): tekstur awan yang realistis seperti di gambar ini.

- **Gunung (data FISIK + visual):** tinggi ~2x (230→500, 180→400,
  210→460, 190→420), kaki ~1,6x (260→420, 220→350, 230→370,
  200→320). M1 digeser ke (-700,-520) supaya kakinya berjarak
  160 m dari final approach sortie 2 ke Runway 09. Render: cone
  32x8, gully lebih dalam (2 harmonik), warna strata + alur gelap
  vertikal + vegetasi lereng bawah dan pucuk ridge, salju hanya di
  atas 0,78 untuk gunung ≥450 m.
- **Cek clearance statis (/tmp/clearance-v5b.mjs):** semua ring,
  leg, climb-out, dan final disampel tiap 25 m terhadap
  groundHeightAt baru. Terburuk di luar final: 96 ft di atas
  puncak pulau datar (climb-out sortie 3) — BUKAN gunung. Tidak
  ada satu titik pun di mana tanah gunung berada di bawah jalur
  terbang. Bukti empiris tetap campaign.
- **Terrain:** ladang 9/7/3 → 16/12/6 per pulau, petak lebih kecil
  (90-260 m), palet 6 warna (hijau, jerami, tan, bata, hijau tua),
  tidak boleh di bawah kerucut gunung atau di atas runway.
  Pohon: 46 + 120 sebar + 9 rumpun x 16 pohon per pulau, semua
  dicek tidak di runway/kerucut; kanopi bervariasi 0,7-1,3x dan
  5 warna hijau. Tekstur tanah: 20 bercak + tan/coklat kering.
- **Awan (realistis, sesuai referensi Fiqih):** tekstur baru —
  6 puff bertingkat dengan shading internal (puncak hangat
  keemasan, bawah abu lavender, celah gelap antar lobus) plus
  overlay cahaya vertikal (emas atas, lavender bawah). Tiap awan
  4 sprite (badan + 2 bahu + 1 puncak menjulang), 18 awan +
  5 bank jauh (drift 2 m/s). Bayangan lebih besar (1,15x).
- **Insiden skrip hardcode — DITEMUKAN & DIPERBAIKI:** skrip tes
  hasil salinan (shots/controls/campaign) menyimpan path absolut
  repo v4. `node shots-v4.mjs` di repo v5 MENJALANKAN v4 dan
  MENIMPA screenshot v4 (14:08) — ketahuan karena ukuran file
  dan md5 sama dengan v4, timestamp v5 tidak berubah. Screenshot
  v4 dipulihkan dari /tmp/out-v4d/screenshots/ (dossier v4 yang
  terverifikasi). Ketiga skrip diperbaiki (sed v4→v5) dan diganti
  nama jadi *-v5.mjs (0 referensi v4 tersisa). Pelajaran: tiap
  salin repo, grep path absolut di skrip SEBELUM menjalankan.
- **Iterasi visual:** pass 1 — gunung terbaca sebagai gunung tapi
  terlalu gelap (monolit hitam di sisi bayangan). Perbaikan:
  palet batu diterangkan (dark 0,30→0,42, light 0,48→0,62),
  rentang alur 0,6-1,0 → 0,75-1,0. Pass 2 — title senja masih
  gelap: hemi.intensity kini 0,95 + warmth*0,55 (naik saat senja,
  tetap 0,95 di tengah hari). Screenshot 14:1x: 4/4 bagus —
  cover (gunung hijau beralur, awan bergumpal, ladang patchwork),
  rings (awan senja oranye, gunung bersalju), landing (3 puncak
  + ladang + pohon), title (terbaca, suasana senja).
- **Verifikasi berjalan:** kontrol 15/15 v5 dimulai 14:11 WIB
  (port 8082). Berikutnya: campaign penuh, lalu grader-style.

## v6 — 26 Nov 14:23-14:40 WIB (salinan v5; v5 utuh sebagai fallback)

Fiqih memilih referensi desain ulang (14:27): gunung B (Vulkano
tropis), tanah B (Hutan + sungai), pesawat B (Seaplane) — dengan
modifikasi: pesawat BIRU dengan logo bintang di sayap.

- **Stall — AKAR MASALAH DITEMUKAN (probe /tmp/probe-stall.mjs):**
  v5 run 3 gagal stall juga di budget 60 dtk, dan crash ikut gagal
  (pesawat terlanjur di 2.041 ft, tidak sempat menukik). Probe
  membuktikan: setelah tahan S 3 dtk (cara tes lama), throttle
  masih 0,10 — bukan 0. Di throttle itu pesawat asimtot di
  59-80 kt, tepat di atas batas stall 58 kt. Tahan S ~1 dtk lagi
  sampai throttle 0,00, lalu hidung ke atas: stall muncul 4,3 dtk
  kemudian di 56 kt, pitch 21,9. Game terbukti benar; tes yang
  salah ukur (jam game ~0,5x jam dinding di scene berat, jadi
  3 dtk wall hanya menurunkan throttle ~0,75 dari 1,00).
  Perbaikan TES (bukan game): tahan S sampai throttle benar-benar
  0 (poll snap, maks 15 dtk) di verify-controls-v6.mjs. Diff
  v4-vs-v5 membuktikan semua file fisika/logika byte-identik —
  perilaku stall matematisnya sama dengan v4 yang lolos 15/15.
- **Gunung vulkano (B):** palet jungle (batu basal gelap, hijau
  dalam), vegetasi sampai lereng atas, TIDAK ada salju lagi.
  Puncak tertinggi (500 m) berkawah: apex ditarik turun 40 m
  membentuk mangkuk, dasar kawah lava oranye, plus 5 puff asap
  abu-abu yang naik, hanyut kena angin, dan memudar (loop 140 m).
  Kawah hanya visual — puncak fisik (groundHeightAt) tetap lebih
  tinggi, jadi arah tabrakan konservatif (aman).
- **Tanah hutan + sungai (B):** ladang 16/12/6 -> 6/4/2 (hanya
  sedikit celah di hutan), pohon 120 ekstra -> 180, rumpun 9x16
  -> 14x22, kanopi hijau jungle 6 warna. Dua sungai (home + far)
  sebagai ribbon biru di atas tanah, dirutekan aman dari runway
  (terdekat 58 m) dan gunung. BUG: pass 1 sungai TIDAK TERLIHAT
  — winding segitiga terbalik (normal menghadap ke bawah, jadi
  ter-cull dari kamera atas). Diperbaiki: indeks dibalik, lebar
  9 -> 12 m, tinggi +0,4 -> +0,8 m (di atas quad ladang +0,6).
- **Pesawat seaplane biru + bintang:** badan biru solid
  (0x2f7fe0), hidung putih, sayap ATAS (high-wing) dengan
  tekstur biru + bintang putih di tiap sayap + pita putih di
  ujung, ekor/sirip biru, pelampung (2 ponton + strut + tail
  float) menggantikan roda. HUD "GEAR DOWN" -> "FLOATS".
  Kanopi, prop, nav light dipertahankan (lampu di ujung sayap
  atas). Fisika tidak berubah — hanya visual.
- **Iterasi visual:** pass 1 — gunung terlalu gelap (monolit
  hijau-hitam), sungai tak terlihat. Perbaikan: palet gunung
  diterangkan (leaf 0,14->0,20, batu 0,25->0,32, shade 0,72->
  0,80), winding sungai dibalik. Screenshot 14:3x: 4/4 bagus —
  cover (vulkano hijau + asap, sungai biru, seaplane biru
  berbintang), rings (lava menyala di puncak saat senja), landing
  (3 vulkano + sungai + hutan), title (terbaca).
- **Verifikasi berjalan:** kontrol 15/15 v6 dimulai 14:4x WIB
  (port 8082, tes stall sudah diperbaiki). Berikutnya: campaign
  penuh, lalu grader-style.

## v6 — VERIFIKASI SELESAI (26 Nov 15:24 WIB)

- **Kontrol 15/15 (371 dtk, nol error konsol):** stall 57 kt pitch
  21,9, recovery, crash, R restart, fuel habis + dead stick semua
  lolos. Perbaikan tes (bukan game): tahan S sampai throttle
  benar-benar 0 — 3 dtk wall hanya menurunkan throttle ke 0,10 di
  scene berat (jam game ~0,5x jam dinding), dan di throttle itu
  pesawat asimtot di 59-80 kt, di atas batas stall 58 kt.
- **Campaign run 6 LOLOS (842 dtk, nol error): total 3253.**
  Sortie 1 "Down safe" +411 (total 971), sortie 2 +382 (total
  2053, crosswind 14 kt), sortie 3 +360 (total 3253). Semua
  pendaratan lembut, semua ring (4+5+6) dilewati.
- **Lima run campaign gagal dulu — semuanya BUG PILOT (skrip tes),
  bukan game.** Fisika/game tidak disentuh sekalipun sejak v4
  (byte-identik). Kronologi pendaratan sortie 1:
  - Run 1: target glide 78 ft DI BAWAH runway (thresholdAlt meter
    dijumlah mentah ke feet) -> hantam runway -1.314 fpm.
    Perbaiki: d.alt/0.3048.
  - Run 2: flare lama potong gas + tarik penuh -> STALL 46 kt,
    -3.256 fpm. Perbaiki: flare jaga gas, pitch berdenyut, hanya
    bila speed >65 kt; final 85->95 kt.
  - Run 3: flare menahan sink di -177 fpm -> FLOAT, mendarat 298 m
    lewat ujung runway (damage 0). Perbaiki: flare 2 fase (arrest
    -350 fpm + settle <25 ft); final kembali 85 kt.
  - Run 4: tiba di flare 94 kt, settle 1/3 tick terlalu lemah,
    pesawat naik +82 fpm, mendarat 20 m lewat ujung. Perbaiki:
    buang tenaga di short final (throttle -> 0,28 dalam 600 m);
    settle 2/3 tick.
  - Run 5: aturan flare "jaga gas 0,30" menahan W -> pesawat
    berakselerasi 77->102 kt, melayang 301 m lewat ujung.
    Perbaiki: throttle flare berbasis KECEPATAN (potong gas >85 kt,
    tambah <70 kt).
  - Run 6: LOLOS. Pelajaran: throttle di flare harus berbasis
    kecepatan, bukan angka throttle; dan energi final tidak bisa
    diperbaiki oleh flare — harus dibuang di short final.
- **Grader-style 3 run (15:24 WIB): exit 0 semua** — (a) dari
  dalam repo, (b) dari cwd=/, (c) dari salinan read-only
  /tmp/ro-v6. Dossier sha **72cdee4c9a30e523d9c6730c15229535dd73a8cf1f2d4d0e969b4a38c07a9a82**
  IDENTIK ketiganya, 582.067 byte (<=1,5 MiB). game/ 13 file,
  710.428 byte (<=993 file, <=48 MiB). index.html 994 byte.
  Screenshot 124.412 / 77.131 / 81.139 / 73.917 byte (<=256 KiB,
  1280x720). Source sendiri 101.353 byte (<160 KiB).
- **Gate greps:** file sendiri (src + index.html) BERSIH — tanpa
  eval, new Function, service worker, cookie, importmap, atau
  referensi http. three.min.js hanya false positive yang sudah
  dikenal (GLSL evalSensitivity/evalIridescence, .evaluate().
- **Status:** v6 TERVERIFIKASI PENUH dan siap ditunjukkan/submit
  atas perintah Fiqih. v4 (sha fe72ce3e..., campaign 3241) dan v3
  tetap fallback terverifikasi. Cutoff ronde 1: 19:57 WIB 26 Nov.

## v7 — kedalaman 3D maksimal + vulkano sejati (26 Nov 15:27–16:48 WIB)

Fiqih (15:35): maksimalkan lagi kedalaman 3D dan perbaiki gunung
vulkanik yang lancip seperti kerucut. v6 mengikuti TEMA referensi B,
bukan KEDALAMAN 3D-nya. Diagnosis: tanpa bayangan di mana pun,
vulkano kerucut 32x8 halus, tekstur tanah datar, sungai pita tipis,
laut datar, kabut terlalu lemah, pohon titik hitam.

- **Pass 1 (render.js/terrain.js, visual saja):** bayangan NYALA
  (PCFSoft, shadow map 2048, kamera ortho ±700 m mengikuti
  pesawat, bias −0,0006; gunung/pohon/pesawat cast, pulau/ladang/
  runway/sungai receive); kabut 3000–18000 → 2500–14000; gunung
  48x14 segmen + 3 harmonik displacement sampai ~35% + skirt
  kaki (1,3x kaki, 0,35x tinggi, hijau); tekstur tanah ditulis
  ulang jadi ~350 mahkota kanopi bergradasi; kanopi pohon
  4,6 → 6,0 m; sungai 3 lapis (bank pasir 22 m, air 16 m,
  kanal dalam 8 m); cincin laut dangkal turquoise di tiap pulau
  (1,0–1,45x radius, opacity 0,5).
- **Pass 2:** vegetasi vulkano dikembalikan (kuat di bawah
  f=0,45, memudar di f=0,75), batu diterangkan, shade floor
  0,55 → 0,72; mahkota kanopi lebih kecil/halus (600 mahkota,
  repeat 3 → 5). Cover pass 2: vulkano hijau beralur + kanopi
  halus — dekat referensi B (stylized, bukan fotoreal).
- **Profil vulkano dirombak (bukan kerucut):** `volcanoHeightAt`
  di terrain.js — profil CEKUNG (curam di atas, bahu lebar di
  kaki, `(1-u)^0,65`), rim kawah datar di u=0,28, mangkuk kawah
  (kedalaman 0,10x tinggi) + lava di dasar. FISIK
  (groundHeightAt) dan VISUAL (buildCone, permukaan revolusi
  64 segmen, ring u 0,07–1,0) memakai fungsi YANG SAMA — yang
  digambar dan yang ditabrak adalah batu yang sama. Asap naik
  dari rim kawah (bukan 92% kerucut yang tak ada lagi).
- **Langit + laut:** kanvas langit 4 px → panorama 1024 px
  dengan 2 lapis siluet ridge berkabut di horizon (dilukis,
  bukan geometri — tak bisa ditabrak); laut bertekstur ombak
  halus (260 goresan, repeat 10x10).
- **Bug pass 3 — ridge HITAM:** `darken(sky.low)` menerima
  string `rgb(...)` dari mixColour, tapi parser-nya mengiris
  sebagai hex → NaN → Chromium menggambarnya HITAM (mesa hitam
  di horizon). Diperbaiki: `parseColour` membaca hex DAN rgb;
  ridge dikecilkan (amp 8/14 px, darken 0,08/0,16) jadi garis
  pegunungan samar. Terlihat di pass 3 ulang: horizon bersih.
- **Awan peluk gunung (Fiqih 16:06):** 4 awan per vulkano
  (16 total) menempel di lereng tengah. Pass 4 salah letak
  (radius 0,85–1,15x kaki = sampai 200 m melayang dari lereng,
  terbaca awan langit); pass 5 memakai koordinat u profil
  sendiri (radius u+0,05–0,12, tinggi dari volcanoHeightAt) —
  awan menyentuh batu. Terlihat di cover/rings: wisp putih di
  lereng vulkano.
- **Kawah diperlebar + asap (Fiqih 16:17):** rim 0,28 → 0,35,
  mangkuk 0,10 → 0,13, kolam lava diperbesar (u<0,15 + inti
  panas di tengah, bukan satu titik); asap 5 → 8 puff, kolom
  140 → 200 m, opacity 0,6.
- **Bug sungai tertelan gunung (Fiqih 16:18):** cek geometri
  (`check-geo-v7.mjs`, di repo root — skrip /tmp HILANG saat
  VM restart, jadi cek kini tinggal di repo) membuktikan
  sungai Home masuk 85 m KE DALAM skirt M2 (kaki gunung) —
  sungai mengalir ke bawah gunung dan hilang. Perbaiki: M2
  geser utara 150 m (620 → 770) + skirt 1,3 → 1,2. Sungai kini
  lewat 89 m dari skirt (bank 22 m ikut aman). Jalur terbang
  tak berubah.
- **Bug ambang vulkano (Fiqih 16:22, dari zoom HP):** puncak
  vulkano terdekat MASIH lancip setelah kawah diperlebar.
  Akar: gate `height >= 450` di render.js — M2 tingginya
  400 m, jadi ia tetap memakai kerucut lama (puncak datar
  49 m = titik dari jauh), tanpa kawah/lava/asap, sementara
  FISIK sudah berkawah. Diperbaiki: ambang 450 → 350 — keempat
  gunung kini vulkano berkawah + berasap. Zoom pass 7
  membuktikan: puncak DATAR + kolom asap (file
  `v7-crater-zoom.jpg` di repo root — DIPINDAH dari
  screenshots/, file ke-5 akan melanggar batas 4 screenshot).
- **Clearance (check-geo-v7.mjs):** terendah tetap 49 ft
  (final, di atas runway) & 96 ft (leg) — sama seperti v5/v6;
  perubahan profil/kawah/M2 tidak menyentuh jalur.
- **Kontrol 15/15 (substansi):** suite 13/15 (751 dtk) —
  2 cek fuel gagal karena ANGGARAN WAKTU TES (210 dtk wall)
  habis di fuel 59,4. Bukan bug game: fuel menguras sesuai
  desain (0,74/dtk waktu game), tapi scene v7 berbayang jalan
  ~0,26x waktu nyata di SwiftShader. Probe terfokus
  (/tmp/probe-fuel-v7.mjs) LOLOS: fuel 0,0 setelah 580 dtk
  throttle penuh, dead-stick throttle 0,05, nol error.
  Anggaran suite diperbaiki jadi 1400 poll (700 dtk) +
  komentarnya. 13 cek lain lolos (stall 57 kt, recovery,
  crash → R, pause, mute, mouse-drag).
- **Campaign — 26 Nov 16:48 WIB, PASS, total 3213, nol error
  konsol, exit 0, 1401 dtk.** Autopilot keyboard asli,
  title → DONE. Sortie 1: 4/4 ring, mendarat +398 (total 958).
  Sortie 2: 5/5 ring, crosswind 14 kt, mendarat +364 (total
  2022). Sortie 3: 6/6 ring, mendarat +351 (total 3213).
  Total 3213 vs v6 3253 (−40) hanya variasi bonus pendaratan.
- **Grader-style 3 run (16:48 WIB): exit 0 semua** — (a) dari
  cwd=/, (b) dari dalam repo, (c) dari salinan read-only
  /tmp/ro-v7. Dossier sha
  **a7b80891a2033b35b78143c06d89cb46de1c735308b9924f7c28b1226ae3d9c5**
  IDENTIK ketiganya, 669.810 byte (<=1,5 MiB). game/ 13 file,
  725.807 byte (<=993 file, <=48 MiB). index.html 994 byte.
  Screenshot 147.065 / 85.507 / 100.641 / 77.404 byte (<=256 KiB,
  1280x720). Source sendiri 116.732 + 994 byte (<160 KiB).
- **Gate greps:** file sendiri BERSIH — hanya 2 tag `<script
  src>` lokal (vendor + main). three.min.js hanya false
  positive lama (evalIridescence/evalSensitivity/evaluate).
- **Status:** v7 TERVERIFIKASI PENUH dan siap ditunjukkan/submit
  atas perintah Fiqih. v6 (sha 72cdee4c…, campaign 3253), v4
  (sha fe72ce3e…, campaign 3241), v3 tetap fallback
  terverifikasi. Cutoff ronde 1: 19:57 WIB 26 Nov. Submit
  TETAP menunggu perintah eksplisit Fiqih.

## v8 — tekstur dari bedah RORTOS (26 Nov 16:51–17:53 WIB)

Fiqih mengirim foto pesawat Cirrus livery RORTOS di atas pegunungan
salju dan meminta bedah teksturnya, lalu (16:54): "Gas, bangun v8
dari bedah ini". v8 disalin penuh dari v7 (v7 utuh). Perubahan
VISUAL saja (render.js + satu warna langit di config.js) — fisika,
misi, dan input tidak disentuh.

- **Cat glossy (bedah #1):** fuselage/hidung/pelampung Lambert →
  Phong (shininess 60/50/40, specular biru-putih) — kilau di atap
  dan hidung seperti cat pesawat referensi. Swoosh teal + pinstripe
  putih dilukis sebagai tekstur kanvas (fuselageTexture) yang
  melingkari badan — cheatline bergelombang satu periode sinus
  supaya sambungan UV-nya cocok.
- **Kaca gelap (bedah #2):** kanopi 0xcfe8f2 pucat → 0x22384a
  gelap, shininess 160 — jendela nyaris hitam dengan highlight
  keras, seperti RORTOS.
- **Prop nge-blur (bedah #3):** disc blur 0,16 → 0,24, bilah
  semi-transparan (opacity 0,55) — bukan bilah kaku.
- **Bayangan vulkano biru-dingin (bedah #4):** palet batu
  dihangatkan di sisi terang (light 0,62/0,55/0,45) dan
  didinginkan di bayangan — blend ke baja biru [0,30/0,38/0,48]
  mengikuti kedalaman gully (sampai 0,45). Dua suhu seperti
  bayangan salju di referensi.
- **Laut lebih dalam + haze (bedah #5):** laut 0x2e7fa8 →
  0x1d6ea6, shininess 45, specular lebih kuat — jalur glitter
  matahari kini terlihat di shot rings. Kabut 2500–14000 →
  2200–12000, skyLow #cfe8f2 → #dceef7 — pulau jauh lebih
  larut ke horizon.
- **Verifikasi visual:** kamera chase tidak pernah menunjukkan
  sisi pesawat, jadi swoosh + kaca diverifikasi lewat probe
  samping (probe-plane-v8.html/.mjs di repo root, BUKAN bagian
  game/): render three.js yang sama, kamera samping — swoosh
  teal + pinstripe terbaca jelas, kaca gelap dengan highlight
  putih, kilau di atap badan. Zoom vulkano v8 vs v7: alur
  bayangan lebih dingin kebiruan. Clearance tetap 49/96 ft,
  sungai 89 m.
- **Kontrol 15/15 (899 dtk, nol error konsol):** SEMUA lolos
  DI DALAM suite — kedua cek fuel yang gagal di v7 kini lolos
  (fuel 0,0, dead-stick throttle 0,00 di 131 kt / 110 ft);
  anggaran 1400 poll dari v7 bekerja. Stall 57 kt, recovery
  67 kt, crash → R, pause, mute, mouse-drag 52,7°.
- **Insiden VM restart (17:29 WIB):** campaign pertama mati
  di sortie 3 (sortie 1 +413, sortie 2 +374 sudah mendarat
  bersih). Log diverifikasi, tidak ada proses nyangkut,
  campaign diulang dari awal.
- **Campaign — 26 Nov 17:53 WIB, PASS, total 3134, nol error
  konsol, exit 0, 1434 dtk.** Sortie 1: 4/4 ring, mendarat
  +408 (total 968). Sortie 2: 5/5 ring, crosswind 14 kt,
  mendarat +326 (total 1994). Sortie 3: 6/6 ring, mendarat
  +300 (total 3134) → DONE. Total 3134 vs v7 3213 (−79)
  hanya variasi bonus pendaratan (sortie 2/3 mendarat lebih
  jauh dari centreline: −17 m / −26 m) — semua ring dan semua
  pendaratan lolos bersih; fisika tidak berubah sejak v4.
- **Grader-style 3 run (17:53 WIB): exit 0 semua** — (a) dari
  cwd=/, (b) dari dalam repo, (c) dari salinan read-only
  /tmp/ro-v8. Dossier sha
  **fc19a637a5567b954a3e2df6f43ef531606e90c081026f6128a57442bf220c6e**
  IDENTIK ketiganya, 674.676 byte (<=1,5 MiB). game/ 13 file,
  728.753 byte (<=993 file, <=48 MiB). index.html 994 byte.
  Screenshot 147.410 / 86.483 / 100.693 / 77.423 byte (<=256 KiB,
  1280x720). Source sendiri 119.678 + 994 byte (<160 KiB).
- **Gate greps:** file sendiri BERSIH — tanpa eval, new
  Function, service worker, cookie, importmap, atau referensi
  http. three.min.js hanya false positive lama
  (evalIridescence/evalSensitivity/evaluate).
- **Status:** v8 TERVERIFIKASI PENUH dan siap ditunjukkan/submit
  atas perintah Fiqih. v7 (sha a7b80891…, campaign 3213), v6
  (sha 72cdee4c…, campaign 3253), v4 (sha fe72ce3e…, campaign
  3241), v3 tetap fallback terverifikasi. Cutoff ronde 1:
  19:57 WIB 26 Nov. Submit TETAP menunggu perintah eksplisit
  Fiqih.

## v9 — tekstur dari bedah golden hour (26 Nov 17:55–18:43 WIB)

Fiqih mengirim dua gambar referensi (kolase 3 panel + satu wide)
pesawat aerobatik merah-putih di atas pulau vulkano tropis saat
golden hour, meminta bedah teksturnya, lalu (17:56): "Gas, bangun
v9 dari bedah ini". v9 disalin penuh dari v8 (v8 utuh). Perubahan
VISUAL saja (render.js + 2 warna senja di config.js) — fisika,
misi, dan input tidak disentuh. Pesawat TETAP biru berbintang
(pilihan Fiqih di v6); yang dicuri dari referensi adalah prinsip
kontras dan lapisannya, bukan livery merah-putihnya.

- **Aliran lava di lereng (bedah #1):** 3 aliran per vulkano,
  duduk di alur (gully) mengikuti lereng dari bawah kawah sampai
  kaki — oranye menyala, lebih panas di dekat kawah. Diwarnai
  SETELAH blend vegetasi, jadi lava memotong hijau seperti di
  referensi. Terlihat jelas dari chase view di cover/landing.
- **Kabut lembah (bedah #2):** 12 petak kabut rendah (y 50–90 m)
  di atas kanal laut dan kaki vulkano — bukan awan langit.
  Masuk cloudSprites, jadi hanyut pelan (2,5 m/s) dan menghangat
  emas saat senja. Pass 1 opacity 0,32 terlalu tipis, tak terbaca
  di cover → ditebalkan jadi 0,5 (skala 3,0x) — kini terbaca
  sebagai kabut halus di kaki vulkano dan horizon laut.
- **Kanopi bergelombang (bedah #3):** palet tekstur tanah
  dilebarkan (limau terang + hijau gelap + kuning-hijau) dan
  mahkota 600 → 750 — hutan kini multi-nada seperti karpet
  pohon di referensi.
- **Air terjun (bedah #4):** satu pita air putih di sisi
  vulkano M3 (pulau seberang) dari bawah bibir kawah sampai
  kaki + kabut di dasarnya. BUG: pass 1 memakai ang −π/2 —
  sisi SELATAN, tersembunyi di belakang vulkano dari semua
  kamera (heading 180 = −Z = selatan; +Z utara). Diperbaiki:
  ang +π/2 (sisi utara, menghadap jalur terbang). Terverifikasi
  lewat probe close-up sementara (shot 'falls' di shots.js,
  DIHAPUS setelah probe — grep "falls" = 0): pita putih
  mengalir di tengah lereng, diapit dua aliran lava.
- **Glitter matahari (bedah #5):** laut shininess 45 → 70,
  specular 0x88aacc → 0xbbddff — jalur glitter di shot rings
  kini terang seperti panel kanan atas referensi.
- **Senja lebih hangat (bedah #6):** sunColour ujung senja
  #ff8c2e → #ff7a18, duskMid #e08a5a → #e07a4a, duskLow #f2c98f
  → #f7c47e — seluruh adegan sore lebih emas.
- **Batasan jujur (disampaikan ke Fiqih):** referensi adalah
  render fotoreal AI; game kita low-poly real-time dengan batas
  dossier 1,5 MiB — yang dicapai adalah suasana, warna, dan
  ciri khasnya, bukan fotorealisme. Juri menilai game yang
  lengkap dan terbaca; cover sudah menunjukkan kelimanya.
- **Kontrol 15/15 (815 dtk, nol error konsol):** semua lolos di
  dalam suite — stall 57 kt, recovery 67 kt, fuel 0,0 dead-stick
  throttle 0,00 di 131 kt / 110 ft, mouse-drag bank 52,7°.
- **Campaign — 26 Nov 18:43 WIB, PASS, total 3173, nol error
  konsol, exit 0, 1413 dtk.** Sortie 1: 4/4 ring, mendarat +406
  (total 966). Sortie 2: 5/5 ring, crosswind 14 kt, mendarat
  +333 (total 1999). Sortie 3: 6/6 ring, mendarat +334 (total
  3173) → DONE. Total 3173 vs v8 3134 (+39) — variasi bonus
  pendaratan; semua ring dan semua pendaratan lolos bersih.
- **Grader-style 3 run (18:43 WIB): exit 0 semua** — (a) dari
  cwd=/, (b) dari dalam repo, (c) dari salinan read-only
  /tmp/ro-v9. Dossier sha
  **1c7c0865ac011e2b8b0af4252c30ddc1f7694f5945f033a06dbe36115c1200b3**
  IDENTIK ketiganya, 706.791 byte (<=1,5 MiB). game/ 13 file,
  734.137 byte (<=993 file, <=48 MiB). index.html 994 byte.
  Screenshot 156.370 / 89.315 / 106.778 / 79.507 byte (<=256 KiB,
  1280x720). Source sendiri 125.062 + 994 byte (<160 KiB).
- **Gate greps:** file sendiri BERSIH — tanpa eval, new
  Function, service worker, cookie, importmap, atau referensi
  http; shot probe sementara sudah dihapus. three.min.js hanya
  false positive lama (evalIridescence/evalSensitivity).
- **Status:** v9 TERVERIFIKASI PENUH dan siap ditunjukkan/submit
  atas perintah Fiqih. v8 (sha fc19a637…, campaign 3134), v7
  (sha a7b80891…, campaign 3213), v6 (sha 72cdee4c…, campaign
  3253), v4 (sha fe72ce3e…, campaign 3241), v3 tetap fallback
  terverifikasi. Cutoff ronde 1: 19:57 WIB 26 Nov. Submit
  TETAP menunggu perintah eksplisit Fiqih.
