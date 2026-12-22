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

/**
 * Transition alias for the former `cn` name. New call sites should use `classNames`;
 * the alias will be removed once all call sites are migrated.
 */
export const cn = classNames;
