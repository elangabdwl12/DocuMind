import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import type { Doc } from '@/lib/types';
import { useDocumentMutations, useFolders } from './queries';

const splitTags = (text: string) =>
  text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name must be at most 120 characters'),
  folderId: z.string(),
  tags: z
    .string()
    .refine((v) => splitTags(v).length <= 8, 'A document can have at most 8 labels')
    .refine((v) => splitTags(v).every((tag) => tag.length <= 24), 'Labels must be at most 24 characters'),
});
type FormValues = z.infer<typeof schema>;

/** Ubah nama, folder, dan label dokumen. */
export function EditDocumentDialog({ doc, onClose }: { doc: Doc | null; onClose: () => void }) {
  return (
    <Dialog open={!!doc} onOpenChange={(open) => !open && onClose()}>
      {doc && (
        <DialogContent title={t('Edit document')}>
          <DocumentForm doc={doc} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function DocumentForm({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const folders = useFolders();
  const { update } = useDocumentMutations();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: doc.name, folderId: doc.folder?.id ?? '', tags: doc.tags.join(', ') },
  });

  const onSubmit = async ({ name, folderId, tags }: FormValues) => {
    setServerError('');
    try {
      await update.mutateAsync({ id: doc.id, name, folderId: folderId || null, tags: splitTags(tags) });
      toast.success(t('Document updated'));
      onDone();
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <Field label={t('Name')} htmlFor="doc-name" error={errors.name?.message}>
        <Input id="doc-name" aria-invalid={!!errors.name} {...register('name')} />
      </Field>
      <Field label={t('Folder')} htmlFor="doc-folder">
        <Select id="doc-folder" className="h-11" {...register('folderId')}>
          <option value="">{t('No folder')}</option>
          {/* Folder yang sedang dipakai selalu ada di pilihan, juga sebelum daftar folder selesai dimuat. */}
          {(folders.data ?? (doc.folder ? [doc.folder] : [])).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label={t('Labels')}
        htmlFor="doc-tags"
        error={errors.tags?.message}
        hint={t('Separate labels with commas, for example: Signed, 2026')}
      >
        <Input id="doc-tags" aria-invalid={!!errors.tags} {...register('tags')} />
      </Field>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline">{t('Cancel')}</Button>
        </DialogClose>
        <Button type="submit" loading={isSubmitting}>
          {t('Save')}
        </Button>
      </div>
    </form>
  );
}

export function DeleteDocumentDialog({ doc, onClose }: { doc: Doc | null; onClose: () => void }) {
  const { remove } = useDocumentMutations();
  return (
    <ConfirmDialog
      open={!!doc}
      onClose={onClose}
      title={t('Delete "{name}"?', { name: doc?.name ?? '' })}
      description={t('This cannot be undone.')}
      confirmLabel={t('Delete document')}
      onConfirm={async () => {
        await remove.mutateAsync(doc!.id);
        toast.success(t('Document deleted'));
      }}
    />
  );
}
