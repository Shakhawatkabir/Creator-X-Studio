import { useState } from 'react';

export interface QuickOptionItem {
  label: string;
  value: string;
}

/**
 * Click-first Dropdown Helper rendered cleanly alongside or above text fields
 * so the user can fill or append studio options with a single click instead of typing.
 */
export function QuickOptionSelect({
  placeholder,
  options,
  onPick,
  currentValue,
  mode = 'replace',
  className = '',
}: {
  placeholder: string;
  options: (string | QuickOptionItem)[];
  onPick: (nextValue: string) => void;
  currentValue?: string;
  mode?: 'replace' | 'append';
  className?: string;
}) {
  const [selected, setSelected] = useState('');

  return (
    <select
      value={selected}
      onChange={(e) => {
        const picked = e.target.value;
        setSelected('');
        if (!picked) return;
        if (mode === 'append' && currentValue?.trim()) {
          if (currentValue.toLowerCase().includes(picked.toLowerCase())) return;
          onPick(`${currentValue.trim()}, ${picked}`);
        } else {
          onPick(picked);
        }
      }}
      title={placeholder}
      className={`h-8 px-2.5 rounded-lg bg-[#1A1A1E] hover:bg-[#232329] border border-white/14 text-[11.5px] text-zinc-200 focus:outline-none focus:border-[#F04B5B] cursor-pointer min-w-0 ${className}`}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => {
        const label = typeof opt === 'string' ? opt : opt.label;
        const val = typeof opt === 'string' ? opt : opt.value;
        return (
          <option key={label} value={val}>
            {label}
          </option>
        );
      })}
    </select>
  );
}
