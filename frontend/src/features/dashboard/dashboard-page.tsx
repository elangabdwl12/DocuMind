import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Files } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { CountUp, EASE, Stagger } from '@/components/motion';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/auth';
import { useAi } from '@/features/ai/queries';
import { DocumentIcon } from '@/features/documents/document-icon';
import { DocumentStatusBadge } from '@/features/documents/document-status';
import { readerPath, searchPath, useDocuments, useFolders } from '@/features/documents/queries';
import { formatNumber, relativeTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Doc, Folder, Insights } from '@/lib/types';
import { MostCited, SourceShare } from './insights';
import { type Day, pagesPerDay, questionsPerDay } from './per-day';
import { useInsights } from './queries';

// Recharts cukup besar, jadi grafik dimuat setelah isi dashboard yang lain tampil.
const DayChart = lazy(() => import('./day-chart').then((m) => ({ default: m.DayChart })));

const whole = (n: number) => formatNumber(Math.round(n));

export function DashboardPage() {
  const documents = useDocuments();
  const folders = useFolders();
  const insights = useInsights();
  const error = documents.error ?? folders.error ?? insights.error;

  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {error.message}
      </p>
    );
  }
  return (
    <Stagger className="grid gap-4 lg:grid-cols-3">
      <Hero suggestions={(documents.data ?? []).filter((d) => d.status === 'READY').slice(0, 2)} />
      {documents.data && folders.data && insights.data ? (
        <Overview docs={documents.data} folders={folders.data} insights={insights.data} />
      ) : (
        <Skeleton className="min-h-64 rounded-2xl" aria-busy="true" aria-label={t('Loading dashboard')} />
      )}
    </Stagger>
  );
}

function Hero({ suggestions }: { suggestions: Doc[] }) {
  const { user } = useAuth();
  const { data: ai } = useAi();
  // Tanpa Gemini tidak ada yang bisa menjawab, jadi kolomnya mencari isi dokumen.
  const canAsk = !!ai?.connection;
  const label = canAsk ? t('Ask about any document') : t('Search inside documents');
  const navigate = useNavigate();
  const [text, setText] = useState('');

  return (
    <Card className="relative overflow-hidden border-0 !bg-[#7a2e7e] text-white lg:col-span-2">
      <Glow tone="vivid" />
      <div className="relative flex h-full min-h-[320px] flex-col justify-between gap-8 p-6 sm:p-9">
        <div>
          <p className="text-[15px] text-white/90">
            {t('Welcome back, {name}', { name: user?.name.split(' ')[0] ?? '' })}
          </p>
          <h1 className="mt-1.5 max-w-[15em] text-balance text-[28px] font-extrabold leading-[1.12] tracking-tight sm:text-[38px]">
            {t('What do you want to find in your documents?')}
          </h1>
        </div>
        <div className="flex flex-col gap-3.5">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const query = text.trim();
              if (canAsk && query.length > 1) navigate('/ask', { state: { question: query } });
              else navigate(searchPath(query));
            }}
            className="flex gap-2 rounded-2xl bg-white p-[7px] shadow-[0_18px_40px_-18px_rgb(40_5_45/0.7)] focus-within:ring-4 focus-within:ring-white/35"
          >
            <input
              aria-label={label}
              placeholder={label}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-w-0 flex-1 bg-transparent px-3 text-[15px] text-[#1b161d] ![color-scheme:light] outline-none placeholder:text-[#625a66]"
            />
            <button
              type="submit"
              className="h-11 rounded-xl bg-[#7a2e7e] px-5 text-sm font-bold text-white transition-colors hover:bg-[#5e2062]"
            >
              {canAsk ? t('Ask') : t('Find')}
            </button>
          </form>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map(({ id, name }) => (
                <Link
                  key={id}
                  to={readerPath(id)}
                  className="rounded-full border border-white/45 bg-[#3c0c40]/55 px-3.5 py-2 text-[13px] transition-colors hover:bg-[#3c0c40]/80"
                >
                  {name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function Overview({ docs, folders, insights }: { docs: Doc[]; folders: Folder[]; insights: Insights }) {
  const ready = docs.filter((d) => d.status === 'READY');
  const failed = docs.filter((d) => d.status === 'FAILED').length;
  const topFolders = [...folders].sort((a, b) => b.documentCount - a.documentCount).slice(0, 4);
  const questions = insights.days.reduce((sum, d) => sum + d.questions, 0);
  const sourced = insights.days.reduce((sum, d) => sum + d.sourced, 0);

  if (docs.length === 0) {
    return (
      <Card className="relative overflow-hidden">
        <Glow />
        <EmptyState
          className="relative h-full"
          icon={Files}
          title={t('No documents yet')}
          description={t('Upload a PDF and DocuMind reads its text, page by page. Up to 10 MB and 100 pages.')}
          action={<ButtonLink to="/documents">{t('Go to documents')}</ButtonLink>}
        />
      </Card>
    );
  }
  return (
    <>
      <Card className="relative overflow-hidden">
        <Glow tone="bright" />
        <div className="relative flex h-full flex-col justify-between gap-5 p-6">
          <div>
            <p className="text-[52px] font-extrabold leading-none tracking-tight">
              <CountUp value={ready.length} format={whole} />
            </p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t('documents ready, {n} pages', {
                n: formatNumber(ready.reduce((sum, d) => sum + (d.pageCount ?? 0), 0)),
              })}
            </p>
          </div>
          <div>
            <ul className="divide-y divide-foreground/10">
              {topFolders.map((f) => (
                <li key={f.id}>
                  <Link
                    to={`/documents?folder=${f.id}`}
                    className="flex justify-between gap-3 py-2.5 text-sm hover:text-primary"
                  >
                    <span className="truncate">{f.name}</span>
                    <span className="font-bold tabular-nums">{f.documentCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {failed > 0 && (
              <p className="mt-2 text-[13px] text-muted-foreground">
                {failed === 1 ? t('1 file could not be read.') : t('{n} files could not be read.', { n: failed })}
              </p>
            )}
          </div>
        </div>
      </Card>

      {questions > 0 ? (
        <>
          <DayCard
            title={t('Questions per day')}
            note={
              questions === 1
                ? t('1 question in the last 14 days, from everyone in this workspace')
                : t('{n} questions in the last 14 days, from everyone in this workspace', {
                    n: formatNumber(questions),
                  })
            }
            days={questionsPerDay(insights.days)}
            describe={(d) =>
              t('Questions: {n}. With a source: {sourced}', { n: formatNumber(d.value), sourced: d.detail })
            }
          />
          <SourceShare sourced={sourced} total={questions} />
          <MostCited documents={insights.cited} />
        </>
      ) : (
        <DayCard
          title={t('Pages added per day')}
          note={t('Last 14 days')}
          days={pagesPerDay(docs)}
          describe={(d) => t('{pages} pages in {n} documents', { pages: formatNumber(d.value), n: d.detail })}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('Recently added')}</CardTitle>
          <Link to="/documents" className="text-[13px] font-semibold text-primary hover:underline">
            {t('All documents')}
          </Link>
        </CardHeader>
        <CardContent className="pb-3 pt-2">
          <ul className="divide-y divide-border">
            {docs.slice(0, 4).map((d, i) => (
              <motion.li
                key={d.id}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.07, duration: 0.45, ease: EASE }}
              >
                <Link
                  to={readerPath(d.id)}
                  className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted"
                >
                  <DocumentIcon className="h-7 w-[23px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{d.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {d.uploadedBy?.name ?? t('Former member')}, {relativeTime(d.createdAt)}
                    </span>
                  </span>
                  {d.status !== 'READY' && <DocumentStatusBadge doc={d} />}
                </Link>
              </motion.li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}

interface DayCardProps {
  title: string;
  note: string;
  days: Day[];
  describe: (day: Day) => string;
}

function DayCard({ title, note, days, describe }: DayCardProps) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="text-[13px] text-muted-foreground">{note}</p>
        </div>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<Skeleton className="h-[200px] rounded-xl" />}>
          <DayChart days={days} title={title} describe={describe} />
        </Suspense>
      </CardContent>
    </Card>
  );
}
