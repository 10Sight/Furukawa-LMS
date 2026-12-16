import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Settings } from 'lucide-react';
import { getSidebarTabs } from "@/constants/navigation/pageRegistry.js";
import { logout } from "@/context/state/slices/AuthSlice.js";
import NotificationCenter from "@/components/common/NotificationCenter.jsx";
import useTranslate from "@/hooks/useTranslate.js";
import { usePrivileges } from "@/hooks/usePrivileges.jsx";
import GatewayLayout from "@/components/gateway/GatewayLayout.jsx";
import TitleBlock from "@/components/gateway/TitleBlock.jsx";
import { PORTALS, TOOL_CLASS } from "@/components/gateway/constants.js";
import PortalCard from "./components/PortalCard.jsx";
import PortalHarness from "./components/PortalHarness.jsx";
import UserCard from "./components/UserCard.jsx";
import UserMenu from "./components/UserMenu.jsx";

// Grid per number of visible portals; one row on lg+ so the wires stay readable.
const GRID_COLS = {
    1: 'grid-cols-1 sm:max-w-sm',
    2: 'grid-cols-1 sm:grid-cols-2 lg:max-w-3xl',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

/** Fills a "{name}" template, wrapping the name in brand blue. */
function WelcomeText({ template, name }) {
    const [before, after = ''] = template.split('{name}');
    return (
        <>
            {before}
            <span className="text-brand-text">{name}</span>
            {after}
        </>
    );
}

const LandingPage = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { user, isLoading } = useSelector((state) => state.auth);
    const { t, language } = useTranslate();
    const { hasPrivilege } = usePrivileges();

    // Harness drawing: wires run from the CN-01 plug to a connector on each card.
    const [stageEl, setStageEl] = useState(null);
    const pinRefs = useRef([]);
    const connectorRefs = useRef([]);
    const [activePortal, setActivePortal] = useState(null);

    const handleLogout = () => dispatch(logout());

    const settingsPath = (() => {
        if (user?.role === 'SUPERADMIN' || user?.isAdmin) return '/admin/settings';
        if (user?.isTrainer) return '/trainer/settings';
        return '/student/settings';
    })();

    const roleLabel =
        user?.role === 'INSTRUCTOR' ? 'Trainer' :
            user?.role === 'STUDENT' ? 'Operator' :
                user?.role?.toLowerCase().replace('_', ' ') || 'Admin';

    const firstName = (user?.fullName || user?.userName || 'User').trim().split(/\s+/)[0];

    // Pre-calculate allowed tabs for each portal
    const dashboardTabs = React.useMemo(() => getSidebarTabs("dashboard", user, t, hasPrivilege), [user, t, hasPrivilege]);
    const lmsTabs = React.useMemo(() => {
        // LMS logic involves multiple potential layouts (admin, trainer, student)
        // We'll check based on user role/layout
        const layout = user?.customRole?.targetLayout?.toLowerCase() ||
            (user?.isAdmin ? 'admin' : user?.isTrainer ? 'trainer' : 'student');
        return getSidebarTabs(layout, user, t, hasPrivilege);
    }, [user, t, hasPrivilege]);
    const cmsTabs = React.useMemo(() => getSidebarTabs("cms", user, t, hasPrivilege), [user, t, hasPrivilege]);
    const dailyMeetingTabs = React.useMemo(() => getSidebarTabs("daily-meeting", user, t, hasPrivilege), [user, t, hasPrivilege]);

    const handleDashboardClick = () => {
        const target = dashboardTabs[0]?.link || '/dashboard';
        navigate(target);
    };

    const handlePortalClick = (portalName) => {
        if (portalName === 'LMS') {
            const layout = user?.customRole?.targetLayout?.toLowerCase() ||
                (user?.isAdmin ? 'admin' : user?.isTrainer ? 'trainer' : 'student');
            const target = lmsTabs[0]?.link || `/${layout}`;
            navigate(target);
            return;
        }
        if (portalName === 'CMS') {
            const target = cmsTabs[0]?.link || '/cms';
            navigate(target);
            return;
        }
        if (portalName === 'DAILY_MEETING') {
            const target = dailyMeetingTabs[0]?.link || '/daily-meeting';
            navigate(target);
            return;
        }
    };

    // PORTALS order: MPS, SDP, CMS, MIS. Only portals with at least one page are shown.
    const portals = [
        { ...PORTALS[0], number: 1, tabs: dashboardTabs, open: handleDashboardClick },
        { ...PORTALS[1], number: 2, tabs: lmsTabs, open: () => handlePortalClick('LMS') },
        { ...PORTALS[2], number: 3, tabs: cmsTabs, open: () => handlePortalClick('CMS') },
        { ...PORTALS[3], number: 4, tabs: dailyMeetingTabs, open: () => handlePortalClick('DAILY_MEETING') },
    ].filter((portal) => portal.tabs.length > 0);

    const portalsText = t('landing.portalsAvailable')
        .replace('{count}', portals.length)
        .replace('{total}', PORTALS.length);

    return (
        <GatewayLayout
            actions={
                <>
                    <button
                        type="button"
                        onClick={() => navigate(settingsPath)}
                        aria-label={t('nav.settings')}
                        title={t('nav.settings')}
                        className={`hidden size-9 shrink-0 cursor-pointer items-center sm:inline-flex justify-center border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2 focus-visible:ring-offset-auth-bg ${TOOL_CLASS}`}
                    >
                        <Settings aria-hidden="true" className="size-[17px]" />
                    </button>
                    <div className={`flex size-9 shrink-0 items-center justify-center border ${TOOL_CLASS}`}>
                        <NotificationCenter />
                    </div>
                    <UserMenu
                        user={user}
                        roleLabel={roleLabel}
                        isLoading={isLoading}
                        onSettings={() => navigate(settingsPath)}
                        onLogout={handleLogout}
                        t={t}
                    />
                </>
            }
        >
            <div
                ref={setStageEl}
                className="relative mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-5 py-8 sm:px-8 lg:px-10"
            >
                <section className="auth-rise relative z-10 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                        <h1 className="auth-headline text-balance [word-break:auto-phrase] text-[30px] font-semibold leading-[1.08] tracking-[-0.025em] sm:text-[40px] xl:text-[52px] xl:leading-[1.05]">
                            <WelcomeText template={t('landing.welcomeBack')} name={firstName} />
                        </h1>
                        <p className="mt-3 text-[15px] text-auth-muted sm:text-base">{t('landing.subtitle')}</p>
                    </div>
                    <UserCard user={user} roleLabel={roleLabel} portalsText={portalsText} language={language} />
                </section>

                {portals.length === 0 ? (
                    <div className="auth-rise relative z-10 mt-10 max-w-xl border-[1.5px] border-auth-ink bg-auth-card p-6 shadow-[6px_6px_0_var(--auth-shadow)]">
                        <h2 className="text-xl font-semibold">{t('landing.noPortalsTitle')}</h2>
                        <p className="mt-2 text-sm leading-relaxed text-auth-muted">{t('landing.noPortalsBody')}</p>
                    </div>
                ) : (
                    <>
                        {/* CN-01 plug: one pin per visible portal, wires exit to the right. */}
                        <div aria-hidden="true" className="relative mt-6 hidden h-[132px] lg:block">
                            <span className="auth-tracked absolute left-0 top-0 font-plex-mono text-[10px] uppercase tracking-[0.08em] text-auth-muted">
                                CN-01
                            </span>
                            <div className="absolute left-0 top-4 flex w-[18px] flex-col gap-[11px] bg-auth-ink py-3">
                                {[...portals].reverse().map((portal, j) => (
                                    <span
                                        key={portal.code}
                                        ref={(el) => {
                                            pinRefs.current[j] = el;
                                        }}
                                        className="ml-auto mr-0.5 h-1.5 w-2.5"
                                        style={{ background: portal.wire }}
                                    />
                                ))}
                            </div>
                        </div>

                        <ul
                            aria-label={t('landing.portalsLabel')}
                            className={`auth-rise relative z-10 mt-10 grid gap-6 lg:mt-0 ${GRID_COLS[portals.length]}`}
                        >
                            {portals.map((portal, k) => (
                                <PortalCard
                                    key={portal.code}
                                    portal={portal}
                                    number={portal.number}
                                    title={t(portal.titleKey)}
                                    desc={t(portal.descKey)}
                                    pagesTemplate={t('landing.pagesAvailable')}
                                    pageCount={portal.tabs.length}
                                    ctaLabel={t('landing.enterPortal')}
                                    connectorRef={(el) => {
                                        connectorRefs.current[k] = el;
                                    }}
                                    onOpen={portal.open}
                                    onActive={(on) => setActivePortal(on ? k : null)}
                                />
                            ))}
                        </ul>

                        {/* Rendered after the plug and cards so their refs are attached when it measures. */}
                        <PortalHarness
                            stage={stageEl}
                            pinRefs={pinRefs}
                            connectorRefs={connectorRefs}
                            portals={portals}
                            active={activePortal}
                            watch={language}
                        />
                    </>
                )}

                <div className="mt-auto hidden justify-end pt-6 xl:flex">
                    <TitleBlock title={t('landing.portalIndex')} number="FME-DG-002" sheet="2 / 2" />
                </div>
            </div>
        </GatewayLayout>
    );
};

export default LandingPage;
