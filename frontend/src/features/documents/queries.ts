import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Doc, DocWithText, Folder } from '@/lib/types';

export const documentsKey = (workspaceId: string) => ['documents', workspaceId] as const;
export const foldersKey = (workspaceId: string) => ['folders', workspaceId] as const;

/** Mencari isi dokumen, bukan namanya. */
export const searchPath = (query: string) => `/search?${new URLSearchParams({ q: query })}`;

export const readerPath = (id: string) => `/documents/${id}`;

/** Ruang baca, langsung ke satu bagian teks. */
export const passagePath = (id: string, chunk: string) => `${readerPath(id)}?passage=${chunk}`;

/** Masih dikirim atau dibaca, jadi statusnya akan berubah sendiri. */
export const isPending = (doc: Doc) => doc.status === 'UPLOADING' || doc.status === 'READING';
const POLL_MS = 1500;

/** Terbaru lebih dulu. */
export function useDocuments() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: documentsKey(id),
    queryFn: () => api.get<Doc[]>(`/workspaces/${id}/documents`),
    refetchInterval: ({ state }) => state.data?.some(isPending) && POLL_MS,
  });
}

/** Satu dokumen beserta teksnya. */
export function useDocument(doc: string) {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: [...documentsKey(id), doc],
    queryFn: () => api.get<DocWithText>(`/workspaces/${id}/documents/${doc}`),
    refetchInterval: ({ state }) => !!state.data && isPending(state.data) && POLL_MS,
  });
}

export function useFolders() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: foldersKey(id),
    queryFn: () => api.get<Folder[]>(`/workspaces/${id}/folders`),
  });
}

export interface DocumentInput {
  name: string;
  folderId: string | null;
  tags: string[];
}

/** Perubahan dokumen mengubah jumlah isi folder, dan sebaliknya, jadi keduanya selalu dimuat ulang bersama. */
function useRefresh() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: documentsKey(id) }),
      queryClient.invalidateQueries({ queryKey: foldersKey(id) }),
    ]);
}

export function useDocumentMutations() {
  const { id } = useCurrentWorkspace();
  const base = `/workspaces/${id}/documents`;
  const onSuccess = useRefresh();
  return {
    update: useMutation({
      mutationFn: ({ id: doc, ...input }: DocumentInput & { id: string }) => api.patch<Doc>(`${base}/${doc}`, input),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (doc: string) => api.delete(`${base}/${doc}`), onSuccess }),
    retry: useMutation({ mutationFn: (doc: string) => api.post<Doc>(`${base}/${doc}/read`), onSuccess }),
  };
}

export function useFolderMutations() {
  const { id } = useCurrentWorkspace();
  const base = `/workspaces/${id}/folders`;
  const onSuccess = useRefresh();
  return {
    create: useMutation({ mutationFn: (name: string) => api.post<Folder>(base, { name }), onSuccess }),
    rename: useMutation({
      mutationFn: ({ id: folder, name }: { id: string; name: string }) =>
        api.patch<Folder>(`${base}/${folder}`, { name }),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (folder: string) => api.delete(`${base}/${folder}`), onSuccess }),
  };
}
