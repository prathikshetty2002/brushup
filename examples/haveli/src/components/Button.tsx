import type { ComponentProps } from 'react';

const styles = {
  primary: 'bg-laterite text-paper hover:bg-laterite-deep',
  secondary: 'border border-ink/20 bg-paper/80 text-ink hover:border-ink/50',
  light: 'bg-paper text-laterite-deep hover:bg-white',
} as const;

type Props = ComponentProps<'a'> & { variant?: keyof typeof styles };

export default function Button({ variant = 'primary', className = '', ...props }: Props) {
  return (
    <a
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
