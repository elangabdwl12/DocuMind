import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';

/** Salin teks ke papan klip; ikonnya berubah menjadi centang sebentar. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.error(t('Could not copy. Select the link and copy it yourself'));
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <Button variant="outline" size="icon" className="shrink-0" aria-label={label} onClick={() => void copy()}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={String(copied)}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.12 }}
          className={copied ? 'text-action' : undefined}
        >
          <Icon />
        </motion.span>
      </AnimatePresence>
      <span className="sr-only" role="status">
        {copied && t('Copied')}
      </span>
    </Button>
  );
}
