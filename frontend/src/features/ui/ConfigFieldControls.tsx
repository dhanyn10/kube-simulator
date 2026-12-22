import React from 'react';
import { classNames } from '@/lib/utils';
import { Eye, EyeOff, FileCode, FileX } from 'lucide-react';

/**
 * Standardized label for configuration fields.
 */
export const ConfigLabel = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <label className={classNames("text-[9px] font-bold text-slate-500 uppercase flex items-center gap-1.5", className)}>
    {children}
  </label>
);

/**
 * Toggle button for controlling field visibility on the canvas node.
 */
export const VisibilityToggle = ({ isVisible, onToggle }: { isVisible: boolean, onToggle: () => void }) => (
  <button type="button" onClick={onToggle} className={classNames("transition-colors", isVisible ? "text-blue-500" : "text-slate-500 hover:text-blue-400")} title="Show/Hide on Card">
    {isVisible ? <Eye size={10} /> : <EyeOff size={10} />}
  </button>
);

/**
 * Toggle button for including/excluding a field in the generated YAML.
 */
export const YamlToggle = ({ isEnabled, onToggle, disabled }: { isEnabled: boolean, onToggle: () => void, disabled?: boolean }) => {
  let btnClass = "text-slate-500 hover:text-emerald-400";
  if (disabled) {
    btnClass = "text-slate-600/40 cursor-not-allowed pointer-events-none";
  } else if (isEnabled) {
    btnClass = "text-emerald-500 hover:text-emerald-400";
  }

  let icon = <FileX size={10} />;
  if (!disabled && isEnabled) {
    icon = <FileCode size={10} />;
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={classNames("transition-colors", btnClass)}
      title={disabled ? "No YAML configuration available for this empty setting" : "Include in YAML"}
    >
      {icon}
    </button>
  );
};

/**
 * Standardized input field for configuration values.
 */
export const ConfigInput = ({ value, onChange, placeholder, colorMode, className = "", type = "text", min, max, readOnly, ...rest }: any) => (
  <input
    type={type}
    value={value}
    onChange={onChange}
    placeholder={placeholder}
    min={min}
    max={max}
    readOnly={readOnly}
    {...rest}
    className={classNames(
      "w-full text-[10px] p-2 rounded border outline-none",
      colorMode === 'dark' ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-slate-50 border-slate-200 text-slate-800",
      className
    )}
  />
);
