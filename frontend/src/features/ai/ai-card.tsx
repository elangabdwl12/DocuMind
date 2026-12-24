import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { useCurrentWorkspace } from '@/context/workspace';
import { isDemo } from '@/lib/demo';
import { t, translate } from '@/lib/i18n';
import { canManageMembers } from '@/lib/roles';
import type { AiStatus } from '@/lib/types';
import { isPreparing, useAi, useAiMutations } from './queries';

/** Koneksi Gemini milik workspace. Kunci yang tersimpan tidak pernah dikirim balik; yang tampil hanya akhirannya. */
export function AiCard() {
  const { data: ai } = useAi();
  const canEdit = canManageMembers(useCurrentWorkspace().role) && !isDemo;
  if (!ai) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('AI connection')}</CardTitle>
        {ai.connection ? (
          <Badge className="bg-success-soft text-success">{t('Connected')}</Badge>
        ) : (
          <Badge>{t('Not connected')}</Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {t('DocuMind uses Google Gemini to answer questions, write summaries, and search by meaning.')}
        </p>
        {ai.connection && <Connected ai={ai} canEdit={canEdit} />}
        {canEdit ? (
          <KeyForm replacing={!!ai.connection} />
        ) : (
          !ai.connection &&
          !isDemo && <p className="text-sm text-muted-foreground">{t('Only Owners and Admins can connect Gemini.')}</p>
        )}
      </CardContent>
    </Card>
  );
}

function Connected({ ai, canEdit }: { ai: AiStatus; canEdit: boolean }) {
  const { disconnect } = useAiMutations();
  const [asking, setAsking] = useState(false);
  const { connection, passages } = ai;
  if (!connection) return null;
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-muted p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{t('Key ending in {hint}', { hint: connection.hint })}</p>
          <p className="text-[13px] text-muted-foreground">
            {t('Added by {name}', { name: connection.connectedBy?.name ?? t('Former member') })}
          </p>
        </div>
        {canEdit && (
          <Button variant="outline" size="sm" onClick={() => setAsking(true)}>
            {t('Disconnect')}
          </Button>
        )}
      </div>
      <p aria-live="polite" className="text-[13px] text-muted-foreground">
        {isPreparing(ai)
          ? t('Preparing search by meaning: {ready} of {total} passages', passages)
          : t('{ready} of {total} passages can be found by meaning.', passages)}
      </p>
      {connection.error && (
        <p role="alert" className="text-[13px] text-danger">
          {translate(connection.error)}
        </p>
      )}
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => disconnect.mutateAsync()}
        title={t('Disconnect Gemini?')}
        description={t('The key is deleted from DocuMind. Search keeps working with exact words.')}
        confirmLabel={t('Disconnect')}
      />
    </div>
  );
}

function KeyForm({ replacing }: { replacing: boolean }) {
  const { connect } = useAiMutations();
  const [key, setKey] = useState('');

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        connect.mutate(key.trim(), {
          onSuccess: () => {
            setKey('');
            toast.success(t('Gemini connected'));
          },
        });
      }}
    >
      <FormError message={connect.error?.message ?? ''} />
      <div className="flex gap-3 rounded-xl border border-border p-4 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" />
        <div>
          <p className="font-semibold">{t('On a free Gemini key, Google may use what you send')}</p>
          <p className="mt-1 text-muted-foreground">
            {t(
              'Document text, questions, and searches go to Google. Use sample documents only, or a paid key for private files.',
            )}
          </p>
        </div>
      </div>
      <Field
        label={replacing ? t('Replace the Gemini API key') : t('Gemini API key')}
        htmlFor="gemini-key"
        hint={t('The key is tested, then stored encrypted. Nobody can read it back.')}
      >
        {/* Bukan kolom password akun: browser tidak perlu menawarkan untuk menyimpannya. */}
        <Input
          id="gemini-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" loading={connect.isPending} disabled={!key.trim()}>
          {replacing ? t('Replace key') : t('Connect Gemini')}
        </Button>
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="text-[13px] font-semibold text-primary hover:underline"
        >
          {t('Get a key from Google AI Studio')}
        </a>
      </div>
    </form>
  );
}
