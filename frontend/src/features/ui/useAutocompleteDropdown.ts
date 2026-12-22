import { useState, useEffect, useRef } from 'react';
import { centerDropdownItem } from '@/features/ui/autocompleteUtils';

export interface UseAutocompleteDropdownProps {
  selectedIndex: number;
  suggestionsLength: number;
}

/**
 * Scroll and hover state for the autocomplete suggestion dropdown.
 *
 * Keeps the highlighted suggestion centered inside the list whenever the
 * selection or the number of suggestions changes.
 *
 * @param props - Current `selectedIndex` and the total `suggestionsLength`.
 * @returns The hovered info index with its setter, plus the `containerRef` to
 * attach to the scrollable dropdown list.
 */
export const useAutocompleteDropdown = ({
  selectedIndex,
  suggestionsLength,
}: UseAutocompleteDropdownProps) => {
  const [activeInfoIndex, setActiveInfoIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    centerDropdownItem(containerRef.current, selectedIndex, suggestionsLength);
  }, [selectedIndex, suggestionsLength]);

  return {
    activeInfoIndex,
    setActiveInfoIndex,
    containerRef,
  };
};
