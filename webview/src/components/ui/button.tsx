import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const variants = cva(
  'inline-flex items-center justify-center gap-1 rounded-md p-1.5 transition-colors disabled:opacity-40',
  {
    variants: {
      variant: { ghost: 'hover:bg-[var(--hover)]', primary: 'bg-[var(--accent)] text-[var(--on)]' },
    },
  },
)
export function Button({
  variant = 'ghost',
  asChild,
  className,
  ...props
}: ComponentProps<'button'> & { variant?: 'ghost' | 'primary', asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(variants({ variant }), className)} {...props} />
}
