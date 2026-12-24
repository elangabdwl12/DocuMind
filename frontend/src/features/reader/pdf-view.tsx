import 'react-pdf/dist/Page/TextLayer.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';
import { EASE, prefersReducedMotion } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { t } from '@/lib/i18n';
import type { Chunk } from '@/lib/types';

// Harus di berkas yang sama dengan <Document>, sesuai petunjuk react-pdf.
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

/** Disalin dari pdfjs-dist oleh vite.config.ts: huruf Asia, huruf standar, dan gambar hasil pemindai. */
const OPTIONS = {
  cMapUrl: '/pdfjs/cmaps/',
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  wasmUrl: '/pdfjs/wasm/',
};

const ZOOM = [0.6, 0.8, 1, 1.25, 1.5, 2];
const MAX_WIDTH = 820;
const PADDING = 20;

interface Size {
  width: number;
  height: number;
}

/** PDF asli dengan sorotan di atasnya. Hanya halaman di sekitar layar yang digambar, jadi 100 halaman tetap ringan. */
export function PdfView({ url, highlight }: { url: string; highlight: Chunk | null }) {
  const pane = useRef<HTMLDivElement>(null);
  const [paneWidth, setPaneWidth] = useState(0);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [current, setCurrent] = useState(1);
  const [zoom, setZoom] = useState(2);
  const [failed, setFailed] = useState(false);
  const file = useMemo(() => ({ url, withCredentials: true }), [url]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setPaneWidth(entry.contentRect.width));
    observer.observe(pane.current!);
    return () => observer.disconnect();
  }, []);

  const width = Math.min(paneWidth, MAX_WIDTH) * ZOOM[zoom];
  const ready = sizes.length > 0 && width > 0;

  const slot = useCallback((page: number) => pane.current?.querySelector<HTMLElement>(`[data-page="${page}"]`), []);

  // Gulir sampai kalimat yang disorot berada di sepertiga atas panel.
  useEffect(() => {
    const target = highlight && ready && slot(highlight.page);
    if (!target) return;
    const top = target.offsetTop + highlight.rects[0][1] * target.offsetHeight - pane.current!.clientHeight * 0.3;
    pane.current!.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [highlight, ready, slot]);

  const onScroll = () => {
    const { scrollTop, clientHeight } = pane.current!;
    const middle = scrollTop + clientHeight / 2;
    let page = 1;
    while (page < sizes.length && slot(page + 1)!.offsetTop <= middle) page += 1;
    setCurrent(page);
  };

  return (
    <>
      <div className="flex min-h-[50px] items-center justify-between border-b border-border pl-[18px] pr-2">
        <span className="text-[13.5px] font-semibold tabular-nums">
          {sizes.length > 0 && t('Page {n} of {total}', { n: current, total: sizes.length })}
        </span>
        <span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('Zoom out')}
            disabled={zoom === 0}
            onClick={() => setZoom(zoom - 1)}
          >
            <Minus />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('Zoom in')}
            disabled={zoom === ZOOM.length - 1}
            onClick={() => setZoom(zoom + 1)}
          >
            <Plus />
          </Button>
        </span>
      </div>
      <div
        ref={pane}
        onScroll={onScroll}
        tabIndex={0}
        role="region"
        aria-label={t('Document pages')}
        data-lenis-prevent
        className="relative flex-1 overflow-auto bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        style={{ padding: PADDING }}
      >
        {failed ? (
          <p role="alert" className="py-16 text-center text-sm text-muted-foreground">
            {t('This PDF cannot be shown.')}
          </p>
        ) : (
          <Document
            file={file}
            options={OPTIONS}
            // Bawaannya Suspense, yang menyembunyikan seluruh panel setiap kali satu halaman baru dimuat.
            suspense={false}
            className="flex min-w-fit flex-col items-center gap-5"
            loading={<Skeleton className="h-[70vh] w-full max-w-[820px]" />}
            error={null}
            onLoadError={() => setFailed(true)}
            onSourceError={() => setFailed(true)}
            // Bawaannya membuka kotak dialog browser untuk meminta password.
            onPassword={() => setFailed(true)}
            onLoadSuccess={async (pdf) => {
              const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
              setSizes(
                pages.map((page) => page.getViewport({ scale: 1 })).map(({ width, height }) => ({ width, height })),
              );
            }}
          >
            {ready &&
              sizes.map((size, i) => (
                <PageSlot
                  key={i}
                  page={i + 1}
                  width={width}
                  height={(width * size.height) / size.width}
                  highlight={highlight?.page === i + 1 ? highlight : null}
                />
              ))}
          </Document>
        )}
      </div>
    </>
  );
}

function PageSlot({
  page,
  width,
  height,
  highlight,
}: {
  page: number;
  width: number;
  height: number;
  highlight: Chunk | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: ref.current!.closest('[data-lenis-prevent]'),
      rootMargin: '800px 0px',
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-page={page}
      className="relative shrink-0 bg-white shadow-card [color-scheme:light]"
      style={{ width, height }}
    >
      {near && (
        <Page
          pageNumber={page}
          width={width}
          devicePixelRatio={Math.min(window.devicePixelRatio, 2)}
          renderAnnotationLayer={false} // tautan dan formulir dari berkas tidak tepercaya tidak diaktifkan
          loading={null}
          error={null}
        />
      )}
      {highlight && <Highlight key={highlight.id} rects={highlight.rects} />}
    </div>
  );
}

/** Stabilo yang ditarik dari kiri ke kanan, baris demi baris. */
function Highlight({ rects }: { rects: Chunk['rects'] }) {
  return (
    <div aria-hidden="true" data-testid="highlight" className="pointer-events-none absolute inset-0 mix-blend-multiply">
      {rects.map(([left, top, width, height], i) => (
        <motion.span
          key={i}
          className="absolute origin-left rounded-[3px] bg-mark"
          style={{
            left: `calc(${left * 100}% - 3px)`,
            top: `calc(${top * 100}% - 2px)`,
            width: `calc(${width * 100}% + 6px)`,
            height: `calc(${height * 100}% + 4px)`,
          }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 0.25 + i * 0.08, duration: 0.4, ease: EASE }}
        />
      ))}
    </div>
  );
}
