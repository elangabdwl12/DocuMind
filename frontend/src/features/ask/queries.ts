import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { documentsKey } from '@/features/documents/queries';
import { api } from '@/lib/api';
import { getLang } from '@/lib/i18n';
import type { DocSummary, DocWithText, Question, Source } from '@/lib/types';

type AskEvent =
  | { type: 'text'; text: string }
  | { type: 'source'; source: Source }
  | { type: 'done'; question: Question }
  | { type: 'error'; message: string };

/** Pertanyaan yang jawabannya sedang ditulis. */
export interface Draft {
  text: string;
  answer: string;
  sources: Source[];
}

/** Percakapan milik pengguna ini, tentang satu dokumen atau (null) semua dokumen. */
export function useConversation(documentId: string | null) {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const queryKey = ['questions', id, documentId] as const;
  const path = `/workspaces/${id}/questions`;
  const scope = documentId ? `?${new URLSearchParams({ documentId })}` : '';
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const running = useRef<AbortController | null>(null);
  // Halaman ditinggalkan: server ikut berhenti menulis.
  useEffect(() => () => running.current?.abort(), []);

  const history = { queryKey, queryFn: () => api.get<Question[]>(`${path}${scope}`) };
  const questions = useQuery(history);

  /** true jika terjawab. */
  const ask = async (text: string) => {
    if (running.current) return false;
    const controller = new AbortController();
    running.current = controller;
    setError('');
    setDraft({ text, answer: '', sources: [] });
    let answered = false;
    try {
      // Riwayat yang selesai dimuat belakangan akan menimpa jawaban baru, jadi ditunggu dulu.
      await queryClient.ensureQueryData(history);
      await api.stream<AskEvent>(
        path,
        { text, ...(documentId && { documentId }) },
        (event) => {
          if (event.type === 'text') setDraft((d) => d && { ...d, answer: d.answer + event.text });
          if (event.type === 'source') setDraft((d) => d && { ...d, sources: [...d.sources, event.source] });
          if (event.type === 'error') throw new Error(event.message);
          if (event.type === 'done') {
            answered = true;
            queryClient.setQueryData<Question[]>(queryKey, (old = []) => [...old, event.question]);
          }
        },
        controller.signal,
      );
      if (!answered) throw new Error('The answer stopped halfway. Ask again');
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    }
    running.current = null;
    setDraft(null);
    return answered;
  };

  const clear = useMutation({
    mutationFn: () => api.delete(`${path}${scope}`),
    onSuccess: () => queryClient.setQueryData<Question[]>(queryKey, []),
  });

  return { questions, draft, error, ask, clear };
}

export function useSummarize(documentId: string) {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<DocSummary>(`/workspaces/${id}/documents/${documentId}/summary`, { lang: getLang() }),
    onSuccess: (summary) =>
      queryClient.setQueryData<DocWithText>([...documentsKey(id), documentId], (doc) => doc && { ...doc, summary }),
  });
}
