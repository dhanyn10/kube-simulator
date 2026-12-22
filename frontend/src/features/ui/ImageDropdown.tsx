import { Search, Globe, Box, ChevronDown, Info, Plus, Check } from 'lucide-react';
import { classNames } from '@/lib/utils';
import { useFlowStore } from '@/store';
import {
  getOptionClasses,
  ImageOption,
} from './imageDropdownHelpers';
import { useImageDropdown } from './useImageDropdown';

interface ImageDropdownProps {
  value: string;
  onChange: (value: string) => void;
  colorMode: 'dark' | 'light';
}

interface ImageOptionItemProps {
  opt: ImageOption;
  value: string;
  colorMode: 'dark' | 'light';
  handleSelectOption: (imgName: string) => void;
  onOpenInfo: (imgName: string) => void;
}

const getOptionContainerClass = (isSelected: boolean, colorMode: 'dark' | 'light'): string => {
  if (colorMode === 'dark') {
    return isSelected
      ? "border-blue-500/50 bg-slate-900/80"
      : "border-slate-800/80 bg-slate-900/30 hover:border-slate-700";
  }
  return isSelected
    ? "border-blue-300 bg-blue-50/40"
    : "border-slate-200 bg-slate-50/50 hover:border-slate-300";
};

const ImageOptionItem = ({
  opt,
  value,
  colorMode,
  handleSelectOption,
  onOpenInfo,
}: ImageOptionItemProps) => {
  const isSelected = value === opt.name;
  const containerClass = getOptionContainerClass(isSelected, colorMode);

  return (
    <div
      className={classNames(
        "rounded-lg border transition-all duration-150 overflow-hidden",
        containerClass
      )}
    >
      <div className="flex items-center justify-between p-1.5 gap-1.5">
        <button
          type="button"
          onClick={() => handleSelectOption(opt.name)}
          className={classNames(
            "flex-1 flex items-center justify-between text-left text-[11px] font-mono truncate transition-colors py-0.5 px-1 rounded",
            getOptionClasses(opt.name, value, colorMode)
          )}
        >
          <span className="flex items-center gap-1.5 truncate">
            {opt.source === 'local' ? (
              <Box size={11} className="text-emerald-500 shrink-0" />
            ) : (
              <Globe size={11} className="text-blue-500 shrink-0" />
            )}
            <span className="truncate">{opt.name}</span>
          </span>
          {isSelected ? (
            <Check size={12} className="text-blue-500 shrink-0" />
          ) : (
            <span
              className={classNames(
                "text-[7px] px-1 py-0.2 rounded font-bold uppercase tracking-wider shrink-0 font-sans",
                opt.source === 'local' ? "bg-emerald-500/10 text-emerald-500" : "bg-blue-500/10 text-blue-500"
              )}
            >
              {opt.source === 'local' ? 'LOCAL' : 'PUBLIC'}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid={`info-btn-${opt.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenInfo(opt.name);
          }}
          title={`View ${opt.name} in Resource Manager`}
          className={classNames(
            "p-1 rounded text-slate-400 hover:text-blue-400 transition-colors shrink-0",
            colorMode === 'dark' ? "hover:bg-slate-800" : "hover:bg-slate-200"
          )}
        >
          <Info size={12} />
        </button>
      </div>
    </div>
  );
};

interface OptionsListProps {
  search: string;
  value: string;
  colorMode: 'dark' | 'light';
  filteredOptions: { dockerHub: ImageOption[]; local: ImageOption[] };
  handleSelectOption: (imgName: string) => void;
  handleUseCustomImage: () => void;
  onOpenInfo: (imgName: string) => void;
}

const OptionsList = ({
  search,
  value,
  colorMode,
  filteredOptions,
  handleSelectOption,
  handleUseCustomImage,
  onOpenInfo,
}: OptionsListProps) => {
  const hasMatches = filteredOptions.dockerHub.length > 0 || filteredOptions.local.length > 0;

  return (
    <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
      {search.trim().length > 0 && (
        <button
          type="button"
          onClick={handleUseCustomImage}
          className={classNames(
            "w-full flex items-center justify-between p-2 rounded-lg text-left text-xs transition-colors",
            colorMode === 'dark' ? "hover:bg-blue-600/10 hover:text-blue-400" : "hover:bg-blue-50 hover:text-blue-600"
          )}
        >
          <span className="flex items-center gap-2 font-mono text-[11px] truncate">
            <Plus size={12} className="text-blue-500 shrink-0" />
            <span>Use custom image: <strong>{search}</strong></span>
          </span>
          <span className="text-[8px] bg-blue-500/10 text-blue-500 px-1 py-0.2 rounded font-bold uppercase shrink-0">REGISTER</span>
        </button>
      )}

      {filteredOptions.local.length > 0 && (
        <div>
          <p className="text-[9px] font-bold text-slate-500 px-2 py-1 uppercase tracking-wider">Local & Custom Cache</p>
          <div className="space-y-1 mt-0.5">
            {filteredOptions.local.map((opt) => (
              <ImageOptionItem
                key={opt.name}
                opt={opt}
                value={value}
                colorMode={colorMode}
                handleSelectOption={handleSelectOption}
                onOpenInfo={onOpenInfo}
              />
            ))}
          </div>
        </div>
      )}

      {filteredOptions.dockerHub.length > 0 && (
        <div>
          <p className="text-[9px] font-bold text-slate-500 px-2 py-1 uppercase tracking-wider">Docker Hub Registry</p>
          <div className="space-y-1 mt-0.5">
            {filteredOptions.dockerHub.map((opt) => (
              <ImageOptionItem
                key={opt.name}
                opt={opt}
                value={value}
                colorMode={colorMode}
                handleSelectOption={handleSelectOption}
                onOpenInfo={onOpenInfo}
              />
            ))}
          </div>
        </div>
      )}

      {!hasMatches && search.trim().length === 0 && (
        <p className="text-[10px] text-center text-slate-600 font-medium py-6">No image options registered</p>
      )}
    </div>
  );
};

export const ImageDropdown = ({ value, onChange, colorMode }: ImageDropdownProps) => {
  const setResourceManagerOpen = useFlowStore((state) => state.setResourceManagerOpen);
  const {
    isOpen,
    setIsOpen,
    search,
    setSearch,
    dropdownRef,
    inputRef,
    filteredOptions,
    handleSelectOption,
    handleUseCustomImage,
  } = useImageDropdown({ value, onChange });

  const handleOpenInfo = (imageName: string) => {
    setResourceManagerOpen(true, imageName);
    setIsOpen(false);
  };

  return (
    <div ref={dropdownRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={classNames(
          "w-full px-3 py-1.8 rounded-lg border text-left flex items-center justify-between text-xs outline-none transition-all duration-200 group font-mono",
          colorMode === 'dark'
            ? "bg-slate-950 border-slate-800 hover:border-slate-700 text-slate-200 focus:border-blue-500/50"
            : "bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800 focus:border-blue-400"
        )}
      >
        <span className="truncate pr-4">
          {value || <span className="text-slate-500 not-italic font-sans">Select container image...</span>}
        </span>
        <ChevronDown size={14} className={classNames("text-slate-500 group-hover:text-slate-400 transition-transform duration-200", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <div className={classNames(
          "absolute left-0 right-0 mt-1.5 rounded-xl border shadow-2xl z-50 p-2 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150",
          colorMode === 'dark'
            ? "bg-slate-950/95 border-slate-800 backdrop-blur-lg shadow-black/80"
            : "bg-white/95 border-slate-200 backdrop-blur-lg shadow-slate-200/50"
        )}>
          <div className="relative mb-2">
            <Search size={12} className={classNames("search-input-icon-sm", colorMode === 'dark' ? "text-slate-500" : "text-slate-400")} />
            <input
              ref={inputRef}
              type="text"
              placeholder="Search or type custom image..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={classNames(
                "w-full pl-8 pr-2 py-1.5 text-xs outline-none rounded-lg border font-mono transition-all",
                colorMode === 'dark'
                  ? "bg-slate-900 border-slate-800 text-slate-200 placeholder:text-slate-600 focus:border-blue-500/50"
                  : "bg-white border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-blue-400"
              )}
            />
          </div>

          <OptionsList
            search={search}
            value={value}
            colorMode={colorMode}
            filteredOptions={filteredOptions}
            handleSelectOption={handleSelectOption}
            handleUseCustomImage={handleUseCustomImage}
            onOpenInfo={handleOpenInfo}
          />
        </div>
      )}
    </div>
  );
};
