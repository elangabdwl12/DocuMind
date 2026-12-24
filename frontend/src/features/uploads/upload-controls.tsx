import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Upload } from 'lucide-react';
import { Glow } from '@/components/glow';
import { EASE } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { DocumentIcon } from '@/features/documents/document-icon';
import { isDemo } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { useUploads } from './uploads';

export function UploadButton({ folderId }: { folderId: string | null }) {
  const { add } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        aria-label={t('Choose PDF files')}
        onChange={(e) => {
          add(e.target.files ?? [], folderId);
          e.target.value = ''; // berkas yang sama bisa dipilih lagi
        }}
      />
      <Button onClick={() => (isDemo ? add([], folderId) : input.current?.click())}>
        <Upload /> {t('Upload PDF')}
      </Button>
    </>
  );
}

const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

/** Seluruh halaman menjadi tempat menjatuhkan berkas; petunjuknya baru muncul saat berkas diseret masuk. */
export function DropZone({ folderId, folderName }: { folderId: string | null; folderName?: string }) {
  const { add } = useUploads();
  const [over, setOver] = useState(false);
  const drop = useRef<(files: FileList) => void>(null);
  useEffect(() => {
    drop.current = (files) => add(files, folderId);
  });

  useEffect(() => {
    // dragenter dan dragleave terpicu di setiap elemen yang dilewati, jadi dihitung masuk dan keluarnya.
    let depth = 0;
    const handlers = {
      dragenter: (e: DragEvent) => {
        if (hasFiles(e) && ++depth === 1) setOver(true);
      },
      dragleave: (e: DragEvent) => {
        if (hasFiles(e) && --depth === 0) setOver(false);
      },
      // Tanpa preventDefault, browser membuka PDF-nya dan meninggalkan aplikasi.
      dragover: (e: DragEvent) => hasFiles(e) && e.preventDefault(),
      drop: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth = 0;
        setOver(false);
        drop.current?.(e.dataTransfer!.files);
      },
    };
    for (const [type, handler] of Object.entries(handlers)) window.addEventListener(type, handler as EventListener);
    return () => {
      for (const [type, handler] of Object.entries(handlers)) {
        window.removeEventListener(type, handler as EventListener);
      }
    };
  }, []);

  return (
    <AnimatePresence>
      {over && (
        <motion.div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-6 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-3xl bg-[#7a2e7e] px-8 py-12 text-center text-white shadow-lift"
            initial={{ scale: 0.94, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <Glow tone="vivid" />
            <DocumentIcon className="relative h-16 w-[53px]" />
            <p className="relative mt-5 text-xl font-extrabold tracking-tight">
              {folderName ? t('Drop to add to {folder}', { folder: folderName }) : t('Drop to upload')}
            </p>
            <p className="relative mt-1.5 text-sm text-white/90">{t('PDF up to 10 MB and 100 pages.')}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
