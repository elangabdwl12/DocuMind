import { Link } from 'react-router';
import { motion } from 'motion/react';
import { Glow } from '@/components/glow';
import { EASE } from '@/components/motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { readerPath } from '@/features/documents/queries';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Insights } from '@/lib/types';

const RADIUS = 53;

export function SourceShare({ sourced, total }: { sourced: number; total: number }) {
  // Dibulatkan ke bawah: 100% hanya jika benar-benar semuanya.
  const percent = `${Math.floor((sourced / total) * 100)}%`;
  return (
    <Card className="relative overflow-hidden">
      <Glow />
      <div className="relative flex h-full flex-col">
        <CardHeader>
          <div>
            <CardTitle>{t('Answers with a source')}</CardTitle>
            <p className="text-[13px] text-muted-foreground">{t('Last 14 days')}</p>
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 items-center gap-5">
          <svg viewBox="0 0 128 128" className="size-32 shrink-0" role="img" aria-label={percent}>
            <circle cx="64" cy="64" r={RADIUS} fill="none" stroke="var(--surface)" strokeWidth="13" />
            {sourced > 0 && (
              <motion.circle
                cx="64"
                cy="64"
                r={RADIUS}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="13"
                strokeLinecap={sourced === total ? 'butt' : 'round'}
                transform="rotate(-90 64 64)"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: sourced / total }}
                transition={{ duration: 1, delay: 0.2, ease: EASE }}
              />
            )}
            <text x="64" y="73" textAnchor="middle" fontSize="27" fontWeight="800" fill="currentColor">
              {percent}
            </text>
          </svg>
          <p className="text-[13.5px] text-muted-foreground">
            {t('{sourced} of {total} answers point to a page.', {
              sourced: formatNumber(sourced),
              total: formatNumber(total),
            })}{' '}
            {sourced < total && t('An answer has no source when nothing was found in the documents.')}
          </p>
        </CardContent>
      </div>
    </Card>
  );
}

export function MostCited({ documents }: { documents: Insights['cited'] }) {
  const most = documents[0]?.answers ?? 1;
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div>
          <CardTitle>{t('Most cited documents')}</CardTitle>
          <p className="text-[13px] text-muted-foreground">{t('Answers that used them, last 14 days')}</p>
        </div>
      </CardHeader>
      <CardContent>
        {documents.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('No answer has used a document yet.')}</p>
        )}
        <ol className="flex flex-col gap-1">
          {documents.map(({ id, name, answers }, i) => (
            <li key={id}>
              <Link
                to={readerPath(id)}
                aria-label={t('{name}, answers: {n}', { name, n: answers })}
                className="-mx-2 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-2 text-sm transition-colors hover:bg-muted sm:grid-cols-[210px_1fr_auto]"
              >
                <span className="truncate font-semibold">{name}</span>
                <span aria-hidden="true" className="h-2.5 max-sm:order-last max-sm:col-span-2">
                  <motion.span
                    className="block h-full rounded-r-[4px] bg-primary"
                    initial={{ width: 0 }}
                    animate={{ width: `${(answers / most) * 100}%` }}
                    transition={{ duration: 0.8, delay: 0.25 + i * 0.07, ease: EASE }}
                  />
                </span>
                <b className="w-8 text-right tabular-nums">{formatNumber(answers)}</b>
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
