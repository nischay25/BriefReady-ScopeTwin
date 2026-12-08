import type { ComponentProps } from 'react'

// The shadcn/ui textarea primitive with BriefReady's form styling.
export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={`text-area ${className}`} {...props} />
}
