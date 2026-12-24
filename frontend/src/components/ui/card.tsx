import { motion, type HTMLMotionProps } from 'motion/react';
import { staggerItem } from '@/components/motion';
import { cn } from '@/lib/utils';

/**
 * Kartu dasar. Dibuat dengan motion.div + variants "staggerItem":
 * jika berada di dalam <Stagger>, kartu muncul berurutan; di tempat lain tampil biasa.
 */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <motion.div
      variants={staggerItem}
      className={cn('rounded-2xl border border-border/70 bg-card shadow-card', className)}
      {...(props as HTMLMotionProps<'div'>)}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center justify-between gap-3 px-5 pt-5', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-[15px] font-bold tracking-tight', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}
