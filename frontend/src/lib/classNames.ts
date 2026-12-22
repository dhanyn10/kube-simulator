import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges and resolves Tailwind CSS class names cleanly using `clsx` and `tailwind-merge`.
 *
 * @param inputs - Array of class names, conditional objects, or class strings.
 * @returns Combined string of merged Tailwind CSS classes without duplicate/conflicting utilities.
 */
export function classNames(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
