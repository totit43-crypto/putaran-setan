// ====== KONFIGURASI TOKO (UBAH DI SINI) ======// ====== URL API GOOGLE SHEETS (TEMPEL LINK /exec DI SINI) ======
const SHEET_API_URL = "https://script.google.com/macros/s/AKfycbzq5hEbsQ-vy8eDCXmvrySZzA2hDI9mY15QVzEpmnH6MBiebzwg2VK_ai57z2MCXlAk/exec";
const STORE_NAME = "PUTARAN SETAN";
const WA_NUMBER = "6285694619294"; // Format 628xxx tanpa tanda + atau spasi

// ====== KONFIGURASI COUNTDOWN WEEKLY DROP ======
// Zona WIB = +07:00. Jika targetISO sudah lewat & autoNextFriday: true,
// timer otomatis mengarah ke Jumat berikutnya jam fridayHour WIB.
const DROP_CONFIG = {
  title: "ISSUE 05 / WEEKLY DROP",
  subtitle: "Workwear, Hoodie 90s & Heavy Fleece — Jumat 20.00 WIB",
  targetISO: "2027-01-01T20:00:00+07:00",
  autoNextFriday: true,
  fridayHour: 20
};

// ====== DAFTAR PRODUK ======
// status:
// - "available" -> stok ready, masuk katalog utama, Bag & AI Fit
// - "sold"      -> otomatis pindah ke tab Archive Sold dengan stempel SOLD OUT
// - "upcoming"  -> sneak peek blur + tombol Ingatkan Via WA
//
// images:
// - Kosong ([]) -> otomatis dibuatkan 3 slide SVG (Depan, Label, Ukuran)
// - Isi foto asli dari folder img/:
//   images: [
//     { src: "img/carhartt-depan.jpg", label: "Depan" },
//     { src: "img/carhartt-tag.jpg", label: "Tag" },
//     { src: "img/carhartt-minus.jpg", label: "Minus" }
//   ]
const PRODUCTS = [
  {
    id: "ps-001",
    lot: "LOT #001",
    status: "available",
    brand: "Carhartt",
    era: "90s USA",
    name: "Detroit Blanket-Lined Jacket J01",
    category: "outerwear",
    price: 850000,
    size: "L",
    p2p: 62,
    len: 67,
    dims: "62 × 67 cm",
    condition: "9 / 10",
    material: "12oz Duck Canvas",
    badge: "GRAIL",
    badgeColor: "red",
    type: "jacket",
    color: "#222426",
    accent: "#6e4e35",
    defectLevel: "Vintage Fade",
    defectLog: [
      "Fading tipis merata di lipatan siku & kerah (patina natural duck canvas).",
      "Zipper YKK kuningan lancar, lining blanket dalam bersih.",
      "Tidak ada sobek atau lubang."
    ],
    images: [],
    desc: "Siluet workwear ikonik Amerika dengan kerah corduroy coklat utuh. Cocok dipakai layering di atas hoodie maupun kaos boxy."
  },
  {
    id: "ps-002",
    lot: "LOT #002",
    status: "available",
    brand: "Champion",
    era: "90s",
    name: "Reverse Weave Heavy Crewneck",
    category: "tops",
    price: 420000,
    size: "XL",
    p2p: 64,
    len: 71,
    dims: "64 × 71 cm",
    condition: "9.2 / 10",
    material: "90% Cotton Heavyweight",
    badge: "CLEAN",
    badgeColor: "navy",
    type: "crewneck",
    color: "#b8b9b5",
    accent: "#1d2d44",
    defectLevel: "Mulus",
    defectLog: [
      "Tidak ada noda kuning di ketiak maupun kerah.",
      "Panel rib samping & manset tangan masih sangat kencang."
    ],
    images: [],
    desc: "Potongan boxy khas Reverse Weave warna heather grey yang gampang dipadukan dengan denim atau chinos."
  },
  {
    id: "ps-003",
    lot: "LOT #003",
    status: "available",
    brand: "Levi's",
    era: "Early 00s",
    name: "501 Original Straight Denim",
    category: "bottoms",
    price: 580000,
    size: "W32 L30",
    waist: 82,
    len: 102,
    dims: "LP 82 × P 102 cm",
    condition: "8.8 / 10",
    material: "100% Cotton Denim",
    badge: "CLASSIC",
    badgeColor: "",
    type: "denim",
    color: "#4d6b8a",
    accent: "#2d435a",
    defectLevel: "Minor",
    defectLog: [
      "Whisker & fade lutut natural tipis.",
      "Benang ujung hem belakang sedikit friksi (tidak sobek / masih aman)."
    ],
    images: [],
    desc: "Straight fit ikonik dengan button fly utuh semua dan kain denim medium wash yang jatuh nyaman."
  },
  {
    id: "ps-004",
    lot: "LOT #004",
    status: "available",
    brand: "State Archive",
    era: "90s US",
    name: "Collegiate Wool Varsity Jacket",
    category: "outerwear",
    price: 690000,
    size: "M",
    p2p: 58,
    len: 65,
    dims: "58 × 65 cm",
    condition: "9 / 10",
    material: "Wool Body / Faux Leather",
    badge: "1 OF 1",
    badgeColor: "red",
    type: "varsity",
    color: "#1d2d44",
    accent: "#efeae0",
    defectLevel: "Minor",
    defectLog: [
      "Bulu wool aman dari gigitan ngengat / lubang.",
      "Crease halus tipis di lengan faux leather (wajar pemakaian)."
    ],
    images: [],
    desc: "Varsity kampus klasik paduan navy dan cream. Snap button rapat semua dengan patch dada tebal."
  },
  {
    id: "ps-005",
    lot: "LOT #005",
    status: "available",
    brand: "Dickies",
    era: "Modern Vintage",
    name: "874 Original Work Pants",
    category: "bottoms",
    price: 310000,
    size: "W34 L31",
    waist: 86,
    len: 104,
    dims: "LP 86 × P 104 cm",
    condition: "9.5 / 10",
    material: "Twill Poly-Cotton",
    badge: "MINT",
    badgeColor: "navy",
    type: "pants",
    color: "#b79c78",
    accent: "#8c7250",
    defectLevel: "Mulus",
    defectLog: [
      "Hampir seperti baru, warna khaki pekat tanpa luntur.",
      "Lipatan tengah (center crease) masih tajam, hook pengait aman."
    ],
    images: [],
    desc: "Bahan twill kaku khas 874. Enak dipasangkan bareng loafers kulit maupun sneakers kanvas."
  },
  {
    id: "ps-006",
    lot: "LOT #006",
    status: "available",
    brand: "Ralph Lauren",
    era: "00s",
    name: "Oxford Button-Down Striped Shirt",
    category: "tops",
    price: 340000,
    size: "L",
    p2p: 60,
    len: 77,
    dims: "60 × 77 cm",
    condition: "9.5 / 10",
    material: "100% Oxford Cotton",
    badge: "CLEAN",
    badgeColor: "navy",
    type: "shirt",
    color: "#eef2f6",
    accent: "#4a739c",
    defectLevel: "Mulus",
    defectLog: [
      "Semua kancing asli (termasuk kancing kerah & cadangan) lengkap.",
      "Bagian dalam kerah bersih tanpa bekas menguning."
    ],
    images: [],
    desc: "Kemeja oxford salur biru klasik bergaya Ivy League Amerika, jatuh santai dipakai terbuka atau dikancing."
  },
  {
    id: "ps-009",
    lot: "LOT #009",
    status: "upcoming",
    brand: "Russell Athletic",
    era: "90s USA",
    name: "High Cotton Blank Hoodie",
    category: "tops",
    price: 395000,
    size: "L",
    p2p: 61,
    len: 68,
    dims: "61 × 68 cm",
    condition: "9 / 10",
    material: "Cotton / Poly Made in USA",
    badge: "DROP JUMAT",
    badgeColor: "navy",
    type: "crewneck",
    color: "#36454f",
    accent: "#efeae0",
    defectLevel: "Vintage Fade",
    defectLog: [
      "Preview awal sebelum rilis resmi Jumat 20.00 WIB.",
      "Detail foto lengkap & inspeksi minus dibuka saat drop live."
    ],
    images: [],
    desc: "Blank fleece 90an made in USA warna charcoal wash. Siap dirilis pada jadwal Weekly Drop berikutnya."
  },
  {
    id: "ps-007",
    lot: "LOT #007",
    status: "sold",
    brand: "Screen Stars",
    era: "90s",
    name: "Single-Stitch Washed Graphic Tee",
    category: "tops",
    price: 290000,
    size: "L",
    p2p: 57,
    len: 71,
    dims: "57 × 71 cm",
    condition: "8.5 / 10",
    material: "100% Cotton Vintage",
    badge: "ARCHIVE",
    badgeColor: "",
    type: "tee",
    color: "#393836",
    accent: "#efeae0",
    defectLevel: "Vintage Fade",
    defectLog: [
      "Cracking tipis natural pada sablon depan.",
      "Pinhole kecil 2 mm di bagian bawah ketiak kiri (sudah tercatat saat rilis)."
    ],
    images: [],
    desc: "Jahitan lengan dan bawah single-stitch. Sudah terjual ke pembeli Surabaya."
  },
  {
    id: "ps-008",
    lot: "LOT #008",
    status: "sold",
    brand: "Patagonia",
    era: "90s",
    name: "Synchilla Snap-T Fleece Pullover",
    category: "outerwear",
    price: 640000,
    size: "M",
    p2p: 58,
    len: 66,
    dims: "58 × 66 cm",
    condition: "9 / 10",
    material: "Recycled Polar Fleece",
    badge: "ARCHIVE",
    badgeColor: "",
    type: "fleece",
    color: "#2a473a",
    accent: "#1d2d44",
    defectLevel: "Minor",
    defectLog: [
      "Bulu fleece sedikit flatten di bagian siku belakang.",
      "Snap button saku dada dan kerah rapat semua."
    ],
    images: [],
    desc: "Fleece hijau hutan dengan saku dada kontras navy. Sudah terjual sebagai arsip kurasi Issue 04."
  }
];