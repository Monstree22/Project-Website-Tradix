// Membaca Market Outlook dari src/content/outlook/YYYY-MM-DD-*.md (lihat README.md di folder itu).
import { team, type Person } from '../data/team';

export type Outlook = {
  slug: string;
  title: string;
  summary: string;
  date: string; // YYYY-MM-DD
  author: Person;
  market: 'crypto' | 'forex';
  pair: string;
  timeframe: string;
  priceAtPost?: string;
  chart?: string;
  chartAlt?: string;
  source?: string;
  levels: { label: string; value: string }[];
  html: string;
};

type Fm = Omit<Outlook, 'slug' | 'author' | 'html' | 'date' | 'levels'> & {
  date: string | Date;
  author: string;
  levels?: { label: string; value: string | number }[];
};
type MdModule = { frontmatter: Fm; compiledContent: () => string | Promise<string> };

const files = import.meta.glob<MdModule>('../content/outlook/[0-9]*.md', { eager: true });

export async function getOutlooks(): Promise<Outlook[]> {
  const list = await Promise.all(
    Object.entries(files).map(async ([path, mod]) => {
      const fm = mod.frontmatter;
      const slug = path.split('/').pop()!.replace(/\.md$/, '');
      const author = team.find((p) => p.slug === fm.author);
      if (!author) throw new Error(`Outlook ${slug}: author "${fm.author}" tidak ada di src/data/team.ts`);
      if (fm.market !== 'crypto' && fm.market !== 'forex') throw new Error(`Outlook ${slug}: market harus crypto atau forex`);
      const date = (fm.date instanceof Date ? fm.date.toISOString() : String(fm.date)).slice(0, 10);
      return {
        ...fm,
        slug,
        date,
        author,
        levels: (fm.levels ?? []).map((l) => ({ label: l.label, value: String(l.value) })),
        html: await mod.compiledContent(),
      } as Outlook;
    }),
  );
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

export const marketLabel = { crypto: 'Crypto', forex: 'Forex' } as const;
