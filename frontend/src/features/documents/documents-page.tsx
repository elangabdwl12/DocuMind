import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Files, FolderPlus, MoreHorizontal, Pencil, Search, SearchX, Tag, Trash2, X } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { EASE } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { DropZone, UploadButton } from '@/features/uploads/upload-controls';
import { formatDate, formatBytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Doc, Folder } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DeleteDocumentDialog, EditDocumentDialog } from './document-dialogs';
import { DocumentIcon } from './document-icon';
import { DocumentStatus } from './document-status';
import { DeleteFolderDialog, FolderFormDialog } from './folder-dialogs';
import { readerPath, useDocuments, useFolders } from './queries';

/** Nilai ?folder= untuk dokumen yang belum punya folder. */
const NO_FOLDER = 'none';

/** Daftar dokumen. Saringan disimpan di alamat halaman, jadi bisa dibagikan dan tidak hilang saat dimuat ulang. */
export function DocumentsPage() {
  const documents = useDocuments();
  const folders = useFolders();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<Doc | null>(null);
  const [deleting, setDeleting] = useState<Doc | null>(null);

  const query = params.get('q') ?? '';
  const folderId = params.get('folder');
  const tag = params.get('tag');
  const setFilter = (key: 'q' | 'folder' | 'tag', value: string | null) =>
    setParams(
      (prev) => {
        if (value) prev.set(key, value);
        else prev.delete(key);
        return prev;
      },
      { replace: true },
    );

  const all = documents.data ?? [];
  const q = query.trim().toLowerCase();
  const visible = all.filter(
    (d) =>
      (!folderId || (d.folder?.id ?? NO_FOLDER) === folderId) &&
      (!tag || d.tags.includes(tag)) &&
      [d.name, ...d.tags].some((text) => text.toLowerCase().includes(q)),
  );
  const loaded = documents.data && folders.data;
  const error = documents.error ?? folders.error;
  // Unggahan masuk ke folder yang sedang dibuka.
  const target = folders.data?.find((f) => f.id === folderId);
  // Sebelum daftar folder dimuat, id dari alamat dipakai apa adanya; server yang memeriksanya.
  const uploadFolder = folders.data ? (target?.id ?? null) : folderId === NO_FOLDER ? null : folderId;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('Documents')}
        description={t('Every PDF in this workspace. Drop files anywhere on this page to add them.')}
        actions={<UploadButton folderId={uploadFolder} />}
      />
      <DropZone folderId={uploadFolder} folderName={target?.name} />
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error.message}
        </p>
      ) : !loaded ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label={t('Loading documents')}>
          <Skeleton className="h-10 w-full max-w-xl rounded-xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : (
        <>
          <FolderBar
            folders={folders.data}
            total={all.length}
            unfiled={all.filter((d) => !d.folder).length}
            selected={folderId}
            onSelect={(id) => setFilter('folder', id)}
          />
          {all.length === 0 ? (
            <Card>
              <EmptyState
                icon={Files}
                title={t('No documents yet')}
                description={t('Upload a PDF and DocuMind reads its text, page by page. Up to 10 MB and 100 pages.')}
                action={<UploadButton folderId={uploadFolder} />}
              />
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label={t('Filter by name or label')}
                    placeholder={t('Filter by name or label')}
                    value={query}
                    onChange={(e) => setFilter('q', e.target.value)}
                    className="h-10 pl-9"
                  />
                </div>
                {tag && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFilter('tag', null)}
                    aria-label={t('Remove label filter {tag}', { tag })}
                  >
                    <Tag /> {tag} <X />
                  </Button>
                )}
              </div>
              {visible.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={SearchX}
                    title={t('No document matches')}
                    description={t('Try another word, folder, or label.')}
                    action={
                      <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
                        {t('Clear filters')}
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <DocumentList
                  docs={visible}
                  onTag={(value) => setFilter('tag', value)}
                  onEdit={setEditing}
                  onDelete={setDeleting}
                />
              )}
            </>
          )}
        </>
      )}
      <EditDocumentDialog doc={editing} onClose={() => setEditing(null)} />
      <DeleteDocumentDialog doc={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function FolderBar({
  folders,
  total,
  unfiled,
  selected,
  onSelect,
}: {
  folders: Folder[];
  total: number;
  unfiled: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [form, setForm] = useState<{ folder?: Folder } | null>(null);
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const current = folders.find((f) => f.id === selected);
  const chips = [
    { id: null, name: t('All'), count: total },
    ...folders.map((f) => ({ id: f.id, name: f.name, count: f.documentCount })),
    ...(unfiled ? [{ id: NO_FOLDER, name: t('No folder'), count: unfiled }] : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label={t('Folders')} className="flex flex-wrap gap-2">
        {chips.map(({ id, name, count }) => {
          const active = selected === id;
          return (
            <button
              key={id ?? 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(id)}
              className={cn(
                'relative h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                active ? 'border-transparent text-background' : 'border-border bg-card hover:border-primary',
              )}
            >
              {active && (
                <motion.span
                  layoutId="folder-active"
                  className="absolute -inset-px rounded-full bg-foreground"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                {name} <span className="tabular-nums opacity-70">{count}</span>
              </span>
            </button>
          );
        })}
      </div>
      {current?.canManage && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={t('Actions for folder {name}', { name: current.name })}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => setForm({ folder: current })}>
              <Pencil /> {t('Rename folder')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDeleting(current)}>
              <Trash2 /> {t('Delete folder')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button variant="ghost" size="sm" onClick={() => setForm({})}>
        <FolderPlus /> {t('New folder')}
      </Button>
      <FolderFormDialog open={!!form} folder={form?.folder} onClose={() => setForm(null)} />
      <DeleteFolderDialog folder={deleting} onClose={() => setDeleting(null)} onDeleted={() => onSelect(null)} />
    </div>
  );
}

/** Kolom di layar lebar; di layar sempit setiap baris menumpuk menjadi kartu. */
const COLUMNS = 'lg:grid lg:grid-cols-[minmax(0,2.4fr)_1fr_0.6fr_1.5fr_1fr_2.5rem] lg:items-center lg:gap-4';

function DocumentList({
  docs,
  onTag,
  onEdit,
  onDelete,
}: {
  docs: Doc[];
  onTag: (tag: string) => void;
  onEdit: (doc: Doc) => void;
  onDelete: (doc: Doc) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div
        aria-hidden="true"
        className={cn('hidden border-b border-border px-5 py-3 text-xs font-medium text-muted-foreground', COLUMNS)}
      >
        <span>{t('Name')}</span>
        <span>{t('Folder')}</span>
        <span>{t('Pages')}</span>
        <span>{t('Status')}</span>
        <span>{t('Added')}</span>
      </div>
      <ul aria-label={t('Documents')} className="divide-y divide-border">
        {/* popLayout: baris yang tersaring keluar, baris lain meluncur mengisi tempatnya. */}
        <AnimatePresence mode="popLayout" initial={false}>
          {docs.map((d) => (
            <motion.li
              key={d.id}
              layout="position"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              className={cn('relative px-5 py-4 transition-colors hover:bg-muted/50', COLUMNS)}
            >
              <div className="flex min-w-0 items-start gap-3 pr-10 lg:items-center lg:pr-0">
                <DocumentIcon />
                <div className="min-w-0">
                  <h2 className="break-words text-sm font-semibold">
                    <Link to={readerPath(d.id)} className="hover:text-primary hover:underline">
                      {d.name}
                    </Link>
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">{formatBytes(d.sizeBytes)}</span>
                    {d.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onTag(tag)}
                        aria-label={t('Show documents labeled {tag}', { tag })}
                        className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:underline"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 pl-[42px] text-[13px] text-muted-foreground lg:contents">
                <span className="lg:text-sm lg:text-foreground">{d.folder?.name ?? t('No folder')}</span>
                <span className="tabular-nums lg:text-sm lg:text-foreground">
                  {d.pageCount ?? '–'}
                  <span className="lg:sr-only"> {t('pages')}</span>
                </span>
                <DocumentStatus doc={d} className="max-lg:order-last max-lg:w-full" />
                <span>
                  {formatDate(d.createdAt)}
                  <span className="block max-lg:hidden">{d.uploadedBy?.name ?? t('Former member')}</span>
                </span>
              </div>
              {d.canManage && (
                <div className="max-lg:absolute max-lg:right-3 max-lg:top-3 lg:col-start-6">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={t('Actions for {name}', { name: d.name })}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => onEdit(d)}>
                        <Pencil /> {t('Edit details')}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onDelete(d)}>
                        <Trash2 /> {t('Delete')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Card>
  );
}
