import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { FormError } from '@/components/auth/auth-layout';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import { t } from '@/lib/i18n';
import type { Folder } from '@/lib/types';
import { useFolderMutations } from './queries';

const schema = z.object({
  name: z.string().trim().min(1, 'Folder name is required').max(40, 'Folder name must be at most 40 characters'),
});

/** Folder baru, atau ganti nama jika folder diisi. */
export function FolderFormDialog({
  open,
  folder,
  onClose,
}: {
  open: boolean;
  folder?: Folder;
  onClose: (saved?: Folder) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent title={folder ? t('Rename folder') : t('New folder')}>
        <FolderForm folder={folder} onDone={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function FolderForm({ folder, onDone }: { folder?: Folder; onDone: (saved: Folder) => void }) {
  const { create, rename } = useFolderMutations();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { name: folder?.name ?? '' } });

  const onSubmit = async ({ name }: { name: string }) => {
    setServerError('');
    try {
      const saved = await (folder ? rename.mutateAsync({ id: folder.id, name }) : create.mutateAsync(name));
      toast.success(folder ? t('Folder renamed') : t('"{name}" created', { name }));
      onDone(saved);
    } catch (e) {
      setServerError((e as Error).message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FormError message={serverError} />
      <Field label={t('Folder name')} htmlFor="folder-name" error={errors.name?.message}>
        <Input
          id="folder-name"
          placeholder={t('Example: Contracts')}
          aria-invalid={!!errors.name}
          {...register('name')}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button variant="outline">{t('Cancel')}</Button>
        </DialogClose>
        <Button type="submit" loading={isSubmitting}>
          {folder ? t('Save') : t('Create folder')}
        </Button>
      </div>
    </form>
  );
}

export function DeleteFolderDialog({
  folder,
  onClose,
  onDeleted,
}: {
  folder: Folder | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { remove } = useFolderMutations();
  return (
    <ConfirmDialog
      open={!!folder}
      onClose={onClose}
      title={t('Delete folder "{name}"?', { name: folder?.name ?? '' })}
      description={t('The documents inside stay in the workspace, without a folder.')}
      confirmLabel={t('Delete folder')}
      onConfirm={async () => {
        await remove.mutateAsync(folder!.id);
        toast.success(t('Folder deleted'));
        onDeleted();
      }}
    />
  );
}
