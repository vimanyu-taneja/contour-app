/**
 * Button.tsx
 *
 * Core button primitive for Contour.
 * Precision Studio aesthetic - crisp, minimal, intentional.
 */

import { forwardRef, ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

function getVariantClasses(variant: ButtonVariant): string {
  switch (variant) {
    case 'primary':
      return `
        bg-accent text-white
        hover:bg-accent-strong
        active:scale-[0.98]
        disabled:opacity-40
        shadow-subtle
      `;
    case 'secondary':
      return `
        bg-surface text-text
        border border-border
        hover:bg-surface-muted hover:border-border-strong
        active:scale-[0.98]
        disabled:opacity-40
      `;
    case 'ghost':
      return `
        bg-transparent text-text-muted
        hover:bg-surface-muted hover:text-text
        active:bg-surface-muted
        disabled:opacity-40
      `;
    case 'danger':
      return `
        bg-danger text-white
        hover:bg-danger-muted
        active:scale-[0.98]
        disabled:opacity-40
        shadow-subtle
      `;
    default:
      return '';
  }
}

function getSizeClasses(size: ButtonSize): string {
  switch (size) {
    case 'sm':
      return 'h-7 px-2.5 text-xs gap-1.5';
    case 'md':
      return 'h-8 px-3 text-sm gap-2';
    case 'lg':
      return 'h-9 px-4 text-sm gap-2';
    default:
      return '';
  }
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={`
          inline-flex items-center justify-center
          font-medium font-ui
          rounded-sharp
          transition-all duration-100 ease-out
          focus-visible:outline-none focus-visible:shadow-focus
          select-none
          cursor-pointer
          disabled:cursor-not-allowed
          ${getVariantClasses(variant)}
          ${getSizeClasses(size)}
          ${className}
        `.replace(/\s+/g, ' ').trim()}
        {...props}
      >
        {isLoading ? (
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 border-[1.5px] border-current border-t-transparent rounded-full animate-spin" />
            <span>{children}</span>
          </span>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

export default Button;
