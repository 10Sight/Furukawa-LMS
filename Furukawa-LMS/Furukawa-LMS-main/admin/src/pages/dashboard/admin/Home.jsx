import brandLogoUrl from "@/assets/logos/fme-transparent.png";
import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from "react-router-dom";
import { format } from 'date-fns';
import { IconClock, IconSchool, IconBuildingFactory2 } from "@tabler/icons-react";
import { useGetAllDepartmentsQuery } from "@/services/api/DepartmentApi.js";
import LazyContainer from "@/components/common/LazyContainer.jsx";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/common/ui/tabs.jsx";
import useTranslate from "@/hooks/useTranslate.js";
import { useLogActionMutation } from "@/services/api/AuditApi.js";
import { useIsTablet, useIsMobile } from "@/hooks/useIsTablet.js";
import {
  DASHBOARD_TABS,
  DEFAULT_TAB,
  VALID_TABS,
  CHART_REGISTRY,
  TAB_CHART_ORDER,
  getMinHeight,
} from "./dashboardChartsConfig.js";

const TAB_ICONS = {
  dojo: IconSchool,
  floor: IconBuildingFactory2,
};

const DashboardClock = () => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex items-center gap-2 text-right">
      <IconClock className="h-4 w-4 text-gray-400 shrink-0" />
      <div>
        <div className="text-sm font-bold text-gray-800 tabular-nums">{format(now, 'hh:mm:ss a')}</div>
        <div className="text-xs text-gray-500">{format(now, 'EEEE, dd MMM yyyy')}</div>
      </div>
    </div>
  );
};

const Home = () => {
  const { t } = useTranslate();
  const isTablet = useIsTablet();
  const isMobile = useIsMobile();
  const [logAction] = useLogActionMutation();
  const [searchParams, setSearchParams] = useSearchParams();

  // The URL (?tab=dojo | ?tab=floor) is the source of truth; anything else falls back to Dojo.
  const rawTab = searchParams.get("tab");
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : DEFAULT_TAB;

  const handleTabChange = useCallback(
    (nextTab) => {
      if (!VALID_TABS.has(nextTab)) return;
      const next = new URLSearchParams(searchParams);
      next.set("tab", nextTab);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Logged once per page visit, not per tab switch.
  useEffect(() => {
    logAction({ action: "VIEW_DASHBOARD", details: { page: "Admin Home" } })
      .unwrap()
      .catch((err) => console.error("Failed to log page view:", err));
  }, [logAction]);

  // Shared across every chart below for department selection/metadata.
  const { data: departmentsData, isLoading: departmentsLoading } = useGetAllDepartmentsQuery();
  const departments = departmentsData?.data?.departments || [];

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-6">
      {/* Tab switcher (top-left) */}
      <TabsList className="h-auto gap-1 rounded-xl border border-gray-200 bg-slate-100 p-1 shadow-sm">
        {DASHBOARD_TABS.map(({ id, labelKey }) => {
          const Icon = TAB_ICONS[id];
          return (
            <TabsTrigger
              key={id}
              value={id}
              className="flex-none gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-gray-600 transition-all data-[state=active]:bg-white data-[state=active]:text-blue-700 data-[state=active]:shadow-sm"
            >
              {Icon && <Icon className="size-4" />}
              {t(labelKey)}
              <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-bold leading-none text-gray-600">
                {TAB_CHART_ORDER[id].length}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      {/* Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img src={brandLogoUrl} alt="FME" className="h-10 w-10 object-contain shrink-0" />
          <div>
            <h1 className="text-lg font-bold text-gray-900 leading-tight">{t('home.dashboardTitle')}</h1>
            <p className="text-xs text-gray-500">{t('home.dashboardSubtitle')}</p>
          </div>
        </div>
        <DashboardClock />
      </div>

      {/* Charts Section: only the active tab is mounted (Radix unmounts inactive panels). */}
      {DASHBOARD_TABS.map(({ id }) => (
        <TabsContent key={id} value={id} className="grid grid-cols-1 gap-6">
          {TAB_CHART_ORDER[id].map((chartId) => {
            const { Component, preset, needsDepartments } = CHART_REGISTRY[chartId];
            return (
              <LazyContainer
                key={`${id}-${chartId}`}
                minHeight={getMinHeight(preset, { isMobile, isTablet })}
              >
                {needsDepartments ? (
                  <Component departments={departments} departmentsLoading={departmentsLoading} />
                ) : (
                  <Component />
                )}
              </LazyContainer>
            );
          })}
        </TabsContent>
      ))}
    </Tabs>
  );
};

export default Home;
