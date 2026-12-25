import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronsUpDown, Loader2, Plus, X, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuidLike = (v) => typeof v === 'string' && UUID_RE.test(v);

const SearchableSelect = ({ 
  options = [], 
  value, 
  onChange, 
  onSearch,
  onCreateOption,
  placeholder = "Cari...", 
  className,
  disabled = false,
  allowCreate = false,
  notFoundText = "Tidak ditemukan.",
  isLoading = false,
  multiple = false,
  // Opsional: (options, term) => options yang sudah diurutkan/disaring (mis. pencarian fuzzy).
  // Opsi yang membawa `cocok: { istilah, rinci }` ketemu lewat nama lain; istilahnya tampil di bawah namanya.
  rankOptions,
  // Opsional: dipanggil dengan opsi yang diketuk (saat dipilih, bukan saat dilepas)
  onPick
}) => {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [menuPos, setMenuPos] = useState(null);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);

  const updateMenuPos = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    // If an ancestor has a CSS transform (e.g. a Radix Dialog/Sheet content panel,
    // which is centered with translate-x/-y), it becomes the containing block for
    // position:fixed descendants. Portaling to document.body with position:fixed in
    // that case renders the menu as a DOM sibling *outside* the dialog, which makes
    // Radix's dismissable-layer treat clicks on it as "outside the dialog" (closing
    // the dialog instead of selecting the option) and its scroll-lock block
    // wheel/touch scrolling on it. Portaling into that ancestor instead (with
    // position:absolute, offset relative to it) keeps the menu a real descendant of
    // the dialog so both clicking and scrolling work normally.
    let ancestor = el.parentElement;
    let transformedAncestor = null;
    while (ancestor && ancestor !== document.body) {
      const style = window.getComputedStyle(ancestor);
      if (style.transform && style.transform !== 'none') {
        transformedAncestor = ancestor;
        break;
      }
      ancestor = ancestor.parentElement;
    }

    // Ruang yang benar-benar terlihat: dibatasi layar dan, di dalam dialog, tepi dialog.
    // Tanpa ini menu bertinggi tetap menjulur keluar sehingga opsi terbawah terpotong.
    const anchorRect = transformedAncestor?.getBoundingClientRect();
    const visibleTop = Math.max(0, anchorRect?.top ?? 0);
    const visibleBottom = Math.min(window.innerHeight, anchorRect?.bottom ?? window.innerHeight);
    const spaceBelow = visibleBottom - rect.bottom;
    const spaceAbove = rect.top - visibleTop;
    const openUpward = spaceBelow < 260 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(240, (openUpward ? spaceAbove : spaceBelow) - 12));

    if (transformedAncestor) {
      // If the transformed ancestor is itself the scrolling element (e.g. a
      // DialogContent with overflow-y-auto directly on it, common on long mobile
      // forms), position:absolute offsets are measured in its unscrolled content
      // coordinates, not current viewport coordinates - so its own scrollTop has
      // to be added back in, or the menu renders as if the panel were unscrolled
      // (appearing far above the trigger once the panel has been scrolled down).
      const anchorScrollTop = transformedAncestor.scrollTop;
      const anchorScrollLeft = transformedAncestor.scrollLeft;
      const contentRelativeTop = rect.top - anchorRect.top + anchorScrollTop;
      const contentRelativeBottom = rect.bottom - anchorRect.top + anchorScrollTop;
      setMenuPos({
        portalTarget: transformedAncestor,
        position: 'absolute',
        left: rect.left - anchorRect.left + anchorScrollLeft,
        width: rect.width,
        maxHeight,
        top: openUpward ? undefined : contentRelativeBottom + 6,
        bottom: openUpward ? transformedAncestor.clientHeight - contentRelativeTop + 6 : undefined,
      });
      return;
    }

    setMenuPos({
      portalTarget: document.body,
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      maxHeight,
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPos();
    window.addEventListener('scroll', updateMenuPos, true);
    window.addEventListener('resize', updateMenuPos);
    return () => {
      window.removeEventListener('scroll', updateMenuPos, true);
      window.removeEventListener('resize', updateMenuPos);
    };
  }, [open, updateMenuPos]);

  // Defensive check for options
  const safeOptions = useMemo(() => {
    return Array.isArray(options) ? options : [];
  }, [options]);

  const selectedValues = useMemo(() => {
    if (multiple) {
      return Array.isArray(value) ? value : (value ? [value] : []);
    }
    return value;
  }, [value, multiple]);

  const getLabel = (val) => {
    if (val === null || val === undefined) return "";
    const opt = safeOptions.find(o => o.value === val);
    if (opt) return opt.label;
    // Opsi belum termuat: jangan tampilkan UUID mentah
    return isUuidLike(val) ? "Memuat..." : val;
  };

  const selectedLabels = useMemo(() => {
    if (multiple) {
      return selectedValues.map(getLabel).filter(Boolean).join(", ");
    }
    const opt = safeOptions.find(o => o.value === value);
    if (opt) return opt.label;
    return value && !isUuidLike(value) ? String(value) : "";
  }, [selectedValues, value, safeOptions, multiple]);

  // Sync search term with selected value when dropdown closes
  useEffect(() => {
    if (!open) {
      if (multiple) {
        setSearchTerm("");
      } else {
        const label = selectedLabels;
        setSearchTerm(typeof label === 'string' ? label : "");
      }
    }
  }, [open, selectedLabels, multiple]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      const inContainer = containerRef.current && containerRef.current.contains(event.target);
      const inMenu = menuRef.current && menuRef.current.contains(event.target);
      if (!inContainer && !inMenu) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter options based on search term
  const filteredOptions = useMemo(() => {
    const lowerTerm = searchTerm ? searchTerm.toLowerCase().trim() : '';

    if (rankOptions) {
      const showAll = !lowerTerm || (searchTerm === selectedLabels && !multiple);
      return rankOptions(safeOptions, showAll ? '' : searchTerm);
    }
    
    if (!lowerTerm || (searchTerm === selectedLabels && !multiple)) {
      // Tanpa search: tampilkan max 50 opsi saja agar tidak berat
      return safeOptions.slice(0, 50);
    }
    
    // Ada search term: filter semua opsi
    return safeOptions.filter(opt => {
      const labelMatch = String(opt.label || '').toLowerCase().includes(lowerTerm);
      const valueMatch = String(opt.value || '').toLowerCase().includes(lowerTerm);
      return labelMatch || valueMatch;
    });
  }, [safeOptions, searchTerm, selectedLabels, multiple, rankOptions]);

  const handleSelect = (optionValue, option) => {
    if (option && !(multiple && selectedValues.includes(optionValue))) onPick?.(option);
    if (multiple) {
      const isSelected = selectedValues.includes(optionValue);
      let newValues;
      if (isSelected) {
        newValues = selectedValues.filter(v => v !== optionValue);
      } else {
        newValues = [...selectedValues, optionValue];
      }
      onChange(newValues);
      setSearchTerm("");
      inputRef.current?.focus();
    } else {
      onChange(optionValue);
      setSearchTerm(getLabel(optionValue));
      setOpen(false);
    }
  };

  const handleRemoveItem = (e, valToRemove) => {
    e.stopPropagation();
    if (multiple) {
      const newValues = selectedValues.filter(v => v !== valToRemove);
      onChange(newValues);
    } else {
      onChange("");
      setSearchTerm("");
    }
  };

  const handleCreate = async () => {
    if (!allowCreate || !searchTerm) return;

    if (onCreateOption) {
      const success = await onCreateOption(searchTerm);
      if (success) {
        setSearchTerm("");
        setOpen(false);
      }
      return;
    }

    // fallback
    if (multiple) {
      onChange([...selectedValues, searchTerm]);
      setSearchTerm("");
    } else {
      onChange(searchTerm);
      setOpen(false);
    }
  };

  const handleInputChange = (e) => {
    const newSearchTerm = e.target.value;
    setSearchTerm(newSearchTerm);
    setOpen(true);
    if(onSearch) {
        onSearch(newSearchTerm);
    }
  };

  const handleInputFocus = () => {
    if (!multiple) {
      // Clear the input temporarily while focused so user can see all options and search easily
      setSearchTerm("");
    }
    setOpen(true);
  };

  return (
    <div className={cn("relative w-full", className)} ref={containerRef}>
      <div 
        className={cn(
          "flex min-h-[40px] w-full flex-wrap items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm ring-offset-white focus-within:ring-2 focus-visible:ring-app-accent-bright focus-within:ring-offset-2 transition-[color,background-color,border-color,box-shadow,transform,opacity] hover:border-slate-400",
          disabled && "cursor-not-allowed opacity-50 bg-slate-50"
        )}
        onClick={() => !disabled && (setOpen(true), inputRef.current?.focus())}
      >
        {multiple && selectedValues.length > 0 && (
            <div className="contents">
                {selectedValues.map(val => (
                <Badge key={val} variant="secondary" className="max-w-full bg-slate-100 text-slate-700 hover:bg-slate-200">
                    {getLabel(val)}
                    <button
                      type="button"
                      className="tap-target ml-1 ring-offset-background rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onClick={(e) => handleRemoveItem(e, val)}
                    >
                    <X className="h-3 w-3 text-slate-500 hover:text-red-500" />
                    </button>
                </Badge>
                ))}
            </div>
        )}

        <div className="flex-1 min-w-[50px] relative">
           <input
            ref={inputRef}
            type="text"
            value={searchTerm}
            onChange={handleInputChange}
            onFocus={handleInputFocus}
            placeholder={multiple && selectedValues.length > 0 ? "" : placeholder}
            disabled={disabled}
            className="w-full bg-transparent outline-none placeholder:text-slate-500 text-slate-900"
            autoComplete="off"
          />
        </div>

        <div className="flex items-center gap-1 text-slate-500 shrink-0">
           {!multiple && value && !disabled && (
             <button
               type="button"
               onClick={(e) => handleRemoveItem(e, value)}
               className="hover:bg-slate-100 p-0.5 rounded text-slate-500 hover:text-slate-600 focus:outline-none"
             >
               <X className="h-4 w-4" />
             </button>
           )}
           <ChevronDown className={cn("h-4 w-4 transition-transform", open ? "rotate-180" : "")} />
        </div>
      </div>

      {open && !disabled && menuPos && createPortal(
        <div
          ref={menuRef}
          style={{ position: menuPos.position, left: menuPos.left, width: menuPos.width, top: menuPos.top, bottom: menuPos.bottom, maxHeight: menuPos.maxHeight }}
          className="bg-white border border-slate-200 rounded-app-sm shadow-xl z-[9999] overflow-y-auto overscroll-contain animate-in fade-in-0 zoom-in-95 duration-100"
        >
          {isLoading ? (
             <div className="p-4 flex items-center justify-center text-slate-500 text-sm">
               <Loader2 className="w-4 h-4 animate-spin mr-2 text-app-accent-bright" />
               Memuat data...
             </div>
          ) : filteredOptions.length === 0 ? (
             <div className="p-2">
               {allowCreate && searchTerm ? (
                 <div
                    onClick={(e) => { e.stopPropagation(); handleCreate(); }}
                    className="px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 cursor-pointer rounded flex items-center gap-2"
                 >
                   <Plus className="w-4 h-4" />
                   Buat "{searchTerm}"
                 </div>
               ) : (
                 <div className="px-3 py-2 text-sm text-slate-500 text-center">
                   {notFoundText}
                 </div>
               )}
             </div>
          ) : (
             <div className="p-1">
               {filteredOptions.map((option) => {
                 const isSelected = multiple 
                   ? selectedValues.includes(option.value)
                   : value === option.value;
                 return (
                   <div
                     key={option.value}
                     onClick={() => handleSelect(option.value, option)}
                     className={cn(
                       "px-3 py-2 text-sm rounded cursor-pointer flex items-center justify-between transition-colors",
                       isSelected 
                         ? "bg-app-soft text-app-ink font-medium" 
                         : "hover:bg-slate-100 text-slate-900"
                     )}
                   >
                     <span>
                       {option.label}
                       {option.cocok && (
                         <span className="block text-xs font-normal text-slate-500">
                           {option.cocok.rinci ? 'termasuk' : 'nama lain:'} {option.cocok.istilah}
                         </span>
                       )}
                     </span>
                     {isSelected && <Check className="w-4 h-4 text-app-accent" />}
                   </div>
                 );
               })}
               {allowCreate && searchTerm && !safeOptions.some(o => o.label.toLowerCase() === searchTerm.toLowerCase()) && (
                 <div
                    onClick={(e) => { e.stopPropagation(); handleCreate(); }}
                    className="px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 cursor-pointer rounded flex items-center gap-2 border-t border-slate-200 mt-1"
                 >
                   <Plus className="w-4 h-4" />
                   Buat "{searchTerm}"
                 </div>
               )}
             </div>
          )}
        </div>,
        menuPos.portalTarget
      )}
    </div>
  );
};

export default SearchableSelect;