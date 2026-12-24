import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { MessagesSquare, PlugZap } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { prefersReducedMotion } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/context/workspace';
import { isPreparing, useAi } from '@/features/ai/queries';
import { isDemo } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { canManageMembers } from '@/lib/roles';
import { AskForm, Conversation } from './conversation';
import { useConversation } from './queries';

/** Di demo online: pertanyaan yang jawabannya sudah tersimpan (backend/src/demo/demo-questions.ts), jadi selalu terjawab. */
const examples = () =>
  isDemo
    ? ['Can we end the office lease early?', 'How many days of paid leave do I have?', 'When do clients have to pay?']
    : [t('Which deadlines do we have to keep?'), t('What do we pay every month?')];

/** Bertanya ke semua dokumen sekaligus. */
export function AskPage() {
  const { data: ai } = useAi();
  const { role } = useCurrentWorkspace();
  if (!ai) return <Skeleton className="h-96 rounded-2xl" aria-busy="true" aria-label={t('Loading page')} />;
  if (ai.connection) return <Chat preparing={isPreparing(ai)} />;
  return (
    <Card>
      <EmptyState
        icon={PlugZap}
        title={t('Connect Gemini to ask questions')}
        description={
          canManageMembers(role)
            ? t('Answers are written by Google Gemini, using only your documents.')
            : t('Only Owners and Admins can connect Gemini.')
        }
        action={canManageMembers(role) && <ButtonLink to="/settings">{t('Open settings')}</ButtonLink>}
      />
    </Card>
  );
}

function Chat({ preparing }: { preparing: boolean }) {
  const conversation = useConversation(null);
  const { questions, draft, ask, clear } = conversation;
  const location = useLocation();
  const navigate = useNavigate();
  const end = useRef<HTMLDivElement>(null);

  // Pertanyaan dari dashboard. Dihapus dari riwayat browser, agar tidak ditanyakan lagi saat halaman dimuat ulang.
  const incoming = (location.state as { question?: string } | null)?.question;
  useEffect(() => {
    if (!incoming) return;
    void navigate('.', { replace: true, state: null });
    void ask(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat pertanyaan baru datang
  }, [incoming]);

  const count = questions.data?.length ?? 0;
  const asking = !!draft;
  useEffect(() => {
    if (count || asking) {
      end.current?.scrollIntoView?.({ block: 'end', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }, [count, asking]);

  return (
    <div className="mx-auto flex max-w-[800px] flex-col gap-6">
      <PageHeader
        title={t('Ask your documents')}
        description={t('Answers come only from the documents in this workspace. Only you can see your questions.')}
        actions={
          count > 0 && (
            <Button
              variant="outline"
              size="sm"
              loading={clear.isPending}
              disabled={asking}
              onClick={() => clear.mutate(undefined, { onError: (e) => toast.error(e.message) })}
            >
              {t('Clear conversation')}
            </Button>
          )
        }
      />
      {count === 0 && !draft && !questions.isPending && (
        <Card className="relative overflow-hidden">
          <Glow />
          <EmptyState
            className="relative"
            icon={MessagesSquare}
            title={t('What do you want to know?')}
            description={t('Every number in an answer opens the page it came from.')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {examples().map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => void ask(question)}
                    className="rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-medium transition-colors hover:border-primary/50"
                  >
                    {question}
                  </button>
                ))}
              </div>
            }
          />
        </Card>
      )}
      <Conversation conversation={conversation} showSources />
      <div ref={end} className="sticky bottom-4">
        <Card className="p-2 shadow-lift focus-within:ring-4 focus-within:ring-ring/20">
          <AskForm label={t('Ask about any document')} busy={asking} onAsk={ask} />
        </Card>
        {preparing && (
          <p className="mt-2 text-center text-[12.5px] text-muted-foreground">
            {t('Some documents are still being prepared, so answers may miss them.')}
          </p>
        )}
      </div>
    </div>
  );
}
