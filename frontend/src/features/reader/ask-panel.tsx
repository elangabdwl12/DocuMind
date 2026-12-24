import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Sparkles } from 'lucide-react';
import { FormError } from '@/components/auth/auth-layout';
import { Glow } from '@/components/glow';
import { Button } from '@/components/ui/button';
import { AskForm, citeClass, Conversation } from '@/features/ask/conversation';
import { useConversation, useSummarize } from '@/features/ask/queries';
import { passagePath } from '@/features/documents/queries';
import { t, useLang } from '@/lib/i18n';
import type { DocWithText } from '@/lib/types';

/** Ringkasan dan tanya jawab tentang satu dokumen, di samping PDF-nya. */
export function AskPanel({ doc, onCite }: { doc: DocWithText; onCite: () => void }) {
  const conversation = useConversation(doc.id);
  const { questions, draft, ask } = conversation;
  const pane = useRef<HTMLDivElement>(null);
  const count = questions.data?.length ?? 0;
  const length = draft?.answer.length;

  // Ikuti jawaban yang sedang ditulis. Saat pertama dibuka, ringkasannya yang terlihat.
  const opened = useRef(false);
  useEffect(() => {
    if (length !== undefined) opened.current = true;
    if (opened.current) pane.current?.scrollTo?.({ top: pane.current.scrollHeight });
  }, [length, count]);

  const suggestions = doc.summary?.questions.filter((q) => !questions.data?.some((old) => old.text === q)) ?? [];
  return (
    <>
      <div ref={pane} data-lenis-prevent className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
        <Summary doc={doc} onCite={onCite} />
        <Conversation conversation={conversation} onCite={onCite} />
        {!draft && suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-muted-foreground">{t('Try asking')}</p>
            {suggestions.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => void ask(question)}
                className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-sm font-medium transition-colors hover:border-primary/50"
              >
                {question}
              </button>
            ))}
          </div>
        )}
      </div>
      <AskForm
        label={t('Ask about this document')}
        busy={!!draft}
        onAsk={ask}
        className="border-t border-border p-2.5"
      />
    </>
  );
}

function Summary({ doc, onCite }: { doc: DocWithText; onCite: () => void }) {
  const summarize = useSummarize(doc.id);
  const lang = useLang();
  const { summary } = doc;
  const button = (label: string, variant: 'default' | 'outline') => (
    <Button
      variant={variant}
      size="sm"
      className="mt-4"
      loading={summarize.isPending}
      onClick={() => summarize.mutate()}
    >
      {!summarize.isPending && <Sparkles />} {label}
    </Button>
  );

  return (
    <section
      aria-label={t('Summary')}
      className="relative shrink-0 overflow-hidden rounded-2xl border border-border p-[18px]"
    >
      <Glow />
      <div className="relative">
        <h2 className="text-[15px] font-bold tracking-tight">{t('Summary')}</h2>
        {summary ? (
          <>
            <p className="mt-2 text-sm leading-relaxed">{summary.text}</p>
            <dl className="mt-3.5">
              {summary.facts.map((fact, i) => (
                <div
                  key={i}
                  className="flex items-baseline justify-between gap-3 border-t border-foreground/10 py-2 text-sm"
                >
                  <dt className="text-muted-foreground">{fact.label}</dt>
                  <dd className="text-right font-semibold">
                    {fact.value}{' '}
                    <Link
                      to={passagePath(doc.id, fact.chunkId)}
                      onClick={onCite}
                      aria-label={t('{name}, page {n}', { name: fact.label, n: fact.page })}
                      className={citeClass}
                    >
                      {t('p. {n}', { n: fact.page })}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
            {summary.lang !== lang && button(t('Write it in English'), 'outline')}
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('Get the main points of this document, each with the page it comes from.')}
            </p>
            {button(t('Summarize'), 'default')}
          </>
        )}
        <FormError message={summarize.error?.message ?? ''} />
      </div>
    </section>
  );
}
