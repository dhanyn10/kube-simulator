import React, { useState, useRef } from 'react';
import { X } from 'lucide-react';
import { classNames } from '@/lib/utils';
import type { ComponentOption } from '@/features/ui/formTypes';

export type { ComponentOption } from '@/features/ui/formTypes';

export type ComponentSectionAccentColor = 'teal' | 'indigo' | 'rose';

export interface ConfigMapComponentSectionProps {
  readonly attachedComponents: readonly ComponentOption[];
  readonly availableComponents: readonly ComponentOption[];
  readonly onRemoveComponent: (componentId: string) => void;
  readonly onAttachComponent: (component: ComponentOption) => void;
  readonly isDark: boolean;
  readonly accentColor?: ComponentSectionAccentColor;
}

const getContainerBorderClass = (isFocused: boolean, isDark: boolean, accent: ComponentSectionAccentColor): string => {
  if (isFocused) {
    if (accent === 'rose') return 'ring-2 ring-rose-500/50 border-rose-500';
    if (accent === 'indigo') return 'ring-2 ring-indigo-500/50 border-indigo-500';
    return 'ring-2 ring-teal-500/50 border-teal-500';
  }
  if (isDark) return 'border-slate-800 bg-slate-950';
  return 'border-slate-300 bg-white';
};

const getSuggestionItemClass = (isSelected: boolean, isDark: boolean, accent: ComponentSectionAccentColor): string => {
  if (isSelected) {
    if (isDark) {
      if (accent === 'rose') return 'bg-rose-600/30 text-rose-200';
      if (accent === 'indigo') return 'bg-indigo-600/30 text-indigo-200';
      return 'bg-teal-600/30 text-teal-200';
    }
    if (accent === 'rose') return 'bg-rose-50 text-rose-800';
    if (accent === 'indigo') return 'bg-indigo-50 text-indigo-800';
    return 'bg-teal-50 text-teal-800';
  }
  if (isDark) return 'hover:bg-slate-800 text-slate-200';
  return 'hover:bg-slate-100 text-slate-700';
};

const getAttachedTagClass = (isDark: boolean, accent: ComponentSectionAccentColor): string => {
  if (isDark) {
    if (accent === 'rose') return 'bg-rose-950/80 text-rose-300 border-rose-500/40';
    if (accent === 'indigo') return 'bg-indigo-950/80 text-indigo-300 border-indigo-500/40';
    return 'bg-teal-950/80 text-teal-300 border-teal-500/40';
  }
  if (accent === 'rose') return 'bg-rose-50 text-rose-800 border-rose-300';
  if (accent === 'indigo') return 'bg-indigo-50 text-indigo-800 border-indigo-300';
  return 'bg-teal-50 text-teal-800 border-teal-300';
};

const getSuggestionTypeBadgeClass = (isDark: boolean, accent: ComponentSectionAccentColor): string => {
  if (isDark) {
    if (accent === 'rose') return 'bg-slate-800 text-rose-400';
    if (accent === 'indigo') return 'bg-slate-800 text-indigo-400';
    return 'bg-slate-800 text-teal-400';
  }
  if (accent === 'rose') return 'bg-slate-100 text-rose-600';
  if (accent === 'indigo') return 'bg-slate-100 text-indigo-600';
  return 'bg-slate-100 text-teal-600';
};

/**
 * Component section for the ConfigMap "config data" picker: attaches existing workload
 * components, lists attached ones, with search/autocomplete and remove buttons.
 *
 * @param props - `ConfigMapComponentSectionProps` (attachedComponents, availableComponents, callbacks, isDark, accentColor?).
 * @returns Component section JSX.
 */
export const ConfigMapComponentSection: React.FC<ConfigMapComponentSectionProps> = ({
  attachedComponents,
  availableComponents,
  onRemoveComponent,
  onAttachComponent,
  isDark,
  accentColor = 'teal',
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const attachedIds = new Set(attachedComponents.map((c) => c.id));
  const unattachedAvailable = availableComponents.filter((c) => !attachedIds.has(c.id));

  const filteredSuggestions = unattachedAvailable.filter((c) => {
    if (!inputValue.trim()) return true;
    const q = inputValue.toLowerCase().trim();
    return c.label.toLowerCase().includes(q) || c.type.toLowerCase().includes(q);
  });

  const handleSelect = (comp: ComponentOption) => {
    onAttachComponent(comp);
    setInputValue('');
    setSelectedIndex(0);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && filteredSuggestions.length > 0) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredSuggestions.length);
      return;
    }
    if (e.key === 'ArrowUp' && filteredSuggestions.length > 0) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredSuggestions.length) % filteredSuggestions.length);
      return;
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && filteredSuggestions[selectedIndex] !== undefined) {
      e.preventDefault();
      handleSelect(filteredSuggestions[selectedIndex]);
      return;
    }
    if (e.key === 'Backspace' && !inputValue && attachedComponents.length > 0) {
      onRemoveComponent(attachedComponents[attachedComponents.length - 1].id);
      return;
    }
    if (e.key === 'Escape') {
      setIsFocused(false);
    }
  };

  return (
    <div className="space-y-1">
      <label
        htmlFor="configmap-component-tagify-input"
        className="block text-xs font-semibold text-slate-400"
      >
        Related Components
      </label>

      <div className="relative">
        <div
          data-testid="configmap-tagify-container"
          className={classNames(
            "min-h-[38px] p-1.5 rounded-lg border flex flex-wrap items-center gap-1.5 cursor-text transition-all",
            getContainerBorderClass(isFocused, isDark, accentColor)
          )}
        >
          {attachedComponents.map((comp) => (
            <span
              key={`attached-comp-${comp.id}`}
              data-testid={`attached-component-tag-${comp.id}`}
              className={classNames(
                "px-2 py-0.5 rounded-md text-xs font-medium flex items-center gap-1.5 border shadow-xs transition-all animate-in fade-in zoom-in-95 duration-150 select-none",
                getAttachedTagClass(isDark, accentColor)
              )}
            >
              <span className="text-[10px] uppercase font-bold opacity-75">{comp.type}:</span>
              <span className="font-semibold">{comp.label}</span>
              <button
                type="button"
                data-testid={`remove-component-tag-${comp.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveComponent(comp.id);
                }}
                className="p-0.5 rounded hover:bg-black/20 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                title={`Remove ${comp.label}`}
                aria-label={`Remove ${comp.label}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}

          <input
            id="configmap-component-tagify-input"
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setSelectedIndex(0);
            }}
            onFocus={() => {
              setIsFocused(true);
              setSelectedIndex(0);
            }}
            onBlur={() => {
              // Delay hide slightly so onMouseDown on dropdown items works
              setTimeout(() => setIsFocused(false), 200);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              attachedComponents.length === 0
                ? "Attach component (e.g. Deployment, Pod)..."
                : "Add more components..."
            }
            className={classNames(
              "flex-1 min-w-[120px] bg-transparent text-xs outline-none py-1 px-1",
              isDark ? "text-slate-100 placeholder:text-slate-500" : "text-slate-900 placeholder:text-slate-400"
            )}
          />
        </div>

        {/* Suggestion Dropdown */}
        {isFocused && (
          <div
            data-testid="tagify-suggestions-dropdown"
            className={classNames(
              "absolute left-0 right-0 mt-1 rounded-lg border shadow-2xl p-1 z-30 max-h-48 overflow-y-auto custom-scrollbar animate-in fade-in-50 zoom-in-95 duration-100",
              isDark
                ? "bg-slate-900 border-slate-700 text-slate-200"
                : "bg-white border-slate-200 text-slate-800"
            )}
          >
            {filteredSuggestions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 italic">
                {inputValue.trim()
                  ? `No matching components found for "${inputValue}"`
                  : 'All available components attached'}
              </div>
            ) : (
              filteredSuggestions.map((comp, idx) => (
                <button
                  key={`tagify-opt-${comp.id}`}
                  type="button"
                  data-testid={`tagify-suggestion-${comp.id}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(comp);
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={classNames(
                    "w-full px-3 py-1.5 flex items-center justify-between text-left rounded transition-colors cursor-pointer",
                    getSuggestionItemClass(idx === selectedIndex, isDark, accentColor)
                  )}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className={classNames(
                      "text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded",
                      getSuggestionTypeBadgeClass(isDark, accentColor)
                    )}>
                      {comp.type}
                    </span>
                    <span className="font-semibold text-xs truncate">{comp.label}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono shrink-0">Click to attach</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
