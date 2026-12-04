// Daftar event. Data diambil dari poster resmi.
// Event baru: tambahkan objek di paling atas, isi `date` format YYYY-MM-DD.
// Event dengan tanggal >= hari ini otomatis tampil di bagian "Event mendatang" saat build.
// Event dengan rentang tanggal (mis. kompetisi trading): isi juga `endDate`; tetap tampil sebagai mendatang sampai endDate.
// Event rutin (mis. mingguan) tidak pakai `date`, isi `recurring` (mis. 'Setiap minggu'): selalu tampil sebagai mendatang.
// posterRatio: '1/1' persegi, '4/5' portrait Instagram, 'a4' portrait A4 (rasio ~0,71).
// Alamat: cukup nama tempat + kelurahan/kota (tanpa nomor rumah).

export type TradixEvent = {
  slug: string;
  title: string;
  type: 'Webinar' | 'Meetup' | 'Seminar' | 'Talkshow' | 'Partnership' | 'Trading Event';
  date?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD, untuk event beberapa hari
  recurring?: string; // event rutin, mis. 'Setiap minggu'
  time?: string;
  place: string;
  city?: string;
  poster: string;
  posterRatio: '1/1' | '4/5' | 'a4';
  speakers: { name: string; role: string }[];
  partners?: string[];
  registerUrl?: string;
  ctaLabel?: string; // teks tombol, bawaan "Daftar sekarang"
  details?: string[]; // poin penting (hadiah, syarat) yang tampil di kartu
  note?: string; // catatan kecil di bawah poin, mis. syarat & ketentuan
};

export const events: TradixEvent[] = [
  {
    slug: 'trading-event-bingx-des-2026',
    title: 'Tradix Trading Event × BingX',
    type: 'Trading Event',
    date: '2026-12-01',
    endDate: '2026-12-14',
    place: 'Online, di akun BingX',
    city: 'Online',
    poster: '/images/events/trading-event-bingx-des-2026.webp',
    posterRatio: '1/1',
    speakers: [],
    partners: ['BingX'],
    registerUrl: 'https://bingxdao.com/partner/Tradixcommunity',
    ctaLabel: 'Ikut event di BingX',
    details: [
      'Volume trading $5.000: dapat 1 entry Lucky Draw',
      'Volume trading $500.000: hadiah $20 (dalam satu periode event)',
      'Hadiah Lucky Draw: 5–10 bonus voucher (total nilai $20), voucher $50 untuk 1 peserta, dan kaos BingX',
      'Info lengkap dan cara ikut: hubungi admin Tradix Community',
    ],
    note: 'Syarat dan ketentuan mengikuti BingX. Kejar volume tetap dengan manajemen risiko: jangan menaikkan leverage hanya demi hadiah.',
  },
  {
    slug: 'market-outlook-mingguan',
    title: 'Market Outlook Crypto & Forex',
    type: 'Webinar',
    recurring: 'Setiap minggu',
    time: '20.00 WIB',
    place: 'Google Meet',
    city: 'Online',
    poster: '/images/events/market-outlook-mingguan.webp',
    posterRatio: 'a4',
    speakers: [
      { name: 'Iqbal', role: 'Eksekutif Tradix' },
      { name: 'Zean', role: 'Eksekutif Tradix' },
      { name: 'Koh', role: 'Eksekutif Tradix' },
    ],
    partners: ['BingX'],
    registerUrl: 'https://bit.ly/tradix',
  },
  {
    slug: 'bgb-builder-bogor',
    title: 'Forex & Crypto Trading Strategies: From Fundamental to Technical Analysis',
    type: 'Seminar',
    date: '2026-07-25',
    time: '17.00–21.00 WIB',
    place: 'Javano Signature',
    city: 'Bogor',
    poster: '/images/events/bgb-bogor.webp',
    posterRatio: '1/1',
    speakers: [
      { name: 'Rafi', role: 'BGB Builder' },
      { name: 'Faaris', role: 'Web3 Enthusiast' },
      { name: 'Kenzo', role: 'Founder Tradix' },
      { name: 'Koh', role: 'Technical Analyst Tradix' },
    ],
    partners: ['BGB Builder', 'UEX Global Alpha'],
  },
  {
    slug: 'webinar-paham-makro',
    title: 'Paham Makro, Kuasai Teknikal',
    type: 'Webinar',
    date: '2026-06-21',
    time: '20.00 WIB',
    place: 'Google Meet',
    city: 'Online',
    poster: '/images/events/webinar-makro.webp',
    posterRatio: '4/5',
    speakers: [
      { name: 'Ihza', role: 'CEO Tradix · Moderator' },
      { name: 'Kenzo', role: 'Founder Tradix · Technical Analysis' },
      { name: 'Iqbal', role: 'Crypto Cuan Madiun · Macro Outlook 2026' },
    ],
    partners: ['BingX', 'Web3 Enthusiast', 'Crypto Cuan Madiun'],
  },
  {
    slug: 'meetup-trader-disiplin',
    title: 'Dari Trader Spekulatif Menjadi Trader Disiplin',
    type: 'Meetup',
    date: '2026-06-19',
    time: '17.00–20.00 WIB',
    place: 'Agreya Coffee, Tanah Baru',
    city: 'Bogor',
    poster: '/images/events/meetup-bogor.webp',
    posterRatio: '4/5',
    speakers: [
      { name: 'Sandi', role: 'Founder Kompaschain' },
      { name: 'Kenzo', role: 'Founder Tradix' },
      { name: 'Andra Dimas', role: 'Host TRIV' },
    ],
    partners: ['TRIV', 'Cryptowave', 'Kompaschain'],
  },
  {
    slug: 'idbw-2026',
    title: 'Indonesia Blockchain Week 2026',
    type: 'Partnership',
    place: 'Partner Squad IDBW 2026',
    poster: '/images/events/idbw-2026.webp',
    posterRatio: '4/5',
    speakers: [],
    partners: ['Indonesia Blockchain Week'],
  },
  {
    slug: 'trivtalks-bekasi',
    title: 'Market Kripto di Tengah Perang AS vs Iran: Opportunity atau Risiko?',
    type: 'Talkshow',
    date: '2026-04-10',
    place: 'Temu Kamu Coffee & Eatery',
    city: 'Bekasi',
    poster: '/images/events/trivtalks-bekasi.webp',
    posterRatio: '4/5',
    speakers: [
      { name: 'Kenzo', role: 'Founder Tradix' },
      { name: 'Ihza', role: 'Tradix' },
      { name: 'Andra Dimas', role: 'Host TRIV' },
    ],
    partners: ['TRIV', 'Cryptowave'],
  },
];

const today = new Date().toISOString().slice(0, 10);
const lastDay = (e: TradixEvent) => e.endDate ?? e.date;
const isUpcoming = (e: TradixEvent) => !!e.recurring || (!!lastDay(e) && lastDay(e)! >= today);
export const isOngoing = (e: TradixEvent) => !!e.date && !!e.endDate && e.date <= today && e.endDate >= today;
// Event bertanggal (yang terdekat dulu) tampil sebelum event rutin.
export const upcomingEvents = events
  .filter(isUpcoming)
  .sort((a, b) => (a.recurring ? 1 : b.recurring ? -1 : a.date!.localeCompare(b.date!)));
export const pastEvents = events.filter((e) => !isUpcoming(e));
export const posterHeight = { '1/1': 900, '4/5': 1125, a4: 1273 } as const;

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export function formatRange(start: string, end: string) {
  const [y1, m1, d1] = start.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS[m2 - 1]} ${y2}`;
  if (y1 === y2) return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
  return `${d1} ${MONTHS[m1 - 1]} ${y1} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
}

export function formatDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
