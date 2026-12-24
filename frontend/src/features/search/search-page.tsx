import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ScanSearch, Search, SearchX } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { EASE } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/context/workspace';
import { isPreparing, useAi } from '@/features/ai/queries';
import { passagePath } from '@/features/documents/queries';
import { api } from '@/lib/api';
import { t, translate, type TextKey } from '@/lib/i18n';
import { canManageMembers } from '@/lib/roles';
import type { SearchResult, SearchResults } from '@/lib/types';
import { cn } from '@/lib/utils';
import { highlight } from './highlight';

const MIN_LENGTH = 2;
const MATCH_LABEL: Record<SearchResult['match'], TextKey> = {
  both: 'Same words and meaning',
  words: 'Same words',
  meaning: 'Same meaning',
};

/** Mencari isi dokumen. Kata dan caranya ada di alamat, jadi tombol Kembali dari ruang baca membuka hasil yang sama. */
export function SearchPage() {
  const workspace = useCurrentWorkspace();
  const [params, setParams] = useSearchParams();
  const { data: ai } = useAi();
  const q = (params.get('q') ?? '').trim();
  const wordsOnly = params.get('mode') === 'words';
  const enabled = q.length >= MIN_LENGTH;

  const search = useQuery({
    queryKey: ['search', workspace.id, q, wordsOnly],
    queryFn: ({ signal }) =>
      api.get<SearchResults>(
        `/workspaces/${workspace.id}/search?${new URLSearchParams({ q, mode: wordsOnly ? 'words' : 'all' })}`,
        { signal },
      ),
    enabled,
    placeholderData: keepPreviousData,
  });

  const go = (query: string, words: boolean) =>
    setParams({ ...(query && { q: query }), ...(words && { mode: 'words' }) });
  const results = enabled ? search.data?.results : undefined;

  return (
    <div className="flex max-w-[860px] flex-col gap-5">
      <PageHeader title={t('Search')} description={t('Finds passages inside every document of this workspace.')} />

      <Card className="relative overflow-hidden">
        <Glow tone="bright" />
        <div className="relative flex flex-col gap-4 p-4 sm:p-6">
          <SearchForm key={q} initial={q} onSearch={(query) => go(query, wordsOnly)} />
          <div className="flex flex-wrap items-center gap-2">
            {ai?.connection && (
              <div role="group" aria-label={t('How to search')} className="flex flex-wrap gap-2">
                {[false, true].map((words) => (
                  <button
                    key={String(words)}
                    type="button"
                    aria-pressed={wordsOnly === words}
                    onClick={() => go(q, words)}
                    className={cn(
                      'h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                      wordsOnly === words
                        ? 'border-transparent bg-foreground text-background'
                        : 'border-border bg-card hover:border-muted-foreground/40',
                    )}
                  >
                    {words ? t('Exact words only') : t('Words and meaning')}
                  </button>
                ))}
              </div>
            )}
            {ai && !ai.connection && (
              <p className="text-[13px] text-muted-foreground">
                {t('Only exact words are searched.')}{' '}
                {canManageMembers(workspace.role) ? (
                  <Link to="/settings" className="font-semibold text-primary hover:underline">
                    {t('Connect Gemini to search by meaning')}
                  </Link>
                ) : (
                  t('An Owner or Admin can turn on search by meaning in Settings.')
                )}
              </p>
            )}
            {ai && isPreparing(ai) && !wordsOnly && (
              <p className="text-[13px] text-muted-foreground" aria-live="polite">
                {t('Preparing search by meaning: {ready} of {total} passages', ai.passages)}
              </p>
            )}
          </div>
        </div>
      </Card>

      {search.data?.notice && enabled && (
        <p role="status" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm">
          {t('These are exact word matches only.')} {translate(search.data.notice)}.
        </p>
      )}

      {!enabled && (
        <Card>
          <EmptyState
            icon={ScanSearch}
            title={t('What are you looking for?')}
            description={t('Type a few words or describe it in your own way. Each result opens the page it is on.')}
          />
        </Card>
      )}
      {enabled && search.isPending && (
        <div className="flex flex-col gap-2.5" aria-busy="true" aria-label={t('Searching')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      )}
      {enabled && search.isError && (
        <p role="alert" className="text-sm text-danger">
          {search.error.message}
        </p>
      )}
      {results?.length === 0 && (
        <Card>
          <EmptyState
            icon={SearchX}
            title={t('No passage found')}
            description={
              ai?.connection && wordsOnly
                ? t('Searching by meaning also finds passages that say the same thing differently.')
                : t('Try fewer words or another way to say it.')
            }
            action={
              ai?.connection &&
              wordsOnly && (
                <Button variant="outline" onClick={() => go(q, false)}>
                  {t('Search by meaning')}
                </Button>
              )
            }
          />
        </Card>
      )}
      {!!results?.length && (
        <section
          aria-label={t('Results')}
          className={cn('transition-opacity', search.isPlaceholderData && 'opacity-50')}
        >
          <p className="mb-2.5 text-[13px] text-muted-foreground" aria-live="polite">
            {results.length === 1 ? t('1 passage') : t('{n} passages', { n: results.length })}
          </p>
          <ul className="flex flex-col gap-2.5">
            {results.map((result, i) => (
              <motion.li
                key={result.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.4, ease: EASE }}
              >
                <Result result={result} words={search.data?.words ?? []} />
              </motion.li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SearchForm({ initial, onSearch }: { initial: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(text.trim());
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Search className="absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label={t('Search inside documents')}
          placeholder={t('Example: end the contract early')}
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-[52px] pl-11 text-base"
        />
      </div>
      <Button type="submit" className="h-[52px] px-5">
        {t('Find')}
      </Button>
    </form>
  );
}

function Result({ result, words }: { result: SearchResult; words: string[] }) {
  // Pada hasil makna, kata pendek atau potongan di tengah kata ("early" di "yearly") hanya kebetulan sama.
  const byMeaning = result.match === 'meaning';
  const marked = byMeaning ? words.filter((w) => w.length > 3) : words;
  return (
    <Link
      to={passagePath(result.document.id, result.id)}
      className="block rounded-2xl border border-border bg-card px-5 py-4 outline-none transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px]">
        <span className="font-bold">{t('{name}, page {n}', { name: result.document.name, n: result.page })}</span>
        <span className="text-muted-foreground">{t(MATCH_LABEL[result.match])}</span>
      </span>
      <span className="mt-2 line-clamp-6 block whitespace-pre-line font-serif text-[15px] leading-relaxed">
        {highlight(result.text, marked, byMeaning).map((part, i) =>
          part.on ? (
            <mark key={i} className="rounded-[3px] bg-mark text-[#1b161d]">
              {part.text}
            </mark>
          ) : (
            part.text
          ),
        )}
      </span>
    </Link>
  );
}
