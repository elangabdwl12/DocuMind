import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCurrentWorkspace } from '@/context/workspace';
import { documentsKey, foldersKey, isPending, useDocuments } from '@/features/documents/queries';
import { notificationsKey } from '@/features/notifications/queries';
import { api, ApiError } from '@/lib/api';
import { DEMO_UPLOAD_OFF, isDemo } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { MAX_FILE_BYTES } from '@/lib/limits';
import type { Doc } from '@/lib/types';

const MAX_PARALLEL = 2;

interface Job {
  file: File;
  workspaceId: string;
  folderId: string | null;
}

interface Uploads {
  /** Kemajuan kirim (0 sampai 1) per id dokumen, hanya untuk berkas yang dikirim dari tab ini. */
  progress: Record<string, number>;
  add: (files: Iterable<File>, folderId: string | null) => void;
}

const UploadsContext = createContext<Uploads | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useUploads() {
  const value = useContext(UploadsContext);
  if (!value) throw new Error('useUploads harus dipakai di dalam UploadsProvider');
  return value;
}

/** Berada di kerangka aplikasi, bukan di halaman Dokumen, jadi unggahan tetap berjalan saat pindah halaman. */
export function UploadsProvider({ children }: { children: React.ReactNode }) {
  const { id: workspaceId } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const jobs = useRef<Job[]>([]);
  const running = useRef(0);

  // Dokumen yang selesai dibaca mengirim pemberitahuan, jadi lonceng dimuat ulang saat jumlahnya berubah.
  const pending = useDocuments().data?.filter(isPending).length;
  const before = useRef(pending);
  useEffect(() => {
    if (before.current !== undefined && pending !== before.current) {
      void queryClient.invalidateQueries({ queryKey: notificationsKey(workspaceId) });
    }
    before.current = pending;
  }, [pending, queryClient, workspaceId]);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const upload = async ({ file, workspaceId: workspace, folderId }: Job) => {
    const base = `/workspaces/${workspace}/documents`;
    const refresh = () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsKey(workspace) }),
        queryClient.invalidateQueries({ queryKey: foldersKey(workspace) }),
      ]);
    let id = '';
    try {
      const name = file.name.replace(/\.pdf$/i, '').slice(0, 120);
      id = (await api.post<Doc>(base, { name, sizeBytes: file.size, folderId })).id;
      setProgress((all) => ({ ...all, [id]: 0 }));
      void refresh();
      await api.upload(`${base}/${id}/file`, file, (part) => setProgress((all) => ({ ...all, [id]: part })));
    } catch (error) {
      // 404 setelah izin diberikan berarti dokumennya dihapus saat dikirim: itu pilihan pengguna, bukan kesalahan.
      if (!(id && error instanceof ApiError && error.status === 404)) {
        toast.error(file.name, { description: (error as Error).message });
      }
    } finally {
      await refresh();
      setProgress(({ [id]: _, ...rest }) => rest);
    }
  };

  const next = () => {
    while (running.current < MAX_PARALLEL && jobs.current.length) {
      running.current += 1;
      void upload(jobs.current.shift()!).finally(() => {
        running.current -= 1;
        next();
      });
    }
    setBusy(running.current > 0);
  };

  const add = (files: Iterable<File>, folderId: string | null) => {
    if (isDemo) return void toast.info(t(DEMO_UPLOAD_OFF));
    for (const file of files) {
      const problem = !/\.pdf$/i.test(file.name)
        ? t('Only PDF files can be uploaded')
        : file.size === 0
          ? t('This file is empty')
          : file.size > MAX_FILE_BYTES
            ? t('A PDF can be at most 10 MB')
            : null;
      if (problem) toast.error(file.name, { description: problem });
      else jobs.current.push({ file, workspaceId, folderId });
    }
    next();
  };

  return <UploadsContext value={{ progress, add }}>{children}</UploadsContext>;
}
