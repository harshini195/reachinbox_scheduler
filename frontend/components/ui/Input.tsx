import { InputHTMLAttributes, TextareaHTMLAttributes, forwardRef } from 'react';
import clsx from 'clsx';

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: string };
type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string };

const fieldClasses =
  'w-full rounded-lg border border-transparent bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-1 focus:ring-brand-400';

export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, className, id, ...props }, ref) => (
  <div className="space-y-1">
    {label && (
      <label htmlFor={id} className="block text-xs font-medium text-slate-500">
        {label}
      </label>
    )}
    <input ref={ref} id={id} className={clsx(fieldClasses, className)} {...props} />
  </div>
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, className, id, ...props }, ref) => (
    <div className="space-y-1">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-500">
          {label}
        </label>
      )}
      <textarea ref={ref} id={id} className={clsx(fieldClasses, 'min-h-[120px] resize-y', className)} {...props} />
    </div>
  )
);
Textarea.displayName = 'Textarea';
