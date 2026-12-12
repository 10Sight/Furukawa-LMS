import React, { useEffect, useState } from 'react';
import { BarChart3, Eye } from 'lucide-react';
import PTMMonthlyGraph from './PTMMonthlyGraph';

const getStorageKey = (topic) => `ptm_graph_visible_${topic?.id || 'default'}`;

const readGraphVisibility = (topic) => {
  try {
    const saved = localStorage.getItem(getStorageKey(topic));
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore localStorage access errors
  }
  return true;
};

/**
 * PTM status graph shown above the PTM sheet,
 * with a persisted Hide / Show toggle.
 */
export default function PTMGraphSection({
  rows = [],
  currentDate = '',
  topic = null,
  deptFilter = 'all',
  setDeptFilter = null,
  graphFilter = null,
  setGraphFilter = null
}) {
  const [isVisible, setIsVisible] = useState(() => readGraphVisibility(topic));

  useEffect(() => {
    setIsVisible(readGraphVisibility(topic));
  }, [topic?.id]);

  const updateVisibility = (nextVisible) => {
    setIsVisible(nextVisible);
    try {
      localStorage.setItem(getStorageKey(topic), String(nextVisible));
    } catch {
      // Ignore localStorage access errors
    }
  };

  if (!isVisible) {
    return (
      <div className="w-full shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <BarChart3 className="w-4 h-4 text-blue-600" />
          PTM Status Graph
          <span className="text-xs font-normal text-slate-400">(hidden)</span>
        </span>
        <button
          type="button"
          onClick={() => updateVisibility(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer"
          title="Show graph"
        >
          <Eye className="w-3.5 h-3.5" />
          Show Graph
        </button>
      </div>
    );
  }

  return (
    <PTMMonthlyGraph
      rows={rows}
      currentDate={currentDate}
      topic={topic}
      deptFilter={deptFilter}
      setDeptFilter={setDeptFilter}
      graphFilter={graphFilter}
      setGraphFilter={setGraphFilter}
      onHide={() => updateVisibility(false)}
    />
  );
}
