import { useReducedMotion } from 'motion/react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDay } from '@/lib/format';
import type { Day } from './per-day';

interface DayChartProps {
  days: Day[];
  title: string;
  /** Kalimat untuk satu hari, misalnya "16 pages in 2 documents". */
  describe: (day: Day) => string;
}

/** Grafik batang per hari. Angkanya juga tersedia sebagai tabel untuk pembaca layar. */
export function DayChart({ days, title, describe }: DayChartProps) {
  const reduce = useReducedMotion();
  return (
    <>
      <div className="h-[200px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <XAxis
              dataKey="date"
              tickFormatter={(date: string) => formatDay(date)}
              interval="preserveStartEnd"
              minTickGap={28}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <YAxis
              width={30}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <Tooltip content={<DayTooltip describe={describe} />} cursor={{ fill: 'var(--surface)', stroke: 'none' }} />
            <Bar
              dataKey="value"
              fill="var(--accent)"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={!reduce}
              animationDuration={900}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatDay(d.date)}</th>
              <td>{describe(d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

interface DayTooltipProps extends Pick<DayChartProps, 'describe'> {
  active?: boolean;
  payload?: { payload: Day }[];
}

function DayTooltip({ active, payload, describe }: DayTooltipProps) {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-lift">
      <p className="font-semibold">{formatDay(day.date, true)}</p>
      <p className="mt-0.5 text-muted-foreground">{describe(day)}</p>
    </div>
  );
}
