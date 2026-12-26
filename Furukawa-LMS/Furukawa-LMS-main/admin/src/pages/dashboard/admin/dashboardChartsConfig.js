import DepartmentQuizChart from "@/components/common/charts/DepartmentQuizChart.jsx";
import DojoHiringTrendChart from "@/components/common/charts/DojoHiringTrendChart.jsx";
import DailyJoiningHandoverCohortChart from "@/components/common/charts/DailyJoiningHandoverCohortChart.jsx";
import DojoTemporaryMetricsChart from "@/components/common/charts/DojoTemporaryMetricsChart.jsx";
import LeftUsersLeavingReasonChart from "@/components/common/charts/LeftUsersLeavingReasonChart.jsx";
import TestPaperPassChart from "@/components/common/charts/TestPaperPassChart.jsx";
import DojoHandoverComparisonChart from "@/components/common/charts/DojoHandoverComparisonChart.jsx";
import SixteenDayMonitoringComparisonChart from "@/components/common/charts/SixteenDayMonitoringComparisonChart.jsx";
import ThreeDayMonitoringComparisonChart from "@/components/common/charts/ThreeDayMonitoringComparisonChart.jsx";
import Cycle10ComparisonChart from "@/components/common/charts/Cycle10ComparisonChart.jsx";
import SkillMatrixCertificateComparisonChart from "@/components/common/charts/SkillMatrixCertificateComparisonChart.jsx";
import OperatorObservanceComparisonChart from "@/components/common/charts/OperatorObservanceComparisonChart.jsx";
import OnJobTrainingApprovedComparisonChart from "@/components/common/charts/OnJobTrainingApprovedComparisonChart.jsx";
import ContractorWiseOperatorChart from "@/components/common/charts/ContractorWiseOperatorChart.jsx";
import SkillUpgradationPlanComparisonChart from "@/components/common/charts/SkillUpgradationPlanComparisonChart.jsx";
import MultiSkillingPlanComparisonChart from "@/components/common/charts/MultiSkillingPlanComparisonChart.jsx";

// Admin dashboard layout: each chart is declared once in CHART_REGISTRY and
// placed on one or more tabs through TAB_CHART_ORDER (16-Day Monitoring is on both).

export const DASHBOARD_TABS = [
  { id: "dojo", labelKey: "home.tabs.dojo" },
  { id: "floor", labelKey: "home.tabs.floor" },
];

export const DEFAULT_TAB = "dojo";
export const VALID_TABS = new Set(DASHBOARD_TABS.map((tab) => tab.id));

// Skeleton heights per breakpoint, matching what each chart renders at.
export const HEIGHT_PRESETS = {
  trend: { mobile: 420, desktop: 460, tablet: 600 },
  comparison: { mobile: 560, desktop: 640, tablet: 580 },
  testPaper: { mobile: 560, desktop: 500, tablet: 580 },
};

export const getMinHeight = (preset, { isMobile, isTablet }) => {
  const heights = HEIGHT_PRESETS[preset] ?? HEIGHT_PRESETS.comparison;
  if (isTablet) return heights.tablet;
  if (isMobile) return heights.mobile;
  return heights.desktop;
};

export const CHART_REGISTRY = {
  dojoHiringTrend: { Component: DojoHiringTrendChart, preset: "trend", needsDepartments: true },
  joiningHandoverCohort: { Component: DailyJoiningHandoverCohortChart, preset: "trend", needsDepartments: true },
  dojoMonthlySnapshot: { Component: DojoTemporaryMetricsChart, preset: "trend", needsDepartments: true },
  leftUsersReason: { Component: LeftUsersLeavingReasonChart, preset: "trend", needsDepartments: true },
  dojoHandoverComparison: { Component: DojoHandoverComparisonChart, preset: "comparison", needsDepartments: true },
  sixteenDayMonitoring: { Component: SixteenDayMonitoringComparisonChart, preset: "comparison", needsDepartments: true },
  contractorWiseDojo: { Component: ContractorWiseOperatorChart, preset: "comparison", needsDepartments: false },
  dojoTestAnalytics: { Component: TestPaperPassChart, preset: "testPaper", needsDepartments: true },
  threeDayMonitoring: { Component: ThreeDayMonitoringComparisonChart, preset: "comparison", needsDepartments: true },
  cycle10Comparison: { Component: Cycle10ComparisonChart, preset: "comparison", needsDepartments: true },
  skillMatrixCertificate: { Component: SkillMatrixCertificateComparisonChart, preset: "comparison", needsDepartments: true },
  operatorObservance: { Component: OperatorObservanceComparisonChart, preset: "comparison", needsDepartments: true },
  ojtApproved: { Component: OnJobTrainingApprovedComparisonChart, preset: "comparison", needsDepartments: true },
  skillUpgradationPlan: { Component: SkillUpgradationPlanComparisonChart, preset: "comparison", needsDepartments: true },
  multiSkillingPlan: { Component: MultiSkillingPlanComparisonChart, preset: "comparison", needsDepartments: true },
  departmentQuiz: { Component: DepartmentQuizChart, preset: "comparison", needsDepartments: true },
};

export const TAB_CHART_ORDER = {
  dojo: [
    "dojoHiringTrend",
    "joiningHandoverCohort",
    "dojoMonthlySnapshot",
    "leftUsersReason",
    "dojoHandoverComparison",
    "sixteenDayMonitoring",
    "contractorWiseDojo",
    "dojoTestAnalytics",
  ],
  floor: [
    "sixteenDayMonitoring",
    "threeDayMonitoring",
    "cycle10Comparison",
    "skillMatrixCertificate",
    "operatorObservance",
    "ojtApproved",
    "skillUpgradationPlan",
    "multiSkillingPlan",
    "departmentQuiz",
  ],
};
