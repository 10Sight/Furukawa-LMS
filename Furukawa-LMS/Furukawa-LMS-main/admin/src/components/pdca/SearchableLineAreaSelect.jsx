import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, X, Check, AlertCircle } from 'lucide-react';
import { fetchPdcaSections, getCachedDbSections, getDefaultSectionsWithLines } from './CascadingLineAreaSelect.jsx';
import { DEFAULT_LINE_AREAS } from '../../pages/pdca/data/pdcaConstants.js';
import { getLineAreasForSection, VERIFIED_SECTIONS_WITH_LINES } from '../../pages/pdca/data/pdcaHierarchy.js';

export { DEFAULT_LINE_AREAS, fetchPdcaSections, getCachedDbSections };

const POPOVER_WIDTH = 300;
const POPOVER_MAX_HEIGHT = 340;

/**
 * Searchable Line/Area Select Component
 * Strictly dependent on the selected Section.
 * Shows only the Line/Areas belonging to that Section based on database relationships.
 */
export default function SearchableLineAreaSelect({
  value = '',
  sectionId = null,
  section = '',
  department = '',
  lineId = null,
  onChange,
  placeholder = 'Line/Area...',
  className = '',
  disabled = false,
  compact = true
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sections, setSections] = useState(() => getCachedDbSections() || VERIFIED_SECTIONS_WITH_LINES);
  const [isLoading, setIsLoading] = useState(false);

  const containerRef = useRef(null);
  const popoverRef = useRef(null);
  const searchInputRef = useRef(null);

  // Fetch live database sections on mount only if not already cached
  useEffect(() => {
    const cached = getCachedDbSections();
    if (Array.isArray(cached) && cached.length > 0) {
      setSections(cached);
      return undefined;
    }
    let active = true;
    setIsLoading(true);
    fetchPdcaSections()
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setSections(data);
        }
      })
      .catch((err) => {
        console.warn('Could not load sections/lines from API, using verified store:', err);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Update floating popover position via portal
  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const width = Math.max(POPOVER_WIDTH, rect.width);
    let left = rect.left;
    if (left + width > vw - 12) left = Math.max(12, vw - width - 12);
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(POPOVER_MAX_HEIGHT, Math.max(160, openUp ? spaceAbove : spaceBelow));
    setPopoverPos({
      left,
      width,
      maxHeight,
      ...(openUp ? { bottom: vh - rect.top + 4 } : { top: rect.bottom + 4 })
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePosition();
    const onOutside = (e) => {
      if (containerRef.current?.contains(e.target)) return;
      if (popoverRef.current?.contains(e.target)) return;
      setIsOpen(false);
    };
    const onScrollOrResize = (e) => {
      if (popoverRef.current && e?.target && popoverRef.current.contains(e.target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    const t = setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  // Active section identifier (ID takes precedence, fallback to name)
  const activeSectionIdentifier = sectionId ?? section;

  // Resolve all lines belonging strictly to this section
  const sectionLines = useMemo(() => {
    if (!activeSectionIdentifier) return [];
    return getLineAreasForSection(activeSectionIdentifier, sections);
  }, [activeSectionIdentifier, sections]);

  // Current selected line match
  const currentLine = useMemo(() => {
    if (lineId != null && sectionLines.length > 0) {
      const match = sectionLines.find((l) => String(l.id) === String(lineId));
      if (match) return match;
    }
    if (value && typeof value === 'string' && sectionLines.length > 0) {
      const matchByName = sectionLines.find(
        (l) => (l.name || '').toLowerCase() === value.trim().toLowerCase()
      );
      if (matchByName) return matchByName;
    }
    return null;
  }, [lineId, value, sectionLines]);

  const displayLabel = currentLine ? currentLine.name : (value || '');

  // Filter lines by search term
  const filteredLines = useMemo(() => {
    let list = sectionLines;
    const q = searchTerm.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (l) =>
          (l.name || '').toLowerCase().includes(q) ||
          (l.uniCode || '').toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [sectionLines, searchTerm]);

  const handleSelect = (line) => {
    onChange?.(line.name, {
      lineId: line.id,
      lineCode: line.uniCode || '',
      line,
      sectionId: line.sectionId ?? sectionId,
      section: section
    });
    setIsOpen(false);
    setSearchTerm('');
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange?.('', {
      lineId: null,
      lineCode: '',
      line: null,
      sectionId: sectionId,
      section: section
    });
  };

  const hasSectionSelected = Boolean(activeSectionIdentifier);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full flex items-center justify-center ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={`w-full h-full min-h-[28px] px-1 py-0.5 flex items-center justify-between text-left cursor-pointer transition-colors group focus:outline-none focus:bg-blue-50/40 ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-slate-50/70'
        }`}
        title={displayLabel ? `${displayLabel} ${currentLine?.uniCode ? `(${currentLine.uniCode})` : ''}` : (hasSectionSelected ? 'Click to select Line/Area' : 'Please select a Section first')}
      >
        <span
          className={`truncate text-[14px] leading-tight block w-full text-center whitespace-nowrap ${
            displayLabel ? 'font-medium text-slate-800' : 'text-slate-400 italic'
          }`}
        >
          {displayLabel || placeholder}
        </span>

        {displayLabel && !disabled ? (
          <span
            onClick={handleClear}
            className="opacity-0 group-hover:opacity-100 hover:opacity-100 text-slate-400 hover:text-rose-600 p-0.5 rounded transition-all cursor-pointer flex-shrink-0"
            title="Clear line/area"
          >
            <X className="w-2.5 h-2.5 stroke-[2.5]" />
          </span>
        ) : (
          <ChevronDown className="w-2.5 h-2.5 text-slate-400 flex-shrink-0 ml-0.5" />
        )}
      </button>

      {/* Floating Popover via Portal */}
      {isOpen &&
        popoverPos &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: popoverPos.top,
              bottom: popoverPos.bottom,
              left: popoverPos.left,
              width: popoverPos.width,
              maxHeight: popoverPos.maxHeight,
              zIndex: 9999
            }}
            className="bg-white rounded-lg shadow-xl border border-slate-200 flex flex-col overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Search Header */}
            <div className="p-2 border-b border-slate-100 bg-slate-50/80">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search Line/Area Name or Code..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {hasSectionSelected && (
                <div className="flex items-center gap-1.5 mt-1.5 px-0.5 text-[10px] text-slate-500">
                  <span>Filtered for Section:</span>
                  <span className="font-semibold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {section || `Section #${sectionId}`}
                  </span>
                </div>
              )}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[260px]">
              {!hasSectionSelected ? (
                <div className="p-4 text-center text-xs text-amber-600 flex flex-col items-center gap-1">
                  <AlertCircle className="w-4 h-4 text-amber-500" />
                  <span className="font-medium">Please select a Section first</span>
                </div>
              ) : filteredLines.length > 0 ? (
                filteredLines.map((line) => {
                  const isSelected =
                    (lineId != null && String(line.id) === String(lineId)) ||
                    (!lineId && value && line.name?.toLowerCase() === value.trim().toLowerCase());

                  return (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => handleSelect(line)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-blue-50/60 transition-colors cursor-pointer group ${
                        isSelected ? 'bg-blue-50 text-blue-900 font-semibold' : 'text-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs leading-tight font-medium truncate group-hover:text-blue-700">
                          {line.name}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {line.uniCode && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                            {line.uniCode}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 stroke-[2.5]" />}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="p-4 text-center text-xs text-slate-400 flex flex-col items-center gap-1">
                  <AlertCircle className="w-4 h-4 text-slate-300" />
                  <span>No Line/Areas found for this Section</span>
                </div>
              )}
            </div>

            {/* Footer Summary */}
            <div className="px-2.5 py-1.5 border-t border-slate-100 bg-slate-50 text-[10px] text-slate-500 flex justify-between items-center">
              <span>{filteredLines.length} line/areas</span>
              {currentLine && (
                <span className="truncate max-w-[150px] font-mono text-[9px] text-slate-600">
                  ID: {currentLine.id}
                </span>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
