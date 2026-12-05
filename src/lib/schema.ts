// Data terstruktur (schema.org, JSON-LD) untuk Google.
// Semua isi diambil dari src/data/, jadi cukup ubah data di sana.
// Cek hasilnya di https://search.google.com/test/rich-results setelah deploy.
import { site } from '../data/site';
import { founder } from '../data/team';
import type { TradixEvent } from '../data/events';

const abs = (path: string, base: URL | undefined) => new URL(path, base).href;
const orgId = (base: URL | undefined) => abs('/#organization', base);
const ig = (handle: string) => `https://www.instagram.com/${handle}/`;

export function organization(base: URL | undefined) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': orgId(base),
    name: site.name,
    alternateName: 'Tradix',
    url: abs('/', base),
    logo: { '@type': 'ImageObject', url: abs('/images/brand/logo-256.png', base), width: 256, height: 256 },
    image: abs('/og-image.jpg', base),
    description: site.description,
    slogan: site.tagline,
    areaServed: { '@type': 'Country', name: 'Indonesia' },
    knowsLanguage: 'id',
    sameAs: [site.instagram],
    founder: person(base),
  };
}

export function website(base: URL | undefined) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.name,
    url: abs('/', base),
    inLanguage: 'id-ID',
    publisher: { '@id': orgId(base) },
  };
}

export function person(base: URL | undefined) {
  return {
    '@type': 'Person',
    name: founder.name,
    jobTitle: founder.role,
    url: abs('/tentang/founder/', base),
    image: abs(founder.photo, base),
    description: founder.bio,
    knowsAbout: founder.focus,
    ...(founder.instagram ? { sameAs: [ig(founder.instagram)] } : {}),
    worksFor: { '@id': orgId(base) },
  };
}

export function breadcrumbs(base: URL | undefined, crumbs: { label: string; href: string }[]) {
  const items = [{ label: 'Beranda', href: '/' }, ...crumbs];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: abs(c.href, base) })),
  };
}

export function article(
  base: URL | undefined,
  a: {
    title: string;
    description: string;
    path: string;
    section: string;
    image?: string;
    date?: string;
    person?: { name: string; path: string; sameAs?: string };
  },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title,
    description: a.description,
    inLanguage: 'id-ID',
    articleSection: a.section,
    isAccessibleForFree: true,
    url: abs(a.path, base),
    mainEntityOfPage: abs(a.path, base),
    image: abs(a.image ?? '/og-image.jpg', base),
    ...(a.date ? { datePublished: a.date } : {}),
    author: a.person
      ? {
          '@type': 'Person',
          name: a.person.name,
          url: abs(a.person.path, base),
          ...(a.person.sameAs ? { sameAs: [a.person.sameAs] } : {}),
        }
      : { '@id': orgId(base), '@type': 'Organization', name: site.name, url: abs('/', base) },
    publisher: {
      '@type': 'Organization',
      '@id': orgId(base),
      name: site.name,
      logo: { '@type': 'ImageObject', url: abs('/images/brand/logo-256.png', base) },
    },
  };
}

// "17.00–21.00 WIB" -> jam mulai & selesai dalam WIB (+07:00).
function times(time?: string) {
  const m = time?.match(/(\d{1,2})[.:](\d{2})(?:\s*[–-]\s*(\d{1,2})[.:](\d{2}))?/);
  if (!m) return null;
  const hm = (h: string, mm: string) => `T${h.padStart(2, '0')}:${mm}:00+07:00`;
  return { start: hm(m[1], m[2]), end: m[3] ? hm(m[3], m[4]) : null };
}

// Hanya event dengan tanggal pasti; event rutin tanpa tanggal dilewati
// (Google mewajibkan startDate yang jelas).
export function eventSchema(base: URL | undefined, e: TradixEvent) {
  if (!e.date) return null;
  const t = times(e.time);
  const online = e.city === 'Online';
  const page = abs(`/event/#${e.slug}`, base);
  const description =
    e.details?.join('. ') ??
    `${e.type} ${site.name}${e.speakers.length ? ' bersama ' + e.speakers.map((s) => s.name).join(', ') : ''}. ${e.place}${e.city && !online ? ', ' + e.city : ''}.`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.title,
    description,
    url: page,
    image: [abs(e.poster, base)],
    startDate: t ? e.date + t.start : e.date,
    endDate: e.endDate ?? (t ? e.date + (t.end ?? t.start) : e.date),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: online
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : 'https://schema.org/OfflineEventAttendanceMode',
    location: online
      ? { '@type': 'VirtualLocation', url: e.registerUrl ?? page }
      : {
          '@type': 'Place',
          name: e.place,
          address: { '@type': 'PostalAddress', ...(e.city ? { addressLocality: e.city } : {}), addressCountry: 'ID' },
        },
    organizer: { '@type': 'Organization', name: site.name, url: abs('/', base) },
    ...(e.speakers.length ? { performer: e.speakers.map((s) => ({ '@type': 'Person', name: s.name })) } : {}),
  };
}
