// Tim Tradix. Foto diambil dari poster event resmi Tradix.
// group: 'founder' (halaman Founder) atau 'eksekutif' (halaman Eksekutif & Mentorship).
// Tambah orang baru: taruh foto (rasio 4:5, min 600px lebar, .webp) di public/images/team/
// lalu tambahkan objek baru di array `team`.

export type Person = {
  slug: string;
  name: string;
  role: string;
  group: 'founder' | 'eksekutif';
  photo: string;
  instagram?: string; // tanpa @, mis. 'kenzosanda'
  desk?: 'crypto' | 'forex'; // pegangan analisa: crypto atau forex
  focus: string[];
  bio: string;
};

export const team: Person[] = [
  {
    slug: 'kenzo',
    name: 'Kenzo',
    role: 'Founder Tradix Community',
    group: 'founder',
    photo: '/images/team/kenzo.webp',
    instagram: 'kenzosanda',
    focus: ['Founder', 'Call crypto', 'Market Structure'],
    bio: 'Mendirikan Tradix sebagai tempat belajar trading tanpa hype. Membagikan call crypto untuk member dan rutin membawakan sesi technical analysis di webinar dan meetup Tradix.',
  },
  {
    slug: 'zean',
    name: 'Zean',
    role: 'Crypto Desk · Market Outlook',
    group: 'eksekutif',
    photo: '/images/team/zean-eksekutif.webp',
    instagram: 'zeeeeerrr_rr',
    desk: 'crypto',
    focus: ['Market Outlook', 'Analisa crypto', 'Siklus Bitcoin'],
    bio: 'Memegang analisa crypto Tradix dan membawakan Market Outlook mingguan: kondisi market, level penting, dan skenario yang perlu diperhatikan.',
  },
  {
    slug: 'koh',
    name: 'Koh',
    role: 'Forex Desk',
    group: 'eksekutif',
    photo: '/images/team/koh-eksekutif.webp',
    instagram: '888qzr',
    desk: 'forex',
    focus: ['Forex', 'Technical Analysis', 'Bedah chart'],
    bio: 'Memegang analisa forex Tradix, membedah chart dan setup bersama member, dan mengisi sesi teknikal di seminar offline.',
  },
];

export const founder = team.find((p) => p.group === 'founder')!;
export const executives = team.filter((p) => p.group === 'eksekutif');
