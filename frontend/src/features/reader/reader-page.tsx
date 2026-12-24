import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ArrowLeft, FileX2, ScanText } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/context/workspace';
import { useAi } from '@/features/ai/queries';
import { DocumentStatus } from '@/features/documents/document-status';
import { useDocument } from '@/features/documents/queries';
import { ApiError, apiUrl } from '@/lib/api';
import { formatPages } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import type { Chunk, DocWithText } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AskPanel } from './ask-panel';

// PDF.js cukup besar, jadi dimuat setelah kerangka halamannya tampil.
const PdfView = lazy(() => import('./pdf-view').then((m) => ({ default: m.PdfView })));

/** Ruang baca: PDF di kiri, tanya jawab atau teksnya di kanan. Di layar sempit semuanya menjadi tab. */
export function ReaderPage() {
  const { id = '' } = useParams();
  const doc = useDocument(id);

  if (doc.error) {
    const missing = doc.error instanceof ApiError && doc.error.status === 404;
    return (
      <Card>
        <EmptyState
          icon={FileX2}
          title={missing ? t('This document is not here') : t('Could not open this document')}
          description={missing ? t('It may have been deleted, or it belongs to another workspace.') : doc.error.message}
          action={
            <ButtonLink to="/documents" variant="outline">
              {t('All documents')}
            </ButtonLink>
          }
        />
      </Card>
    );
  }
  if (!doc.data) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label={t('Loading document')}>
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-[calc(100dvh-220px)] rounded-2xl" />
      </div>
    );
  }
  return <Reader key={id} doc={doc.data} />;
}

function Reader({ doc }: { doc: DocWithText }) {
  const workspace = useCurrentWorkspace();
  const [params, setParams] = useSearchParams();
  const { data: ai } = useAi();
  const canAsk = !!ai?.connection && doc.status === 'READY';
  const [narrowPdf, setNarrowPdf] = useState(true);
  const [wanted, setWanted] = useState<'ask' | 'text'>('ask');
  const side = canAsk ? wanted : 'text';
  // Potongan terpilih ada di alamat, jadi tautan ke satu kalimat bisa dibagikan.
  const selected = doc.chunks.find((c) => c.id === params.get('passage')) ?? null;
  const select = (chunk: Chunk) => {
    setParams({ passage: chunk.id }, { replace: true });
    setNarrowPdf(true);
  };
  const tabs = canAsk ? (['ask', 'text'] as const) : (['text'] as const);
  const TAB_LABEL = { ask: t('Ask and summary'), text: t('Text') };
  const panel = 'flex h-[calc(100dvh-252px)] min-h-[420px] min-w-0 flex-col overflow-hidden lg:h-[calc(100dvh-212px)]';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <ButtonLink to="/documents" variant="outline" size="icon" aria-label={t('Back to documents')}>
          <ArrowLeft />
        </ButtonLink>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">{doc.name}</h1>
          <p className="text-[13px] text-muted-foreground">
            {doc.folder?.name ?? t('No folder')}
            {doc.pageCount !== null && ` · ${formatPages(doc.pageCount)}`}
          </p>
        </div>
      </div>

      <div role="group" aria-label={t('View')} className="flex gap-2 lg:hidden">
        <Tab on={narrowPdf} onClick={() => setNarrowPdf(true)}>
          {t('Document')}
        </Tab>
        {tabs.map((value) => (
          <Tab
            key={value}
            on={!narrowPdf && side === value}
            onClick={() => {
              setNarrowPdf(false);
              setWanted(value);
            }}
          >
            {value === 'ask' ? t('Ask') : t('Text')}
          </Tab>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Disembunyikan dengan "invisible", bukan "hidden": ukuran panel tetap ada, jadi posisi gulirnya tidak hilang. */}
        <Card className={cn(panel, 'max-lg:col-start-1 max-lg:row-start-1', !narrowPdf && 'max-lg:invisible')}>
          {doc.status === 'UPLOADING' ? (
            <div className="p-6">
              <DocumentStatus doc={doc} />
            </div>
          ) : (
            <Suspense fallback={<Skeleton className="m-5 flex-1" />}>
              <PdfView url={apiUrl(`/workspaces/${workspace.id}/documents/${doc.id}/file`)} highlight={selected} />
            </Suspense>
          )}
        </Card>
        <Card className={cn(panel, 'max-lg:col-start-1 max-lg:row-start-1', narrowPdf && 'max-lg:invisible')}>
          {canAsk && (
            <div role="group" aria-label={t('Panel')} className="flex gap-2 border-b border-border p-2 max-lg:hidden">
              {tabs.map((value) => (
                <Tab key={value} on={side === value} onClick={() => setWanted(value)}>
                  {TAB_LABEL[value]}
                </Tab>
              ))}
            </div>
          )}
          {side === 'ask' ? (
            <AskPanel doc={doc} onCite={() => setNarrowPdf(true)} />
          ) : (
            <TextPanel doc={doc} selected={selected} onSelect={select} />
          )}
        </Card>
      </div>
    </div>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'h-11 flex-1 rounded-full border px-3 text-[13px] font-medium transition-colors lg:h-9',
        on
          ? 'border-transparent bg-foreground text-background'
          : 'border-border bg-card hover:border-muted-foreground/40',
      )}
    >
      {children}
    </button>
  );
}

function TextPanel({
  doc,
  selected,
  onSelect,
}: {
  doc: DocWithText;
  selected: Chunk | null;
  onSelect: (chunk: Chunk) => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  // Saat dibuka dari tautan, potongan yang dipilih langsung terlihat di daftar.
  // Kurung kurawalnya perlu: scrollIntoView di Chrome baru mengembalikan Promise, dan React akan mengira itu fungsi pembersih.
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  if (doc.status !== 'READY') {
    return (
      <div className="relative flex flex-1 flex-col justify-center overflow-hidden p-8">
        <Glow />
        <div className="relative">
          {doc.status === 'FAILED' && !doc.canRetry ? (
            <>
              <h2 className="text-base font-bold tracking-tight">{t('No text to show')}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{translate(doc.error ?? '')}</p>
              <p className="mt-3 text-sm text-muted-foreground">
                {t('Documents without text cannot be searched or asked about.')}
              </p>
            </>
          ) : (
            <DocumentStatus doc={doc} />
          )}
        </div>
      </div>
    );
  }

  const pages = [...new Set(doc.chunks.map((c) => c.page))];
  return (
    <div data-lenis-prevent className="flex-1 overflow-y-auto">
      <div className="relative overflow-hidden border-b border-border px-5 py-5">
        <Glow />
        <div className="relative flex gap-3">
          <ScanText className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="text-[15px] font-bold tracking-tight">{t('Text in this document')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('This is what DocuMind can read. Choose a passage to see it on the page.')}
            </p>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-5 p-4">
        {pages.map((page) => (
          <section key={page} aria-label={t('Page {n}', { n: page })}>
            <h3 className="mb-1.5 px-2 text-xs font-semibold text-muted-foreground">{t('Page {n}', { n: page })}</h3>
            <ul className="flex flex-col gap-1">
              {doc.chunks
                .filter((c) => c.page === page)
                .map((chunk) => {
                  const on = chunk.id === selected?.id;
                  return (
                    <li key={chunk.id}>
                      <button
                        ref={on ? active : undefined}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onSelect(chunk)}
                        className={cn(
                          'w-full whitespace-pre-line rounded-xl px-3 py-2.5 text-left font-serif text-[15px] leading-relaxed transition-colors',
                          on ? 'bg-mark text-[#1b161d]' : 'hover:bg-muted',
                        )}
                      >
                        {chunk.text}
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
