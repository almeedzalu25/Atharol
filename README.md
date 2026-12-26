# ATHAROL: PEMBEBASAN

Kampanye pembebasan planet (±2.270 sektor daratan) di atas mesin FPS WARZONE: ASCENDANT 5. Proyek lama tidak diubah.

## Menjalankan

- Tanpa instalasi: buka `PLAY_ATHAROL.html` di Chrome.
- Pengembangan: `npm install`, lalu `npm run dev`.
- Uji: `npm test`. Build: `npm run build:all`.

## Cara bermain

1. **Peta Planet**: klik sektor, atau tekan *Sasaran garis depan*. Panel kanan memuat perkiraan musuh, daftar syarat, peluang, dan perkiraan kerugian.
2. Pilih **Pengintaian**, **Buka koridor** (bila ada anti-orbit atau pencegat), **Jalankan operasi (otomatis)**, atau **Mainkan langsung (FPS)**.
3. Tekan **Lanjut ke kejadian** untuk memajukan waktu sampai operasi selesai.
4. **Operasi**: operasi berjalan, serangan balik, dan *Rekomendasi staf* untuk mengisi slot komando.
5. **Pengaturan**: 8 slot simpan ditambah simpan otomatis.

Menang: kuasai ≥95% sektor daratan atau rebut sektor komando pusat. Kalah: pool personel habis atau semua kantong jatuh.

## Sistem simulasi

Kode: `js/campaign/planet` (dunia), `js/campaign/sim` (aturan, tanpa DOM), `js/campaign/sector` (peta FPS per sektor).
Semua angka keseimbangan ada di `js/campaign/sim/BalanceConfig.js` (di bawah ditulis `BAL`). Angka tersebut **tebakan awal**.

**Dunia.** Seed 3278. 5.540 sel, 41% daratan, 23% daratan dikuasai Maxetar dalam beberapa kantong berpelabuhan. Sama seed, sama dunia. Peta FPS tidak disimpan; dibangun ulang dari seed sektor.

**Determinisme.** Hasil operasi = hash(seed, jenis, sektor, percobaan, alokasi, hari peluncuran). Memuat simpanan lalu mengulang langkah yang sama memberi hasil yang sama.

### Kekuatan musuh dan intelijen
- Kekuatan = garnisun sektor × pengali sektor.
- Ketidakpastian `u` = `intelUncertainty[tingkat intel]` (0,40 / 0,15 / 0).
- Tengah = nyata × (1 + bias), bias = acak deterministik (−0,5…0,5) × u. Rentang = tengah × (1 ± 0,75u).

### Peluang empat fase
`swarm = 1 + ew × (0,03 bila paket EW, selain itu 0,12)`
`rasio = personel ÷ (kekuatan × minRatio arketipe × swarm)`
`vehFrac = min(1, wahana ÷ wahana musuh)`; `shipFrac = min(1,5, kapal ÷ kebutuhan)`
`kebutuhan kapal = 60 + 60 × sayap pencegat + 200 bila ada anti-orbit`
`bonus = 0,03` bila tetangga baru direbut.

1. **Intai**: `intelPhase[intel]` (0,84 / 0,94 / 0,985) + bonus.
2. **Tembus**: 0,97 − (anti-orbit: 0,04 bila koridor terbuka, 0,35 bila tertutup) − (0,08 × sayap bila tertutup) − 0,22 × (1 − shipFrac) bila kurang, atau + 0,02 × (shipFrac − 1) + bonus.
3. **Darat**: 0,12 + 0,84 × (1 − e^(−1,8 × rasio)); dikali 0,80 (arketipe laut) atau 0,93 bila badai; dikali 0,85 + 0,15 × vehFrac; + bonus; + 0,04 bila kalibrasi.
4. **Konsolidasi**: 0,9 + 0,035 × dukungan + 0,05 × min(rasio, 2) − 0,05 − min(0,4; 0,07 × lompatan di atas 8) − 0,2 bila tidak berbatasan.

Tiap fase dibatasi 0,03…0,99. Peluang total = hasil kali keempatnya. Yang ditampilkan memakai perkiraan intelijen (rentang); yang diundi memakai kekuatan nyata, dibekukan saat peluncuran.

### Hasil dan kerugian
- Semua fase lolos: **penuh** dengan peluang clamp(0,35 + 0,35 × rasio; 0,15; 0,9), selain itu **berat**.
- Gagal di fase darat dengan selisih lemparan > 45% dari ruang gagal: **telak**. Gagal lain: **tertahan**.
- Fraksi dasar = min(0,9; 0,11 ÷ (0,4 + 0,6 × clamp(rasio; 0,15; 3)) × swarm × (1 − 0,15 × dukungan) × 1,2 bila pasok > 8).
- Kerugian = personel × min(0,9; fraksi dasar × pengali hasil: penuh 0,6 · berat 1,8 · tertahan 1,3 · telak 3,2).
- Wahana hilang = fraksi × 0,8; kapal = fraksi × 0,1; 35% personel hilang dapat dipulihkan (25 per sektor konsolidasi per hari).
- Gagal: garnisun berkurang 10% (telak 3%), lalu diperkuat 12% dari cadangan Delerath. Telak dapat memicu serangan balik (50%).

### Pengintaian, koridor, komando
- Pengintaian 3 hari, sukses 92%.
- Koridor 4 hari, terbuka 24 hari. Peluang = clamp(0,2 + 0,55 × shipFrac + 0,05 bila wahana cukup − 0,07 bila anti-orbit + 0,08 bila bonus; 0,1; 0,95).
- Lama serbuan = 6 hari + 2 per lompatan tambahan + 2 bila pulau + 1 bila paket EW atau dukungan penuh.
- 5 slot komando. Sektor Athol kaya atau ≤3 lompatan dari pusat memakai 2.

### Serangan balik, Athol, isolasi
- Merebut sektor Athol kaya: 50% musuh merusak tambang (hasil 40%), selain itu serangan balik 5–12 hari, kekuatan 45–80% garnisun.
- Peluang bertahan = clamp(0,1 + 0,85 × (1 − e^(−1,2 × 1,6 × pertahanan ÷ penyerang)); 0,05; 0,95).
- Athol: +40 × kekayaan saat direbut, +0,05 × kekayaan per hari. Biaya: EW 20, kalibrasi 30, perbaikan armada 100 (memulihkan sampai 800 kapal).
- Garnisun yang terputus dari pusat melemah 4% tiap 10 hari (batas 45%); kelompok ≤8 sektor yang habis moral dan berbatasan menyerah.
- Bantuan: 40% di hari 0, sisanya 6 gelombang tiap 30 hari.

### Pertempuran FPS
Kerugian = sekutu gugur × 1.500 + damage diterima × 40 (+30.000 bila kalah). Menang: sektor direbut, 30.000 personel menjaga. Kalah: garnisun berkurang 30% × (korban ÷ target). Memakan 2 hari.

## Tema

| Id lama | Di Atharol |
|---|---|
| rifleman | Gerombolan (empat lengan) |
| grenadier | Pelontar |
| heavy | Siege-Carapace |
| sniper | Shroud-Stalker |
| (baru) drone | Drone Gerombolan |

Senjata: VK-4 Karabin Pulsa, SMG Termal, Senapan Gauss Ringkas, Scatter-Plasma, Jitu Rail; Granat EMP, Kejut Plasma, Asap Sensor-Buta. Dukungan: Serangan Gunship, Mech Pendukung, Tombak Orbital.

## Catatan Keputusan

- Grid sinusoidal sama-luas (66 baris) menggantikan 100×55 agar tepat 5.540 sel.
- Kalender: 30 hari per bulan, 10 bulan per tahun.
- Nama sektor dan wilayah buatan ditandai **draf kanon**.
- Id musuh dan senjata lama dipertahankan agar simpanan dan uji tetap cocok.
- "Senapan gauss" menjadi senjata samping. "Peluncur granat magnetik" diwakili lemparan Granat EMP (tombol G), bukan senjata tersendiri. Perisai modular adalah perk pengurang damage (dulu Rompi Baja).
- Kendaraan yang bisa dikendarai dan model dropship belum diberi bentuk baru; hanya nama dukungan dan teks yang diubah.
- 10 peta lama tetap ada di kode sebagai bahan uji, tidak tampil di menu.
- Keluar dari pertempuran dihitung kalah. Simpanan pertempuran bisa dimuat ulang untuk mencoba lagi.
- Menang lewat 95% adalah kampanye sangat panjang (simulasi otomatis: sekitar hari 3.500); jalur cepat adalah merebut komando pusat (sekitar hari 380 dengan fokus staf "pusat", peluang minimum 50%).

## Belum diuji

- FPS nyata di perangkat asli (uji otomatis memakai render perangkat lunak).
- Keseimbangan oleh pemain manusia.
- Menyelesaikan misi 8 base sampai tuntas dengan bermain (uji otomatis memaksa hasil menang).
- Ponsel dengan sentuhan untuk pertempuran FPS.
