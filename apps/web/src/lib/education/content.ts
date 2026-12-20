/**
 * AUTO-GENERATED dari ebooks/support-resistance/src/content.json
 * Jangan edit manual. Jalankan: node ebooks/support-resistance/scripts/build.mjs
 */
export type EducationLesson = {
  id: string;
  title: string;
  summary: string;
  durationMinutes: number;
  level: 'pemula' | 'menengah' | 'lanjutan';
  body?: string;
  figure?: string | null;
  figureCaption?: string | null;
};

/** 13 bab E-BOOK Support & Resistance ( Bahasa Indonesia ). */
export const EDUCATION_LESSONS: EducationLesson[] = [
  {
    id: "support-resistance-01",
    title: "Bab 01 — Sebelum Ada Garis, Ada Harga",
    summary: "Sebelum bisa menggambar level, Anda perlu tahu apa yang sebenarnya sedang terjadi di chart.",
    durationMinutes: 7,
    level: 'pemula',
    body: "Bayangkan Anda berada di pasar tradisional. Ada orang yang menjual, ada yang membeli. Kalau banyak yang ingin membeli, harga naik. Kalau banyak yang ingin jual, harga turun. Harga tidak pernah bergerak sendiri — selalu ada dua pihak di belakangnya.\n\nChart hanyalah catatan dari tawar-menawar itu, baris demi baris. Setiap lilin (candlestick) menceritakan satu periode: 1 menit, 1 jam, atau 1 hari, tergantung timeframe yang Anda pilih.\n\nMEMBACA SATU LILIN\n\nBadan lilin menunjukkan rentang harga di mana sebagian besar kesepakatan terjadi. Sumbu di atas dan di bawah badan menunjukkan harga yang sempat disentuh, lalu ditolak. Sebuah sumbu bawah yang panjang berarti: harga pernah turun jauh, tapi pembeli langsung menyambutnya dan menaikkan harga lagi.\n\nIni penting. Nanti, saat kita menggambar support, yang kita cari justru kumpulan sumbu bawah seperti ini — bukan garis yang kita duga-duga.\n\nTIMEFRAME ITU SUDUT PANDANG\n\nHarga EUR/USD di 1.0800 di chart 5 menit dan di chart harian adalah harga yang sama. Yang berbeda adalah seberapa banyak cerita yang Anda lihat. Chart harian memperlihatkan keputusan yang bertahan berbulan-bulan; chart 5 menit memperlihatkan perebutan dalam beberapa jam. Keduanya benar, tapi tidak sama beratnya.\n\nCATATAN: Contoh chart dalam buku ini memakai data ilustrasi yang dibuat khusus supaya polanya mudah dilihat. Angkanya bukan harga pasar sekarang, dan bukan rekomendasi instrumen apa pun.\n\nSekarang kita siap masuk ke pertanyaan yang lebih sederhana: kenapa harga kadang berhenti di tempat yang sama?\n\nYANG PERLU DIINGAT\n• Harga naik-turun karena pembeli dan penjual berebut, bukan karena angka bergerak sendiri.\n• Badan lilin = kesepakatan mayoritas; sumbu = harga yang disentuh lalu ditolak.\n• Timeframe yang berbeda memberi sudut pandang berbeda atas harga yang sama.",
    figure: null,
    figureCaption: null,
  },
  {
    id: "support-resistance-02",
    title: "Bab 02 — Lantai dan Plafon Itu Apa?",
    summary: "Definisi paling sederhana yang akan Anda pakai sepanjang buku ini.",
    durationMinutes: 6,
    level: 'pemula',
    body: "Ketika harga turun, berhenti di suatu area, lalu naik lagi, area itu disebut support. Anggap saja lantai. Ketika harga naik, berhenti, lalu turun lagi, area itu disebut resistance. Anggap saja plafon.\n\n[GAMBAR] Gambar 2.1 — Harga bergerak di antara dua area: lantai di bawah, plafon di atas.\n\nIstilahnya sederhana, tapi ada satu hal yang sering membingungkan pemula: support dan resistance tidak selalu berada di angka yang sama persis. Harga bisa berhenti di 1.0800, lain kali di 1.0806, lain kali lagi di 1.0798. Ketiganya adalah lantai yang sama.\n\nKENAPA ANDA PERLU PEDULI\n\nSupport dan resistance memberi Anda tiga hal yang biasanya hilang pada trader pemula: tempat masuk, tempat keluar, dan tempat mengakui salah. Tanpa level, Anda menebak. Dengan level, Anda punya rencana.\n\nPerhatikan pula posisinya. Support selalu berada di bawah harga saat Anda melihatnya, resistance di atas. Kalau harga sudah naik melewati resistan, level itu berubah peran — kita akan membahasnya di bab 6.\n\nJANGAN: Support bukan jaminan harga akan memantul. Support hanya tempat di mana pembeli pernah menang. Kalau mereka kalah, harga tembus — dan itu juga informasi.\n\nSatu lagi yang sering terlewat: makin lama waktu yang dilalui suatu level, makin banyak trader yang melihatnya. Level di chart mingguan biasanya lebih berbobot daripada level yang hanya muncul di chart 5 menit.\n\nYANG PERLU DIINGAT\n• Support = area di bawah harga tempat penurunan pernah berhenti.\n• Resistance = area di atas harga tempat kenaikan pernah berhenti.\n• Keduanya bukan titik presisi, melainkan area tempat keputusan diambil.",
    figure: "01-lantai-plafon.png",
    figureCaption: "Gambar 2.1 — Harga bergerak di antara dua area: lantai di bawah, plafon di atas.",
  },
  {
    id: "support-resistance-03",
    title: "Bab 03 — Kenapa Harga Ingat Tempat Itu?",
    summary: "Level ini bukan sihir. Ia lahir dari kebiasaan orang.",
    durationMinutes: 8,
    level: 'pemula',
    body: "Bayangkan Anda membeli EUR/USD di 1.0815. Harga naik ke 1.0900. Anda senang. Beberapa hari kemudian harga turun lagi ke 1.0815. Apa yang Anda lakukan? Kebanyakan orang berkata: kalau kembali ke 1.0815, saya beli lagi.\n\nAda juga orang yang dulu ragu dan tidak jadi membeli di 1.0815. Mereka menyesal. Sekarang mereka memasang order di harga itu. Ada pula trader yang posisinya rugi dan ingin keluar tanpa rugi — mereka juga menunggu harga kembali ke angka yang sama.\n\nSemua keinginan itu berkumpul di satu area. Kumpulan itulah yang kita lihat sebagai support. Bukan karena angkanya keramat, tapi karena banyak orang mengambil keputusan yang sama di angka itu.\n\n[GAMBAR] Gambar 3.1 — Empat kali harga turun ke 1.0815 dan empat kali pembeli masuk.\n\nTIGA SUMBER MEMORI HARGA\n\n• Trader yang sudah untung ingin menambah posisi di harga yang dulu menguntungkan.\n• Trader yang ketinggalan ingin masuk di harga yang dulu mereka lewatkan.\n• Trader yang terperangkap ingin keluar dengan rugi kecil, atau tanpa rugi sama sekali.\n\n“Support adalah jejak keputusan orang banyak yang masih diingat pasar.”\n\nMakin sering harga kembali ke area itu dan ditolak, makin banyak orang yang percaya. Keyakinan mereka menghasilkan order mereka sendiri — dan dengan begitu level itu menguat. Itulah sebabnya support sering disebut self-fulfilling: ia bekerja karena banyak orang percaya ia bekerja.\n\nTAPI INGAT: Kepercayaan bisa habis. Setelah berulang kali dipakai, antrean pembeli di lantai itu bisa tersedot. Itu sebabnya level bisa tembus. Kita bahas di bab 5.\n\nYANG PERLU DIINGAT\n• Level lahir dari order banyak orang di harga yang sama, bukan dari angka keramat.\n• Tiga kelompok pembeli: yang untung, yang ketinggalan, dan yang ingin break-even.\n• Makin banyak reaksi, makin kuat keyakinan — sampai suatu hari kehabisan.",
    figure: "02-jejak-keputusan.png",
    figureCaption: "Gambar 3.1 — Empat kali harga turun ke 1.0815 dan empat kali pembeli masuk.",
  },
  {
    id: "support-resistance-04",
    title: "Bab 04 — Zona, Bukan Garis",
    summary: "Satu garis presisi hampir selalu membuat Anda salah lebih dulu.",
    durationMinutes: 9,
    level: 'pemula',
    body: "Pemula suka menggambar garis tepat di satu harga, misalnya 1.0810. Lalu harga turun ke 1.0806 dan ia berkata: support sudah tembus. Padahal harga cuma turun empat pip lebih dalam dari biasanya, lalu naik lagi. Ia keluar tepat sebelum harga naik.\n\nMasalahnya bukan strateginya. Masalahnya adalah ia memperlakukan pasar seperti mesin yang berhenti tepat di satu titik. Padahal pasar adalah sekumpulan manusia dengan order yang tersebar di sekitar harga itu.\n\nCARA MENGGAMBAR ZONA\n\n[GAMBAR] Gambar 4.1 — Garis tunggal terlalu presisi; zona menampung semua sumbu yang bereaksi.\n\n1. Lihat dulu chart harian atau 4 jam. Zoom out sebelum menggambar apa pun.\n2. Cari tempat di mana harga berhenti turun atau berhenti naik, minimal dua kali.\n3. Ambil semua sumbu dari reaksi itu, lalu buat kotak yang mencakup semuanya.\n4. Beri nama: support kalau di bawah harga, resistance kalau di atas harga.\n\nLebar zona tergantung instrumen. Pada EUR/USD, zona 15–25 pip sudah masuk akal. Pada emas, bisa sampai ratusan poin. Jangan memaksakan angka tetap — lihat seberapa jauh harga biasanya bergerak dalam satu lilin.\n\nCATATAN: Garis tunggal hanya cocok kalau reaksinya benar-benar rapat, misalnya berhenti di 1.1000, 1.1001, 1.0999. Itu jarang terjadi. Kalau ragu, pakai zona.\n\nAda manfaat praktis dari zona: Anda tidak akan terburu-buru menyimpulkan tembus. Sumbu yang menusuk ke dalam zona masih dianggap uji (test). Yang disebut break adalah lilin ditutup di luar zona — bukan sekadar menyentuhnya.\n\nYANG PERLU DIINGAT\n• Gambar zona dari kumpulan sumbu, bukan dari satu angka.\n• Sumbu yang masuk zona = uji; penutupan di luar zona = tembusan.\n• Lebar zona mengikuti volatilitas instrumen, bukan angka mati.",
    figure: "03-zona-vs-garis.png",
    figureCaption: "Gambar 4.1 — Garis tunggal terlalu presisi; zona menampung semua sumbu yang bereaksi.",
  },
  {
    id: "support-resistance-05",
    title: "Bab 05 — Level Kuat, Level Lemah",
    summary: "Tidak semua lantai sama kuatnya. Ini cara menilainya.",
    durationMinutes: 8,
    level: 'pemula',
    body: "Perhatikan chart di bawah. Di 1.0820 harga berhenti lima kali, dan hampir setiap kali ada sumbu bawah yang panjang — tanda pembeli masuk dengan agresif. Di 1.0880 harga hanya berhenti sekali, lalu lewat begitu saja. Mana yang lebih Anda percaya?\n\nJawabannya jelas. Tapi di chart nyata, tidak selalu semudah itu. Karena itu kita perlu kriteria.\n\n[GAMBAR] Gambar 5.1 — Lima rejection di 1.0820 melawan satu sentuhan lemah di 1.0880.\n\n• Jumlah sentuhan — dua kali membuat kandidat, tiga kali atau lebih menguatkan.\n• Kualitas reaksi — sumbu panjang dan lilin penolak lebih berarti daripada jeda kecil.\n• Jarak antar sentuhan — tiga reaksi dalam seminggu lebih lemah daripada tiga reaksi dalam tiga bulan.\n• Timeframe — level yang terlihat di chart harian lebih berbobot daripada yang hanya ada di chart 15 menit.\n• Volume atau aktivitas — area dengan banyak transaksi cenderung lebih diingat pasar.\n\nJEBAKAN JUMLAH SENTUHAN\n\nIndikator otomatis sering menampilkan angka sentuhan. Angka 9 bisa berarti harga sembilan kali ditolak — atau bisa juga berarti harga sekali ditolak, lalu tembus, lalu bolak-balik di sekitar level itu. Keduanya tampil sebagai 9.\n\nJadi bedakan dua hal: rejection, ketika harga masuk zona lalu ditutup kembali ke sisi semula; dan close-through, ketika harga ditutup di luar zona. Yang pertama menambah kepercayaan. Yang kedua menggerusnya.\n\nPETUNJUK: Satu penolakan tajam dari chart harian sering lebih berarti daripada lima kali jeda kecil di chart 5 menit. Kualitas mengalahkan kuantitas.\n\nSentuhan | 3 atau lebih, terpisah waktu | 1–2, berdekatan\nReaksi | Sumbu panjang, lilin penolak jelas | Badan kecil, ragu-ragu\nTimeframe | Terlihat di harian/mingguan | Hanya di timeframe kecil\nSesudah tembus | Cepat jadi level baru | Ditinggalkan begitu saja\n\nYANG PERLU DIINGAT\n• Nilai level dari jumlah sentuhan, kualitas reaksi, jarak waktu, dan timeframe.\n• Rejection menguatkan level; close-through melemahkannya.\n• Tiga sentuhan yang tersebar lebih baik daripada tiga sentuhan dalam satu hari.",
    figure: "04-kuat-vs-lemah.png",
    figureCaption: "Gambar 5.1 — Lima rejection di 1.0820 melawan satu sentuhan lemah di 1.0880.",
  },
  {
    id: "support-resistance-06",
    title: "Bab 06 — Saat Lantai Jadi Plafon",
    summary: "Level yang tembus tidak hilang. Ia berubah peran.",
    durationMinutes: 7,
    level: 'pemula',
    body: "Ini salah satu ide paling berguna dalam analisis harga, dan juga yang paling sering terlewat pemula.\n\nMisalnya ada resistance di 1.0940. Harga menembusnya dan naik ke 1.1000. Beberapa hari kemudian harga turun lagi ke 1.0940. Sekarang apa yang terjadi?\n\nTrader yang membeli di 1.0940 dan sempat melihat posisinya rugi ingin keluar saat harga kembali ke modal mereka. Trader yang dulu menjual di 1.0940 dan melihat harga naik ingin menjual lagi di situ. Tekanan jual berkumpul. Resistance lama menjadi support baru.\n\n[GAMBAR] Gambar 6.1 — Resistance lama jadi support; support lama jadi resistance setelah ditembus.\n\nATURAN SEDERHANANYA\n\n• Support yang ditembus cenderung menjadi resistance saat harga kembali naik.\n• Resistance yang ditembus cenderung menjadi support saat harga kembali turun.\n\nOrang menyebutnya role reversal, flip, atau pembalikan peran. Namanya berbeda-beda, idenya sama: level itu menyimpan memori, dan memori itu berubah arah setelah harga lewat.\n\nKATA KUNCINYA: Cenderung. Ini bukan hukum. Kalau harga kembali ke level lama dan langsung menembus lagi tanpa reaksi, berarti level itu sudah tidak relevan. Jangan memaksanya tetap menjadi support.\n\nManfaat praktisnya: setelah breakout, Anda tidak perlu panik mencari level baru. Level lama adalah tempat pertama yang harus Anda awasi. Di situ biasanya terjadi retest — harga menyentuh level yang baru saja ia tembus sebelum melanjutkan perjalanan.\n\nYANG PERLU DIINGAT\n• Support tembus → resistance; resistance tembus → support.\n• Level lama tetap relevan setelah ditembus, hanya perannya yang berubah.\n• Kalau tidak ada reaksi sama sekali, level itu sudah habis gunanya.",
    figure: "05-role-reversal.png",
    figureCaption: "Gambar 6.1 — Resistance lama jadi support; support lama jadi resistance setelah ditembus.",
  },
  {
    id: "support-resistance-07",
    title: "Bab 07 — Cara Pertama: Memantul (Bounce)",
    summary: "Strategi paling ramah pemula: menunggu pembeli membuktikan diri.",
    durationMinutes: 9,
    level: 'pemula',
    body: "Di bab sebelumnya kita sudah tahu di mana lantainya. Sekarang pertanyaannya: kapan masuk?\n\nCara paling sabar adalah bounce. Artinya, Anda tidak membeli karena harga terasa sudah turun cukup jauh. Anda membeli setelah harga menyentuh support dan lilin ditutup naik dari zona itu.\n\nRENCANA SATU TRADE\n\n[GAMBAR] Gambar 7.1 — Entry setelah lilin hijau ditutup dari zona support; stop di luar zona.\n\n1. Tunggu harga masuk ke zona support.\n2. Tunggu satu lilin hijau yang ditutup di atas batas atas zona.\n3. Entry dekat penutupan lilin itu, bukan saat harga masih jatuh.\n4. Pasang stop sedikit di bawah zona — bukan tepat di garis.\n5. Target pertama: resistance terdekat berikutnya.\n\nPerhatikan posisi stop di chart. Stop tidak diletakkan di tengah zona karena harga sering menyedot stop trader sebelum naik. Stop diletakkan di luar zona supaya uji wajar tidak langsung mengeluarkan Anda.\n\nSebelum masuk, hitung dulu. Kalau stop 25 pip dan target 75 pip, Anda mempertaruhkan 1 untuk berpotensi 3. Itu disebut risk-to-reward. Bukan jaminan menang, tapi kalau Anda terus mencari trade seperti ini, beberapa kali salah masih bisa ditutup oleh satu kali benar.\n\n“Masuk karena ada bukti, bukan karena harga terasa murah.”\n\nJANGAN: Membeli setiap kali harga menyentuh support. Kalau support sudah diuji berkali-kali dan pantulannya makin kecil, itu tanda lantai mulai lelah — bukan tanda untuk menambah posisi.\n\nYANG PERLU DIINGAT\n• Bounce = masuk setelah penutupan lilin, bukan saat harga masih jatuh.\n• Stop diletakkan di luar zona, bukan di tengahnya.\n• Ukur risk-to-reward sebelum masuk, bukan setelahnya.",
    figure: "06-bounce.png",
    figureCaption: "Gambar 7.1 — Entry setelah lilin hijau ditutup dari zona support; stop di luar zona.",
  },
  {
    id: "support-resistance-08",
    title: "Bab 08 — Cara Kedua: Menembus (Breakout)",
    summary: "Masuk saat harga keluar dari kotak, bukan saat masih di dalamnya.",
    durationMinutes: 8,
    level: 'pemula',
    body: "Ada kalanya harga tidak memantul. Ia menembus resistance dan terus naik. Ini disebut breakout.\n\nGodaan pemula: membeli di resistance karena bentar lagi tembus. Itu bukan breakout, itu spekulasi. Breakout baru terjadi setelah lilin ditutup di atas zona.\n\nYANG PERLU ANDA LIHAT\n\n[GAMBAR] Gambar 8.1 — Penutupan di atas resistance; stop dikembalikan ke dalam zona.\n\n• Penutupan lilin berada di luar zona, bukan hanya sumbunya.\n• Lilin penembus punya badan yang jelas, bukan doji kecil.\n• Kalau bisa, ada gerak lanjutan setelahnya — bukan langsung balik lagi.\n\nSetelah masuk, stop diletakkan kembali ke dalam zona yang baru saja ditembus. Logikanya sederhana: kalau harga kembali masuk ke zona itu, penembusan tadi gagal. Anda keluar dengan rugi kecil.\n\nFAKEOUT: Breakout palsu itu nyata. Harga bisa menembus, menggoda Anda masuk, lalu berbalik. Itu sebabnya stop wajib ada — bukan opsional, bukan nanti dipasang.\n\nCATATAN: Strategi ini lebih agresif daripada bounce. Tidak apa-apa kalau Anda memilih bounce dulu sampai nyaman membaca chart. Tidak ada keharusan untuk langsung mencoba semuanya.\n\nSatu kebiasaan yang membantu: setelah breakout, jangan langsung mencari peluang berikutnya. Biarkan harga bergerak. Sering kali entry terbaik justru muncul saat ia kembali ke level yang baru saja ditembus — itulah retest, bab berikutnya.\n\nYANG PERLU DIINGAT\n• Breakout baru sah setelah penutupan lilin di luar zona.\n• Stop dikembalikan ke dalam zona yang ditembus.\n• Breakout palsu umum terjadi — stop bukan pilihan tambahan.",
    figure: "07-breakout.png",
    figureCaption: "Gambar 8.1 — Penutupan di atas resistance; stop dikembalikan ke dalam zona.",
  },
  {
    id: "support-resistance-09",
    title: "Bab 09 — Cara Ketiga: Kembali Menguji (Retest)",
    summary: "Tempat yang paling sering memberi entry rapi setelah breakout.",
    durationMinutes: 7,
    level: 'pemula',
    body: "Setelah harga menembus resistance, ia sering kembali ke level lama. Ini bukan kebetulan. Saat harga naik, trader yang tidak sempat masuk menunggu harga turun dulu. Saat harga kembali, mereka membeli.\n\nBersama trader lama yang sekarang menjadikan level itu support, munculah reaksi. Dua kelompok dengan alasan berbeda, di tempat yang sama.\n\nRANGKAIANNYA\n\n[GAMBAR] Gambar 9.1 — Old resistance yang sudah tembus kembali disentuh, lalu berfungsi sebagai support.\n\n1. Level ditembus dengan penutupan yang jelas.\n2. Harga naik beberapa lilin.\n3. Harga turun lagi ke level lama.\n4. Muncul penolakan: sumbu bawah, lalu lilin hijau.\n5. Entry di sini, stop di bawah level.\n\nRetest terasa lebih tenang daripada mengejar breakout. Anda sudah tahu levelnya, sudah tahu arahnya, dan tinggal menunggu harga datang ke tempat yang Anda inginkan.\n\nJANGAN: Kalau harga kembali ke level lama lalu tembus ke bawah tanpa reaksi, itu bukan retest — itu kegagalan breakout. Jangan membeli karena level itu dulu pernah jadi resistance.\n\nDi sini mulai terlihat bahwa support-resistance bukan sekadar garis. Ia adalah cerita tentang siapa yang menang pada setiap pertemuan harga dengan level itu.\n\nYANG PERLU DIINGAT\n• Retest = harga kembali ke level yang baru saja ditembus, lalu bereaksi.\n• Entry lebih rapi karena arah sudah jelas sebelum Anda masuk.\n• Tanpa reaksi, itu bukan retest melainkan kegagalan breakout.",
    figure: "08-retest.png",
    figureCaption: "Gambar 9.1 — Old resistance yang sudah tembus kembali disentuh, lalu berfungsi sebagai support.",
  },
  {
    id: "support-resistance-10",
    title: "Bab 10 — Support yang Bergerak: Trendline",
    summary: "Tidak semua lantai mendatar. Ada yang naik bersama tren.",
    durationMinutes: 8,
    level: 'pemula',
    body: "Selama ini kita menggambar garis horizontal. Tapi dalam tren yang jelas, harga sering membuat higher low — titik terendah yang makin tinggi. Hubungkan titik-titik itu, dan Anda mendapat trendline yang berfungsi sebagai support yang bergerak.\n\nDi tren turun, kebalikannya: lower high, garis miring ke bawah yang menjadi resistance.\n\nSYARAT TRENDLINE YANG VALID\n\n[GAMBAR] Gambar 10.1 — Higher low membentuk trendline yang menjadi support dinamis.\n\n• Minimal dua titik untuk menggambar, tiga titik untuk mengonfirmasi.\n• Garis menyentuh sumbu, bukan memotong badan lilin.\n• Makin sering dihormati, makin berarti garis itu.\n• Kalau ditembus dengan penutupan yang jelas, tren bisa berubah.\n\nTrendline berguna karena memberi entry lebih awal dalam tren. Alih-alih menunggu harga turun ke support horizontal yang jauh, Anda masuk dekat garis miring yang naik bersama harga.\n\nBEDAKAN: Garis horizontal berasal dari harga lama. Garis miring berasal dari ritme tren. Keduanya adalah support — mana yang dipakai tergantung apakah harga sedang sideways atau sedang tren.\n\nJangan memaksa trendline agar cocok dengan chart. Kalau Anda harus menggeser titiknya beberapa kali supaya garisnya 'kena', kemungkinan besar garis itu tidak ada artinya.\n\nYANG PERLU DIINGAT\n• Higher low → trendline support; lower high → trendline resistance.\n• Dua titik menggambar, tiga titik mengonfirmasi.\n• Trendline yang dipaksakan tidak lebih berguna daripada garis acak.",
    figure: "09-trendline.png",
    figureCaption: "Gambar 10.1 — Higher low membentuk trendline yang menjadi support dinamis.",
  },
  {
    id: "support-resistance-11",
    title: "Bab 11 — Ketika Beberapa Alasan Bertemu",
    summary: "Dua alasan di satu tempat lebih kuat daripada satu alasan di dua tempat.",
    durationMinutes: 8,
    level: 'pemula',
    body: "Bayangkan harga mendekati 1.1000. Di angka itu ada tiga hal sekaligus: angka bulat yang banyak dipasang order, level resistance lama, dan garis Fibonacci 50%. Tiga alasan independen menunjuk ke tempat yang sama. Inilah yang disebut confluence.\n\nTIGA SUMBER YANG SERING DIPAKAI\n\n• Angka bulat / psychological level — 1.1000, 100.00, 2000. Orang menyukai angka rapi, sehingga order ikut menumpuk di sana.\n• Moving average — misalnya MA200 di chart harian. Saat tren naik, MA sering menjadi support; saat tren turun, menjadi resistance.\n• Fibonacci retracement — 38.2%, 50%, 61.8% dari sebuah ayunan harga. Bukan sihir, tapi cukup banyak trader melihatnya sampai order mereka terkumpul.\n\n[GAMBAR] Gambar 11.1 — Angka bulat 1.1000, old high, dan fibo 50% bertemu di satu area.\n\nConfluence bukan jaminan. Ia hanya menaikkan kemungkinan bahwa akan ada reaksi di area itu. Tetap tunggu lilin konfirmasi. Tetap pasang stop.\n\nJANGAN: Mengumpulkan terlalu banyak alasan sampai chart penuh garis. Dua atau tiga alasan yang jelas jauh lebih baik daripada sepuluh alasan yang dipaksakan.\n\nCara paling sederhana memakai confluence: gambar dulu level horizontal dari harga lama. Setelah itu, lihat apakah ada alasan lain yang kebetulan berada di area yang sama. Kalau ada, catat. Kalau tidak, level itu tetap bisa dipakai — cuma tidak lebih istimewa.\n\nYANG PERLU DIINGAT\n• Confluence = beberapa alasan independen yang bertemu di satu area.\n• Angka bulat, moving average, dan Fibonacci adalah sumber yang umum.\n• Tetap butuh konfirmasi dan stop, walaupun konfluensinya terlihat kuat.",
    figure: "10-confluence.png",
    figureCaption: "Gambar 11.1 — Angka bulat 1.1000, old high, dan fibo 50% bertemu di satu area.",
  },
  {
    id: "support-resistance-12",
    title: "Bab 12 — Kesilapan Pemula dan Cara Berlatih",
    summary: "Kebiasaan kecil yang diam-diam membuat level jadi tidak berguna.",
    durationMinutes: 10,
    level: 'pemula',
    body: "Hampir semua trader pemula melalui fase yang sama: chart penuh garis. Beberapa horisontal, beberapa miring, warna-warni. Terlihat serius, tapi justru membuat keputusan makin lambat.\n\n[GAMBAR] Gambar 12.1 — Terlalu banyak garis: kalau semuanya level, tidak ada yang benar-benar level.\n\n• Terlalu banyak garis. Kalau semuanya level, tidak ada yang benar-benar level.\n• Terlalu presisi. Menggambar di satu angka, lalu mengira tembus hanya karena wick lewat.\n• Hanya melihat chart kecil. Level 5 menit tidak seberat level harian.\n• Membeli support tanpa bukti. Menyentuh support bukan sinyal masuk.\n• Stop di tengah zona. Harga sering menyedotnya dulu sebelum bereaksi.\n• Mengejar breakout. Masuk setelah lilin sudah terlalu panjang.\n• Tanpa target. Tidak tahu mau keluar di mana, akhirnya panik.\n• Menggeser level. Mengubah level setelah harga bergerak supaya terlihat benar.\n\nCARA BERLATIH YANG BENAR\n\n1. Pilih satu instrumen dan satu timeframe. Jangan berpindah-pindah.\n2. Tandai maksimal tiga level sebelum harga bergerak.\n3. Ambil screenshot chart pada kondisi awal.\n4. Catat di jurnal: level apa, rencana apa, dan kenapa.\n5. Lihat hasilnya. Tulis apakah level bekerja atau tidak.\n6. Ulangi sampai 50 kali sebelum menambah strategi baru.\n\nKunci kemajuan bukan menemukan rumus yang lebih rumit, melainkan konsistensi mencatat. Trader yang rapi catatannya biasanya lebih cepat berkembang daripada trader yang pintar tapi tidak menyimpan jejak.\n\nHUBUNGKAN: Di LE JURNAL TRADING tersedia empat kategori screenshot: sebelum trade, konfirmasi entry, saat trade, dan hasil. Pakai semua empat untuk membangun kebiasaan di atas.\n\nYANG PERLU DIINGAT\n• Tiga level yang jelas lebih berguna daripada dua belas level yang penuh.\n• Jangan menggeser level setelah harga bergerak.\n• Latihan yang terukur: satu instrumen, tiga level, 50 kali pengulangan.",
    figure: "11-spaghetti.png",
    figureCaption: "Gambar 12.1 — Terlalu banyak garis: kalau semuanya level, tidak ada yang benar-benar level.",
  },
  {
    id: "support-resistance-13",
    title: "Bab 13 — Dari Buku ke Jurnal Trading",
    summary: "Cara memakai e-book ini di dalam LE JURNAL TRADING.",
    durationMinutes: 6,
    level: 'pemula',
    body: "Materi ini sengaja dipotong per bab supaya bisa dibaca satu bab per hari. Cara paling efektif memakainya bukan dibaca sekali habis, melainkan dipraktikkan sedikit demi sedikit.\n\nALUR YANG DISARANKAN\n\n1. Buka menu E-BOOK di sidebar aplikasi, atau halaman Edukasi.\n2. Baca satu bab. Tandai satu ide yang bisa Anda pakai hari ini.\n3. Buka chart Anda dan gambar satu level saja sesuai bab itu.\n4. Ambil screenshot, lalu simpan lewat TradingView → Manual Journal.\n5. Isi kolom Analysis dengan kalimat sederhana, misalnya: support 1.0810, entry setelah lilin hijau, stop 1.0790.\n6. Tutup trade, isi hasilnya, lalu evaluasi apakah levelnya bekerja.\n\nKENAPA PENCATATAN PENTING\n\nAI Coach di LE JURNAL TRADING hanya menganalisis catatan transaksi Anda sendiri. Ia tidak membaca materi edukasi, tidak melihat chart Anda, dan tidak memberi sinyal. Kalau catatan Anda kosong, tidak ada yang bisa dianalisis.\n\nDengan demikian, support-resistance yang Anda tulis dengan rapi menjadi bahan bakar analisis itu. Level yang Anda gambar hari ini, keputusan yang Anda ambil, dan hasilnya — semuanya masuk ke jurnal, lalu bisa dievaluasi bersama.\n\nINGAT: Alert TradingView adalah sinyal, bukan transaksi. Level di chart juga bukan order broker. Yang membuka dan menutup posisi tetap Anda.\n\nVersi PDF dari buku ini bisa diunduh dari halaman E-BOOK untuk dibaca offline atau dibagikan. Di dalamnya ada semua chart contoh dan daftar sumber yang dipakai.\n\nYANG PERLU DIINGAT\n• Satu bab per hari, satu level per chart — bukan sekali baca habis.\n• Catatan Anda adalah sumber data bagi AI Coach, bukan materi edukasi.\n• Sinyal dan level bukan transaksi; keputusan tetap di tangan Anda.",
    figure: null,
    figureCaption: null,
  },
];

/** True hanya ketika benar-benar ada materi aktif yang bisa ditampilkan. */
export function hasLessons(): boolean {
  return EDUCATION_LESSONS.length > 0;
}
