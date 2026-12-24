import { useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowUp, FileQuestion } from 'lucide-react';
import { FormError } from '@/components/auth/auth-layout';
import { EASE } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { passagePath } from '@/features/documents/queries';
import { t, translate } from '@/lib/i18n';
import type { Source } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { useConversation } from './queries';

export const citeClass =
  'mx-0.5 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md bg-mark px-1.5 align-[1px] font-sans text-xs font-bold text-[#1b161d] outline-none transition-shadow hover:shadow-[0_0_0_3px_color-mix(in_srgb,var(--mark)_45%,transparent)] focus-visible:ring-2 focus-visible:ring-ring';

type Conversation = ReturnType<typeof useConversation>;

/** Tanya jawab dari atas ke bawah. onCite dipakai ruang baca untuk pindah ke tab dokumen di layar sempit. */
export function Conversation({
  conversation: { questions, draft, error },
  showSources = false,
  onCite,
}: {
  conversation: Conversation;
  showSources?: boolean;
  onCite?: () => void;
}) {
  return (
    <>
      {questions.data?.map((q) => (
        <Exchange key={q.id} text={q.text}>
          <Answer answer={q.answer} sources={q.sources} onCite={onCite} />
          {q.sources.length === 0 && (
            <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
              <FileQuestion className="size-3.5" /> {t('This answer has no source in your documents.')}
            </p>
          )}
          {showSources && q.sources.length > 0 && <Sources sources={q.sources} />}
        </Exchange>
      ))}
      {draft && (
        <Exchange text={draft.text}>
          {draft.answer ? (
            <Answer answer={draft.answer} sources={draft.sources} onCite={onCite} />
          ) : (
            <p className="animate-pulse text-sm text-muted-foreground">{t('Reading the documents')}</p>
          )}
        </Exchange>
      )}
      <FormError message={translate(error)} />
    </>
  );
}

function Exchange({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
        className="max-w-[86%] self-end whitespace-pre-line break-words rounded-[18px] rounded-br-[4px] bg-primary-soft px-4 py-2.5 text-sm font-medium"
      >
        {text}
      </motion.p>
      {children}
    </div>
  );
}

/** Teks biasa, bukan HTML atau Markdown, jadi isi dokumen tidak bisa menyelipkan tautan atau gambar. */
function Answer({ answer, sources, onCite }: { answer: string; sources: Source[]; onCite?: () => void }) {
  return (
    <p className="whitespace-pre-line break-words text-[15px] leading-relaxed" aria-live="polite">
      {answer.split(/\[(\d+)\]/).map((part, i) => {
        if (i % 2 === 0) return part;
        // Sumber bisa hilang jika dokumennya sudah dihapus.
        const source = sources.find((s) => s.number === Number(part));
        if (!source) return null;
        const { document, page } = source;
        return (
          <Link
            key={i}
            to={passagePath(document.id, source.chunkId)}
            onClick={onCite}
            aria-label={t('Source {number}: {name}, page {n}', { number: part, name: document.name, n: page })}
            className={citeClass}
          >
            {part}
          </Link>
        );
      })}
    </p>
  );
}

function Sources({ sources }: { sources: Source[] }) {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2" aria-label={t('Sources')}>
      {sources.map((s) => (
        <li key={s.number}>
          <Link
            to={passagePath(s.document.id, s.chunkId)}
            className="block h-full rounded-2xl border border-border bg-card px-4 py-3.5 text-[13px] outline-none transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-start justify-between gap-2 font-semibold">
              <span className="min-w-0 break-words">{t('{name}, page {n}', { name: s.document.name, n: s.page })}</span>
              <span aria-hidden="true" className={citeClass}>
                {s.number}
              </span>
            </span>
            <span className="mt-1.5 line-clamp-3 font-serif leading-relaxed text-muted-foreground">{s.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AskForm({
  label,
  busy,
  onAsk,
  className,
}: {
  label: string;
  busy: boolean;
  onAsk: (text: string) => Promise<boolean>;
  className?: string;
}) {
  const [text, setText] = useState('');
  return (
    <form
      className={cn('flex gap-2', className)}
      onSubmit={(e) => {
        e.preventDefault();
        const question = text.trim();
        if (question.length < 2 || busy) return;
        setText('');
        // Pertanyaan yang gagal dikembalikan ke kolom, agar tidak perlu diketik ulang.
        void onAsk(question).then((answered) => !answered && setText((now) => now || question));
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        maxLength={500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-11 min-w-0 flex-1 rounded-xl bg-transparent px-3 text-[15px] outline-none placeholder:text-muted-foreground"
      />
      <Button type="submit" loading={busy} disabled={text.trim().length < 2} className="h-11 px-4">
        {!busy && <ArrowUp />} {t('Ask')}
      </Button>
    </form>
  );
}
