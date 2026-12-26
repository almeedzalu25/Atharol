// Naskah ATHAROL. Sektor kunci ditulis manual; sisanya dirakit dari templat secara deterministik.
import { getWorld } from './planet/World.js';
import { hashAll } from './planet/Rng.js';
import { BAL } from './sim/BalanceConfig.js';
import { PATTERNS, pickPattern } from './sector/SectorMap.js';

export const INTRO = [
  'Atharol dirintis Maxetar sebagai pos riset dan ekstraksi di batas luar. Survei seismik-maritim menemukan Athol di kerak pesisir dan palung dangkalnya, dan sejak itu pos riset berubah menjadi pangkalan garnisun.',
  'Delerath, peradaban Level 4/13, membutuhkan Athol untuk cangkang self-sealing, kalibrasi proyektor termal dan rail, serta kepadatan energi swarm. Menghancurkan planet dari orbit akan merusak vena Athol, maka mereka datang lewat invasi amfibi-mekanis berlapis.',
  'Pada Bulan ke-7 tahun 3278, sekitar 28 juta jiwa tewas dan 77% koloni jatuh. Bulan ke-8, Gugus Tugas Bantuan Maxetar tiba dengan 142.800 kapal. Di lapangan, Komandan Batalion Daven Caldis memimpin perebutan balik.',
];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---- Sektor kunci (±20), ditulis manual ----
const K = (title, brief, observer, win, lose) => ({ title, brief, observer, win, lose });
export const KEY_STORIES = [
  { key: 'veyra', pick: { hub: 0 }, story: K('Benteng Veyra', ['Kolonel Veyra Solis bertahan di sini sejak Bulan ke-7. Ia menghitung nama, bukan sektor: dua puluh delapan juta jiwa hilang di garis pantai yang pernah ia jaga.', 'Delerath kembali mengetuk pelabuhannya. Solis tidak meminta bantuan. Daven Caldis mengirimnya juga.'], 'Penyintas tidak selalu ingin diselamatkan. Kadang mereka hanya ingin tidak sendirian di dinding.', 'Pelabuhan bertahan. Solis berdiri lama menghadap laut, lalu meminta peta sektor berikutnya.', 'Garis pantai Solis ditembus untuk kedua kalinya. Ia mundur paling akhir.') },
  { key: 'nadia', pick: { hub: 1 }, story: K('Baterai Toren', ['Mayor Nadia Toren menolak menembakkan satu peluru pun sebelum koordinatnya benar. Di gravitasi 1 g, katanya, setengah detik keterlambatan data berarti setengah kilometer kesalahan.', 'Pelabuhannya adalah tumpuan artileri pesisir seluruh kantong. Bila jatuh, pendaratan balik kehilangan payung.'], 'Ketelitian adalah cara sebagian orang menunda rasa takut.', 'Salvo Toren jatuh tepat. Tidak ada peluru kedua yang diperlukan.', 'Meriam pesisir bungkam. Koordinat terakhir Toren tidak sempat terkirim.') },
  { key: 'kaelen', pick: { hub: 2 }, story: K('Markas Relai Voss', ['Kapten Kaelen Voss tidak tidur sejak tiga hari lalu. Di layar relainya, sinkronisasi swarm Delerath berdenyut seperti napas, dan ia yakin bisa memotongnya.', 'Khel-Vorn mengirim umpan sinyal palsu ke relai yang sama. Salah satu dari mereka akan salah membaca.'], 'Obsesi adalah alat yang baik selama pemiliknya masih ingat untuk makan.', 'Relai tetap hidup. Voss mengirim satu baris laporan: "Mereka berkedip."', 'Relai terbakar. Voss menyelamatkan kunci dekripsinya, tidak lebih.') },
  { key: 'seraphine', pick: { hub: 3 }, story: K('Rumah Sakit Bawah Tanah', ['Seraphine Korr menerima perintah memindahkan pasien. Ia membalas dengan satu kata: tidak.', 'Rumah sakit lapangan di bawah pelabuhan ini menampung korban kantong 23%. Melindunginya bukan urusan taktik, melainkan syarat.'], 'Triase mengajarkan urutan, bukan siapa yang pantas.', 'Bangsal tetap gelap dan tenang. Tidak ada brankar yang harus dipindahkan malam ini.', 'Evakuasi dimulai terlambat. Korr berjalan paling belakang.') },
  { key: 'orin', pick: { hub: 4 }, story: K('Titik Evakuasi Terakhir', ['Orin Kel lelah sampai ke tulang, tetapi rel antar-sektor ini masih mengangkut warga, dan selama masih ada kereta, ia tidak pergi.', 'Dorian Falk mencatat jatah di atas kertas dan menyelundupkan sisanya ke sektor medis. Keduanya butuh stasiun ini utuh.'], 'Logistik adalah bentuk kesetiaan yang tidak pernah masuk berita.', 'Kereta terakhir berangkat penuh. Kel duduk di peron untuk pertama kalinya minggu ini.', 'Rel terputus di dua tempat. Yang tertinggal harus berjalan kaki.') },
  { key: 'hector', pick: { hub: 5 }, story: K('Pos Marinir Zal', ['Sersan Mayor Hector Zal sudah di Atharol jauh sebelum Bulan ke-7, dan ia tidak percaya pada pasukan bantuan yang datang setelah semuanya terbakar.', 'Daven Caldis tidak memintanya percaya. Ia hanya meminta Zal memilih sisi pantai yang akan dipegang.'], 'Kepercayaan antar-unit dibangun per meter, bukan per pidato.', 'Zal mengakui bantuan pusat cukup berguna. Itu pujian tertinggi yang ia punya.', 'Zal bertahan sampai amunisi habis. Ia tidak menyalahkan siapa pun dengan suara keras.') },
  { key: 'vance', pick: { hub: 6 }, story: K('Galangan Darurat Kor', ['Vance Kor menghidupkan kembali wahana yang seharusnya sudah dibuang, dan ia memaki siapa pun yang meragukan hasilnya.', 'Galangannya menambal armada dengan Athol seadanya. Bila jatuh, setiap dropship yang rusak tetap rusak.'], 'Tidak ada barang bekas dalam perang, hanya barang yang belum diperbaiki.', 'Palu Kor berbunyi lagi sebelum asap hilang.', 'Galangan padam. Kor membakar cetak birunya sendiri sebelum pergi.') },
  { key: 'vrak', pick: { hq: true }, story: K('Komando Pusat Penembus', ['Di sinilah Vrak-Thal memandang 77% pendudukan sebagai landasan pemerasan energi. Dingin, sabar, dan menghitung attrition seperti neraca.', 'Komando pusat dijaga berlapis: baterai anti-orbit, tiga sayap pencegat, dan swarm terpadat di planet. Jatuhnya mengakhiri pendudukan.', 'Daven Caldis tidak berpidato. Ia memeriksa amunisi, lalu memeriksa wajah pasukannya.'], 'Musuh yang menghitung semuanya sering lupa menghitung alasan orang tetap maju.', 'Vrak-Thal jatuh. Sinkronisasi swarm di seluruh Atharol pecah dalam satu menit. Pembebasan Atharol tercatat.', 'Serbuan patah di gerbang komando. Vrak-Thal menambahkan angka baru ke neracanya.') },
  { key: 'bor', pick: { arch: 'reaktor', orbit: true }, story: K('Lensa Bor-Zeth', ['Bor-Zeth menembakkan salvo bertahap, tanpa emosi, sampai carrier Maxetar terpaksa memecah formasi. Baterainya menempel pada reaktor rampasan ini.', 'Laksamana Muda Tarek Halden tidak akan menurunkan armada sebelum lensanya dibungkam.'], 'Metode mengalahkan keberanian lebih sering daripada yang diakui pahlawan.', 'Baterai padam. Formasi Halden merapat kembali untuk pertama kalinya sejak tiba.', 'Salvo berikutnya tepat waktu. Halden menarik armada ke orbit tinggi.') },
  { key: 'dren', pick: { arch: 'reaktor' }, story: K('Reaktor Rampasan', ['Dren-Kov memprioritaskan inti reaktor di atas nyawa pasukannya sendiri. Elowen Kest tahu itu karena dialah yang merancang pendinginnya.', 'Rebut sebelum Dren-Kov memutuskan bahwa reaktor yang tidak bisa ia miliki lebih baik tidak ada.'], 'Keserakahan yang doktrinal setidaknya mudah diramalkan.', 'Kest memutar ulang pendingin dengan tangan gemetar. Daya kembali.', 'Inti dibongkar dan diangkut. Kest mencatat nomor seri setiap bagian yang hilang.') },
  { key: 'syr', pick: { arch: 'pelabuhan-pemurnian' }, story: K('Pelabuhan Pemurnian Syr-Olen', ['Syr-Olen membaca arus 59% laut Atharol seperti sirkuit tertutup. Dari pelabuhan pemurnian ini armada amfibinya mengisi ulang.', 'Lina Var menemukan satu jeda badai dalam pola arusnya. Jeda itu pendek.'], 'Laut tidak memihak, tetapi ia lebih ramah pada yang mau membacanya.', 'Pemurnian kembali ke tangan Maxetar. Syr-Olen kehilangan arus pertamanya.', 'Jeda badai menutup. Armada amfibi musuh keluar tanpa terganggu.') },
  { key: 'morg', pick: { arch: 'benteng-bawah-tanah' }, story: K('Palu Morg-Dath', ['Morg-Dath lambat dan tidak terhentikan. Ia menikmati beton yang runtuh di bawah tekanan empat lengan bersenjata, dan benteng ini adalah koleksinya.', 'Bramwell Ordo menghitung bahan peledak dua kali, lalu menambah sepertiga.'], 'Sesuatu yang tidak terhentikan biasanya hanya belum dipotong suplainya.', 'Kavaleri mekanis berhenti di antara reruntuhan yang mereka buat sendiri.', 'Dinding demi dinding roboh. Ordo memerintahkan mundur sebelum atapnya.') },
  { key: 'thar', pick: { wings: 3 }, story: K('Sarang Thar-Nyx', ['Skuadron Thar-Nyx mengincar koridor turunnya dropship. Lyra Maren menganggapnya tantangan pribadi; Fiora Nalen menganggapnya lomba.', 'Tanpa sektor ini, setiap pendaratan di sekitarnya dibayar dengan badan pesawat.'], 'Persaingan yang sehat tetap membutuhkan seseorang yang ingat jalan pulang.', 'Langit bersih. Maren dan Nalen berdebat soal hitungan korban sampai malam.', 'Pencegat musuh tetap menguasai koridor. Ronan Dax menghitung dropship yang tidak kembali.') },
  { key: 'yel', pick: { arch: 'hutan-rawa' }, story: K('Jejak Yel-Rath', ['Yel-Rath menyusup ke kantong Maxetar menandai titik buta radar. Ia sunyi, sabar, dan hampir tidak memancarkan panas.', 'Zara Omen sudah berbaring di rawa ini selama dua hari tanpa bergerak.'], 'Kesabaran melawan kesabaran dimenangkan oleh yang punya alasan lebih jelas.', 'Satu tembakan. Titik buta radar tertutup kembali.', 'Jejak termal lenyap. Besok akan ada titik buta baru.') },
  { key: 'tov', pick: { arch: 'dataran-industri' }, story: K('Landasan Drop-Pod', ['Tov-Merr berani menurunkan drop-pod di zona anti-udara padat. Dataran ini landasannya.', 'Nadia Toren sudah mengunci koordinat; Milo Veren sudah mengunci lelucon berikutnya.'], 'Orang tertawa paling keras tepat sebelum hal yang tidak lucu.', 'Drop-pod hangus sebelum menyentuh tanah. Veren kehabisan lelucon karena lega.', 'Pod mendarat di belakang garis. Veren berhenti bercanda.') },
  { key: 'khel', pick: { ew: 3, arch: 'pegunungan' }, story: K('Menara Umpan', ['Khel-Vorn menguji batas mental komando Maxetar lewat sinyal palsu: suara rekan yang sudah gugur, perintah yang tidak pernah diberikan.', 'Talia Vex meminta semua radio mengulang kata sandi. Tidak ada yang mengeluh.'], 'Perang sinyal memaksa orang percaya pada yang bisa mereka sentuh.', 'Menara mati. Frekuensi kembali berisi suara yang benar-benar ada.', 'Perintah palsu lolos. Satu regu berjalan ke arah yang salah.') },
  { key: 'quor', pick: { arch: 'gurun-garam' }, story: K('Jangkauan Quor-Dax', ['Di hamparan garam ini Quor-Dax mengalibrasi proyektor rail tanpa gangguan, mencari frekuensi yang menembus perisai modular.', 'Bastian Nul membawa data fisik melintasi garam terbuka karena sinyal tidak bisa dipercaya.'], 'Penyempurnaan senjata selalu membutuhkan sasaran. Kali ini sasarannya memilih datang sendiri.', 'Bengkel kalibrasi hancur. Perisai modular masih berarti sesuatu.', 'Kalibrasi selesai. Tembakan berikutnya menembus lebih dalam.') },
  { key: 'osk', pick: { arch: 'sabuk-tambang-athol', athol: 3 }, story: K('Simpul Suplai Osk-Hal', ['Osk-Hal menjaga rantai suplai Delerath tetap hidup meski kehilangan carrier. Simpul Athol terkaya ini adalah jantungnya.', 'Garrett Hoyle menuntut kemenangan cepat di sini. Daven Caldis menuntut jalur mundur lebih dulu.'], 'Pusat melihat tambang. Lapangan melihat jalan keluar.', 'Athol mengalir ke arah yang benar. Hoyle mengklaimnya dalam laporan pusat.', 'Serbuan terburu-buru patah. Hoyle menulis laporan yang menyalahkan lapangan.') },
  { key: 'rha', pick: { arch: 'pesisir', athol: 1 }, story: K('Mata Rha-Vez', ['Rha-Vez menjadi mata pertama Delerath saat armada bantuan masuk orbit. Dari pantai berbatu ini ia masih melapor.', 'Jorik Vane mengirim Kira Sol untuk kontak pertamanya. Gadis itu gugup, tetapi frekuensinya tepat.'], 'Pelajaran pertama pengintaian: yang melihat juga sedang dilihat.', 'Mata musuh tertutup. Kira Sol melapor tanpa suara bergetar.', 'Rha-Vez lolos. Sol mengulang laporannya berkali-kali, mencari salahnya.') },
  { key: 'vex', pick: { arch: 'pegunungan' }, story: K('Arsip Vex-Torm', ['Vex-Torm mempelajari pola komando Daven Caldis, mencari celah emosional di antara para perwira. Arsipnya disimpan di celah pegunungan ini.', 'Caldis membaca satu halaman, menutupnya, dan memerintahkan seluruh sisanya dibakar setelah disalin Voss.'], 'Dipelajari musuh adalah cermin yang tidak diminta siapa pun.', 'Arsip direbut. Sebagian perwira memilih tidak membacanya.', 'Arsip dipindahkan. Vex-Torm masih punya bahan.') },
];

const cache = new Map();
/** Sektor mana memakai naskah kunci mana (deterministik dari dunia). */
export function keySectors(seed = BAL.masterSeed) {
  if (cache.has(seed)) return cache.get(seed);
  const world = getWorld(seed);
  const map = new Map();
  const hubs = world.pockets.map((p) => world.sectors[p.hub]);
  // jarak ke kantong: sektor kunci musuh dipilih di dekat garis depan
  const dist = new Int32Array(world.count).fill(-1);
  const q = world.sectors.filter((s) => s.pocket >= 0).map((s) => s.id);
  for (const s of q) dist[s] = 0;
  for (let h = 0; h < q.length; h++) for (const t of world.neighbors[q[h]]) if (dist[t] < 0) {
    dist[t] = dist[q[h]] + 1;
    q.push(t);
  }
  for (const k of KEY_STORIES) {
    const p = k.pick;
    let s = null;
    if (p.hq) s = world.sectors[world.hq];
    else if (p.hub !== undefined) s = hubs[p.hub];
    else {
      const ok = (x) => x.pocket < 0 && !x.hq && !map.has(x.id) && (!p.arch || x.archetype === p.arch) && (!p.orbit || x.orbit) && (!p.wings || x.wings >= p.wings) && (!p.ew || x.ew >= p.ew) && (!p.athol || x.athol >= p.athol);
      const loose = (x) => x.pocket < 0 && !x.hq && !map.has(x.id) && (!p.arch || x.archetype === p.arch);
      const best = (f) => world.sectors.filter(f).sort((a, b) => dist[a.id] - dist[b.id] || a.id - b.id)[0];
      s = best(ok) ?? best(loose);
    }
    if (s) map.set(s.id, k);
  }
  cache.set(seed, map);
  return map;
}

// ---- Templat bertingkat. Tiap kalimat memuat nama sektor/kota sehingga tak pernah sama antar tetangga. ----
const OPENING = {
  pesisir: ['Garis ombak {s} dipenuhi rintangan pendaratan Delerath.', 'Dari lepas pantai, {s} tampak sunyi; sensor termal berkata lain.', 'Pasang di {s} hanya memberi pasukan amfibi waktu sempit.', 'Nelayan {c} dulu menambatkan perahu di tempat Delerath kini memasang pemancar.'],
  kepulauan: ['{s} hanyalah rangkaian karang, tetapi siapa pun yang memegangnya memegang lompatan berikutnya.', 'Pulau-pulau {s} dihubungkan jalur dangkal yang tidak ada di peta lama.', 'Di {s}, mundur berarti berenang.', 'Relai kecil di {c} menjadi satu-satunya atap utuh di gugus itu.'],
  'sabuk-tambang-athol': ['Vena Athol di bawah {s} masih berpendar pada malam hari.', 'Delerath menambang {s} tanpa penyangga; lubangnya menganga sampai ke {c}.', 'Setiap ton dari {s} menjadi cangkang baru bagi swarm.', 'Debu Athol di {s} mengacaukan optik murah.'],
  'pelabuhan-pemurnian': ['Cerobong {s} kembali berasap, kali ini untuk Delerath.', 'Derek di {s} memuat Athol murni ke wahana musuh tanpa henti.', 'Tangki {c} berisi cukup bahan untuk menghidupi satu armada amfibi.', '{s} adalah pintu laut bagi seluruh wilayah di belakangnya.'],
  reaktor: ['Inti daya {s} masih menyala, diurus oleh tangan yang salah.', 'Menara pendingin {s} menjadi sarang sensor musuh.', 'Jaringan daya dari {c} sampai cakrawala bergantung pada satu ruang kendali.', 'Dren-Kov menghitung {s} sebagai aset, bukan medan tempur.'],
  'benteng-bawah-tanah': ['Terowongan {s} digali Maxetar; kini Delerath hafal setiap tikungannya.', 'Di bawah {c} ada kubah yang dirancang tahan salvo orbit.', 'Pintu baja {s} tertutup dari dalam oleh pihak yang salah.', 'Peta zeni {s} sudah usang; ada lorong baru.'],
  'dataran-industri': ['Jalur rakit {s} memproduksi suku cadang drone siang malam.', 'Cerobong dan rel {s} memberi perlindungan sekaligus jebakan.', 'Gudang-gudang {c} berubah menjadi inkubator swarm.', 'Dataran {s} terbuka lebar, tanpa belas kasihan bagi yang ragu.'],
  pegunungan: ['Celah sempit menuju {s} hanya cukup untuk satu regu berjajar.', 'Antena musuh di puncak {s} melihat tiga lembah sekaligus.', 'Udara tipis di atas {c} memperpendek napas dan memperpanjang lintasan peluru.', 'Longsoran lama menutup separuh jalan ke {s}.'],
  'hutan-rawa': ['Kabut rawa {s} menelan jejak dalam hitungan menit.', 'Akar dan lumpur {s} memperlambat roda grav yang terlalu rendah.', 'Kanopi di atas {c} menyembunyikan lebih dari yang diperlihatkan sensor.', 'Suara di {s} memantul dari arah yang keliru.'],
  'gurun-garam': ['Di hamparan {s} tidak ada tempat berlindung selain yang dibawa sendiri.', 'Panas permukaan {s} menyamarkan jejak termal kedua pihak.', 'Pos pompa {c} adalah satu-satunya bayangan sejauh mata memandang.', 'Angin garam {s} menggerogoti sendi wahana.'],
};
const MISSION = {
  serbu: ['Rebut tujuh pos sampai benteng di {s}.', 'Dorong garis dari titik pendaratan menembus {s}, pos demi pos.', 'Bersihkan setiap pos Delerath antara pendaratan dan benteng {s}.'],
  bom: ['Pasang muatan pada dua sasaran di {s}, menjauh, lalu sapu sisanya.', 'Dua simpul {s} harus meledak sebelum serbuan terbuka dimulai.', 'Tanam bom berfuse di {s}; jangan menunggu untuk melihat hasilnya.'],
  infiltrasi: ['Masuk tanpa suara ke {s} dan matikan tiga pemancar pertahanan.', 'Sabotase jaringan {s} dahulu; dukungan udara menyusul.', 'Tiga pemancar melindungi {s}. Padamkan sebelum alarm menyatu.'],
  konvoi: ['Kawal konvoi menembus {s} sampai ke ujung utara.', 'Truk suplai untuk {s} hanya bergerak sejauh pos yang sudah direbut.', 'Jaga konvoi tetap utuh sepanjang jalan {s}.'],
  sandera: ['Warga {c} ditahan di tiga titik; tenggatnya tidak sama.', 'Selamatkan para teknisi {s} sebelum jam mereka habis.', 'Tiga kelompok dari {c} menunggu suar penyelamat.'],
  pemanduan: ['Pandu gunship ke tiga sasaran {s} dari jarak aman.', 'Kabut menutup {s}; mata di daratlah yang menuntun serangan udara.', 'Tandai tiga posisi di {s}, tahan pandangan sampai bom jatuh.'],
  ekstraksi: ['Kuasai {s}, lalu pertahankan titik jemput sampai dropship tiba.', 'Ambil {s} dan bawa pulang data serta penyintasnya.', 'Setelah {s} bersih, bertahanlah di landasan jemput.'],
  hvt: ['Komandan Delerath bersembunyi di {s}. Temukan dan jatuhkan.', 'Perburuan di {s}: tanpa komandannya, swarm kehilangan irama.', 'Daftar sasaran {s} berisi nama, bukan koordinat.'],
  bertahan: ['Serangan balik menuju {s}. Tahan garis, lalu balas.', 'Delerath ingin {s} kembali. Pertahankan posisi sampai gelombang habis.', 'Pasukan konsolidasi di {s} meminta bantuan segera.'],
};
const VOICE = {
  serbu: ['Daven Caldis: "Ambil {s} tanpa membayar dengan orang yang bisa kita selamatkan."', 'Milo Veren: "Saya sudah pesan kopi di benteng {s}. Jangan terlambat."', 'Veyra Solis: "Saya kenal medan {s}. Jangan percaya air yang tenang."'],
  bom: ['Bramwell Ordo: "Sumbu dua puluh lima detik. Untuk {s} itu lebih dari cukup kalau kalian tidak melamun."', 'Elowen Kest: "Tolong, jangan kenai pendingin utama {s}."', 'Vance Kor: "Kalau {s} harus hancur, hancurkan yang bisa saya bangun lagi."'],
  infiltrasi: ['Jorik Vane: "{s}. Tiga sasaran. Tanpa suara."', 'Zara Omen: "Saya mengawasi {s} dari punggung bukit. Jangan lari."', 'Kaelen Voss: "Begitu pemancar {s} mati, swarm mereka jadi tuli."'],
  konvoi: ['Orin Kel: "Muatan untuk {s} tidak bisa diganti. Sopirnya juga."', 'Dorian Falk: "Manifes {s} harus lengkap saat tiba. Saya akan menghitung."', 'Bastian Nul: "Jalan {s} sudah saya lewati sekali. Sekali."'],
  sandera: ['Seraphine Korr: "Orang-orang {c} belum tentu bisa berjalan. Siapkan tandu."', 'Kira Sol: "Saya menangkap suara dari {s}. Mereka masih hidup."', 'Hector Zal: "Orang {c} bukan angka. Keluarkan semuanya."'],
  pemanduan: ['Fiora Nalen: "Beri saya titik di {s}, sisanya urusan saya."', 'Sora Bellik: "Separuh sinyal di {s} umpan. Pastikan dengan mata."', 'Nadia Toren: "Koordinat {s} yang terlambat adalah koordinat yang salah."'],
  ekstraksi: ['Ronan Dax: "Dropship saya turun di {s} satu kali. Ada di sana."', 'Lyra Maren: "Koridor {s} saya jaga. Jangan buat saya menunggu."', 'Lina Var: "Jendela cuaca {s} sempit. Tepati jadwal."'],
  hvt: ['Jorik Vane: "Komandan di {s} tidak berpindah tanpa alasan. Kita beri alasan."', 'Zara Omen: "Satu peluang di {s}. Saya hanya perlu satu."', 'Talia Vex: "Saya melacak sinyal komando {s}. Ikuti yang paling sunyi."'],
  bertahan: ['Daven Caldis: "Tidak ada sektor yang saya korbankan demi grafik. {s} kita tahan."', 'Garrett Hoyle: "Pusat tidak mau mendengar {s} lepas."', 'Cassian Rell: "Orbit di atas {s} masih milik kita. Manfaatkan."'],
};
const OBSERVER = ['Peta {s} berubah warna lebih cepat daripada orang-orangnya pulih.', 'Di {c}, yang direbut bukan hanya tanah, tetapi alasan untuk kembali.', 'Statistik akan mencatat {s} sebagai satu sel. Penghuninya tidak.', 'Delerath mengukur {s} dengan hasil tambang; Maxetar dengan nama jalan.', 'Tidak ada yang membayangkan {s} akan penting sampai {s} hilang.', 'Perang planet diselesaikan satu {s} demi satu.'];
const WIN = ['{s} kembali ke tangan Maxetar.', 'Bendera Maxetar berdiri lagi di {s}.', '{s} bersih. Zeni mulai bekerja di {c}.', 'Laporan singkat masuk dari {s}: aman.'];
const WIN_TAIL = ['Caldis meminta daftar nama yang gugur sebelum daftar rampasan.', 'Seraphine Korr membuka pos medis baru sebelum asap habis.', 'Orin Kel sudah menghitung jalur kereta berikutnya.', 'Kaelen Voss mencatat swarm di sektor tetangga mulai tersendat.', 'Hoyle meminta foto untuk pusat. Permintaan itu diabaikan.'];
const LOSE = ['Serbuan di {s} patah.', 'Pasukan ditarik dari {s}.', '{s} masih milik Delerath.'];
const LOSE_TAIL = ['Caldis tidak mencari kambing hitam; ia mencari celah.', 'Ordo mulai menghitung ulang kebutuhan sebelum ditanya.', 'Hoyle sudah menyusun nota teguran.', 'Vex-Torm menambahkan satu halaman ke arsipnya.'];

const fill = (t, s) => cap(t.replaceAll('{s}', s.name).replaceAll('{c}', s.city));

/** Warna tak bertetangga (greedy) agar varian templat tidak berulang di sektor bersebelahan. */
const colorCache = new Map();
function colorOf(seed, id) {
  if (!colorCache.has(seed)) {
    const w = getWorld(seed);
    const col = new Int16Array(w.count).fill(-1);
    for (let s = 0; s < w.count; s++) {
      const taken = new Set(w.neighbors[s].map((t) => col[t]));
      let c = 0;
      while (taken.has(c)) c++;
      col[s] = c;
    }
    colorCache.set(seed, col);
  }
  return colorCache.get(seed)[id];
}
const variant = (seed, sector, slot, list) => list[(colorOf(seed, sector.id) + hashAll(seed, slot, sector.region)) % list.length];

export function sectorText(seed, id, mode = 'assault') {
  const world = getWorld(seed);
  const s = world.sectors[id];
  const pattern = pickPattern(s, mode);
  const key = keySectors(seed).get(id);
  const v = (slot, list) => variant(seed, s, slot, list);
  if (key && mode === 'assault') {
    const k = key.story;
    return { key: key.key, title: `${k.title} — ${s.name}`, brief: [...k.brief, fill(v('m', MISSION[pattern]), s)], observer: k.observer, win: k.win, lose: k.lose };
  }
  return {
    title: s.name,
    brief: [`${fill(v('o', OPENING[s.archetype]), s)} ${fill(v('m', MISSION[pattern]), s)}`, fill(v('v', VOICE[pattern]), s)],
    observer: fill(v('ob', OBSERVER), s),
    win: `${fill(v('w', WIN), s)} ${v('wt', WIN_TAIL)}`,
    lose: `${fill(v('l', LOSE), s)} ${v('lt', LOSE_TAIL)}`,
  };
}

/** Naskah untuk layar briefing/debrief FPS. `mapId` = sector:<n>[:def]. */
export function sectorStory(mapId, st) {
  const m = /^sector:(\d+)(:def)?$/.exec(mapId);
  if (!m) return null;
  const seed = st?.seed ?? BAL.masterSeed;
  const id = Number(m[1]);
  const mode = m[2] ? 'defense' : 'assault';
  const s = getWorld(seed).sectors[id];
  const t = sectorText(seed, id, mode);
  return {
    kicker: 'ATHAROL: PEMBEBASAN',
    chapter: `${s.region} · ${PATTERNS[pickPattern(s, mode)]}`,
    title: t.title,
    brief: t.brief,
    observer: t.observer,
    win: t.win,
    lose: t.lose,
    stages: { attack: `Tahap pertama di ${s.proper} selesai. Serbu sisa pos Delerath.`, extract: `Dropship menuju ${s.proper}. Tahan titik jemput.` },
  };
}

const PHASES = ['pengintaian', 'penembusan udara/orbit', 'pendaratan', 'konsolidasi'];
const n = (x) => Math.round(x ?? 0).toLocaleString('id-ID');
const OPNAME = { recon: 'Pengintaian', corridor: 'Pembukaan koridor', assault: 'Serbuan' };

/** Satu entri log kampanye -> kalimat. */
export function describeLog(st, e) {
  const w = getWorld(st.seed);
  const s = e.s != null ? w.sectors[e.s].name : '';
  switch (e.t) {
    case 'op_start': return `${OPNAME[e.op]} ke ${s} dimulai (${e.days} hari).`;
    case 'recon_ok': return `Jorik Vane: pengintaian ${s} berhasil, data sasaran diperbarui.`;
    case 'recon_fail': return `Tim intai di ${s} terdeteksi dan mundur.`;
    case 'corridor_ok': return `Lyra Maren membuka koridor di atas ${s}.`;
    case 'corridor_fail': return `Koridor ${s} gagal dibuka; ${n(e.lv)} wahana dan ${n(e.ls)} kapal hilang.`;
    case 'op_win': return `${e.fps ? 'Pertempuran langsung' : 'Operasi'} ${s}: ${e.outcome === 'berat' ? 'berhasil dengan kerugian berat' : 'berhasil penuh'}. Kerugian ${n(e.lp)} personel${e.ew ? '; Kaelen Voss melaporkan sinkronisasi swarm terputus' : ''}.`;
    case 'op_stall': return `Serbuan ${s} tertahan pada fase ${PHASES[e.phase]}. Kerugian ${n(e.lp)} personel.`;
    case 'op_rout': return `Gagal telak di ${s}, fase ${PHASES[e.phase]}. Kerugian ${n(e.lp)} personel.`;
    case 'op_cancel': return `Operasi ${s} dibatalkan; sektor sudah dikuasai.`;
    case 'denial': return `Dilema salvage/denial di ${s}: Delerath menghancurkan hasil tambang dan melambat. Athol yang diperoleh berkurang.`;
    case 'counter_warn': return `${e.trigger === 'athol' ? `Perebutan Athol di ${s} memicu serangan balik` : `Setelah kegagalan di sektor tetangga, Delerath menekan ${s} dengan serangan`} unit ${e.unit}. Perkiraan tiba hari operasi ${e.due}.`;
    case 'defense_won': return `${s} bertahan dari serangan ${e.unit}.`;
    case 'defense_lost': return `${s} jatuh kembali ke tangan unit ${e.unit}.`;
    case 'sector_lost': return `Delerath kembali menduduki ${s}.`;
    case 'relief': return `Tarek Halden: gelombang bantuan ke-${e.n} mendarat (${n(e.lp)} personel).`;
    case 'politics': return 'Garrett Hoyle menuntut kemenangan cepat: dua puluh hari tanpa sektor baru. Daven Caldis menolak mengorbankan pasukan demi statistik.';
    case 'surrender': return `${n(e.n)} sektor terisolasi di sekitar ${s} menyerah setelah terputus dari komando.`;
    case 'repair': return `Vance Kor memulihkan ${n(e.ls)} kapal dengan Athol.`;
    case 'hq_destroyed': return `Komando pusat Delerath di ${s} dihancurkan.`;
    case 'campaign_won': return 'PEMBEBASAN ATHAROL tercapai.';
    case 'campaign_lost': return 'Kampanye berakhir: pasukan inti atau kantong terakhir telah jatuh.';
    default: return e.t;
  }
}
