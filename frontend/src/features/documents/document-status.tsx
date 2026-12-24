import { RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useUploads } from '@/features/uploads/uploads';
import { t, translate } from '@/lib/i18n';
import type { Doc } from '@/lib/types';
import { useDocumentMutations } from './queries';

/** Badge singkat tanpa rincian. */
export function DocumentStatusBadge({ doc }: { doc: Doc }) {
  if (doc.status === 'READY') return <Badge className="bg-success-soft text-success">{t('Ready')}</Badge>;
  if (doc.status === 'FAILED') return <Badge className="bg-danger-soft text-danger">{t('Can’t be read')}</Badge>;
  return <Badge>{doc.status === 'UPLOADING' ? t('Uploading') : t('Reading')}</Badge>;
}

/** Status lengkap: kemajuan saat diproses, alasan dan tombol coba lagi saat gagal. */
export function DocumentStatus({ doc, className }: { doc: Doc; className?: string }) {
  const { progress } = useUploads();
  const { retry } = useDocumentMutations();

  if (doc.status === 'UPLOADING' || doc.status === 'READING') {
    const part = doc.status === 'UPLOADING' ? progress[doc.id] : undefined;
    const percent = part === undefined ? null : Math.round(part * 100);
    return (
      <div className={className}>
        <p className="text-[13px] text-foreground" aria-live="polite">
          {doc.status === 'READING' ? t('Reading the text') : t('Uploading')}
          {percent !== null && <span className="tabular-nums"> {percent}%</span>}
        </p>
        <div className="mt-1.5 h-1.5 max-w-44 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {percent === null ? (
            <div className="dm-progress h-full w-2/5 rounded-full bg-primary" />
          ) : (
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-200"
              style={{ width: `${percent}%` }}
            />
          )}
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      <DocumentStatusBadge doc={doc} />
      {doc.error && <p className="mt-1 text-xs text-muted-foreground">{translate(doc.error)}</p>}
      {doc.canRetry && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          loading={retry.isPending}
          onClick={() => retry.mutate(doc.id, { onError: (e) => toast.error(e.message) })}
        >
          <RotateCw /> {t('Try again')}
        </Button>
      )}
    </div>
  );
}
