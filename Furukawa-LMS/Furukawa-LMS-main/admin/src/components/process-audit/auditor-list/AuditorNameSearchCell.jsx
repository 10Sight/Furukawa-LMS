import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, UserCheck, X } from 'lucide-react';
import AuditorListCell from './AuditorListCell';

export function computeExperienceYears(joiningDate) {
  if (!joiningDate) return '';
  const parsed = new Date(joiningDate);
  if (Number.isNaN(parsed.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - parsed.getTime();
  if (diffMs <= 0) return '0';
  const years = diffMs / (365.25 * 24 * 60 * 60 * 1000);
  const rounded = Math.round(years * 10) / 10;
  return String(rounded);
}

export default function AuditorNameSearchCell({
  value = '',
  readOnly = false,
  employees = [],
  onChange,
  onSelectEmployee,
  style = {},
  'aria-label': ariaLabel,
}) {
  const anchorRef = useRef(null);
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 280, openUp: false });

  const updatePosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 260 && rect.top > 260;
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - 310),
      width: Math.max(rect.width, 280),
      openUp,
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const timer = setTimeout(() => searchInputRef.current?.focus(), 10);
    const onScrollOrResize = () => updatePosition();
    const onMouseDown = (e) => {
      if (
        anchorRef.current?.contains(e.target) ||
        dropdownRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [isOpen]);

  const filteredEmployees = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Array.isArray(employees) ? employees : [];
    if (!q) return list.slice(0, 60);
    return list
      .filter((emp) => {
        const haystack = `${emp.name || ''} ${emp.code || ''} ${emp.plant || ''} ${emp.department || ''}`.toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 60);
  }, [employees, query]);

  if (readOnly) {
    return (
      <AuditorListCell
        aria-label={ariaLabel}
        value={value}
        readOnly
        style={style}
        spellCheck="false"
      />
    );
  }

  return (
    <div ref={anchorRef} className="relative flex items-center w-full group">
      <div className="flex-1 min-w-0">
        <AuditorListCell
          aria-label={ariaLabel}
          value={value}
          onFocus={() => {
            setQuery('');
            setIsOpen(true);
          }}
          onClick={() => {
            setQuery('');
            setIsOpen(true);
          }}
          onChange={(e) => onChange?.(e.target.value)}
          style={{ ...style, paddingRight: 18 }}
          spellCheck="false"
        />
      </div>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Search employee"
        onClick={(e) => {
          e.stopPropagation();
          setQuery('');
          setIsOpen((prev) => !prev);
        }}
        className="shrink-0 mr-0.5 p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
        title="Select employee from list"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: coords.openUp ? undefined : coords.top,
            bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
            left: Math.max(8, coords.left),
            width: Math.min(320, Math.max(260, coords.width)),
            zIndex: 9999,
          }}
          className="rounded-xl border border-slate-200 bg-white shadow-xl ring-1 ring-black/5 overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50/80">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search employee name, ID, plant..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsOpen(false);
                  } else if (e.key === 'Enter' && filteredEmployees.length === 1) {
                    e.preventDefault();
                    onSelectEmployee?.(filteredEmployees[0]);
                    setIsOpen(false);
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {filteredEmployees.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No matching employees found.
              </div>
            ) : (
              filteredEmployees.map((emp) => {
                const isSelected =
                  String(value || '').trim().toLowerCase() === String(emp.name || '').trim().toLowerCase();
                const metaParts = [emp.code, emp.plant, emp.department].filter(Boolean);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      onSelectEmployee?.(emp);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900">{emp.name}</div>
                      {metaParts.length > 0 && (
                        <div className="truncate text-[11px] text-slate-500">
                          {metaParts.join(' · ')}
                        </div>
                      )}
                    </div>
                    {isSelected && <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
