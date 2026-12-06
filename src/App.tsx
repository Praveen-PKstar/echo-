import {
  BarChart3,
  Briefcase,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FolderOpen,
  GitBranch,
  GitCompare,
  Home,
  Languages,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Network,
  Plus,
  PlusCircle,
  Shield,
  Sun,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { LanguageCode, UserRole } from '../shared/types.ts';
import { api, type DashboardPayload } from './api.ts';
import { ConsentModal } from './components/ConsentModal.tsx';
import { getCopy } from './i18n.ts';
import { AddPage } from './pages/AddPage.tsx';
import { AskPage } from './pages/AskPage.tsx';
import { ChangesPage } from './pages/ChangesPage.tsx';
import { DocumentLibraryPage } from './pages/DocumentLibraryPage.tsx';
import { EvaluationPage } from './pages/EvaluationPage.tsx';
import { HomePage, type PageRoute } from './pages/HomePage.tsx';
import { KnowledgeGraphPage } from './pages/KnowledgeGraphPage.tsx';
import { ManagerHomePage } from './pages/ManagerHomePage.tsx';
import { MemoryEvolutionPage } from './pages/MemoryEvolutionPage.tsx';
import { PrivacyPage } from './pages/PrivacyPage.tsx';
import { TimelinePage } from './pages/TimelinePage.tsx';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [page, setPage] = useState<PageRoute>('home');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [darkMode, setDarkMode] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  // Sign-in form state
  const [selectedRole, setSelectedRole] = useState<UserRole>('employee');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Consent & Sample Loading
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const [pendingSampleAfterConsent, setPendingSampleAfterConsent] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const copy = getCopy(language);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText]);

  const refreshDashboard = useCallback(async (activeToken: string) => {
    const data = await api.getDashboard(activeToken);
    setDashboard(data);
  }, []);

  async function handleSignIn(name: string, email: string, role: UserRole) {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await api.signIn(name, email, role);
      setToken(res.token);
      setPage('home');
      await refreshDashboard(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  function onSubmitSignIn(e: FormEvent) {
    e.preventDefault();
    void handleSignIn(nameInput, emailInput, selectedRole);
  }

  async function handleAcceptConsent() {
    if (!token) return;
    setConsentBusy(true);
    setGlobalError(null);
    try {
      await api.acceptConsent(token);
      await refreshDashboard(token);
      setConsentModalOpen(false);
      if (pendingSampleAfterConsent) {
        setPendingSampleAfterConsent(false);
        await runLoadSample(token);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to save consent.');
    } finally {
      setConsentBusy(false);
    }
  }

  async function runLoadSample(activeToken: string) {
    setLoadingSample(true);
    setGlobalError(null);
    try {
      await api.loadSampleData(activeToken);
      await refreshDashboard(activeToken);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load sample data.');
    } finally {
      setLoadingSample(false);
    }
  }

  function handleRequestLoadSample() {
    if (!token || !dashboard) return;
    if (!dashboard.profile.consentAcceptedAt) {
      setPendingSampleAfterConsent(true);
      setConsentModalOpen(true);
      return;
    }
    void runLoadSample(token);
  }

  function handleSignOut() {
    setToken(null);
    setDashboard(null);
    setPage('home');
    setGlobalError(null);
    setMoreSheetOpen(false);
  }

  // Business-Class Sign-In View (includes Employee or Manager role question)
  if (!token || !dashboard) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            {copy.appName}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'ta' : 'en'))}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              {language === 'en' ? 'தமிழ்' : 'English'}
            </button>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              aria-label={copy.a11y.largeText}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <TypeIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? copy.a11y.lightMode : copy.a11y.darkMode}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {/* Left Business Overview Column */}
            <div className="lg:col-span-5 bg-slate-900 dark:bg-slate-950 text-white p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="text-xs font-medium text-blue-300">Enterprise Knowledge Workspace</div>
                <h1 className="text-2xl font-bold tracking-tight leading-snug">
                  {copy.auth.title}
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {copy.auth.subtitle}
                </p>
              </div>

              <div className="space-y-3 border-t border-slate-800 pt-5 text-xs text-slate-300">
                <div>1. Automatic PII redaction for emails, phones, and employee IDs</div>
                <div>2. Grounded answers with clickable source &amp; page citations</div>
                <div>3. Conflict tracking when circulars override older handbooks</div>
              </div>
            </div>

            {/* Right Sign-In Form Column */}
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-5">
              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200"
                >
                  {authError}
                </div>
              )}

              <form onSubmit={onSubmitSignIn} className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {copy.auth.roleQuestion}
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      aria-pressed={selectedRole === 'employee'}
                      onClick={() => setSelectedRole('employee')}
                      className={`min-h-[64px] flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                        selectedRole === 'employee'
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Briefcase
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          selectedRole === 'employee'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-sm font-semibold">{copy.auth.employeeRole}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {copy.auth.employeeRoleDesc}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-pressed={selectedRole === 'manager'}
                      onClick={() => setSelectedRole('manager')}
                      className={`min-h-[64px] flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                        selectedRole === 'manager'
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <ClipboardCheck
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          selectedRole === 'manager'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-sm font-semibold">{copy.auth.managerRole}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {copy.auth.managerRoleDesc}
                        </div>
                      </div>
                    </button>
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="signin-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {copy.auth.nameLabel}
                    </label>
                    <input
                      id="signin-name"
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={
                        selectedRole === 'manager'
                          ? copy.auth.namePlaceholderManager
                          : copy.auth.namePlaceholderEmployee
                      }
                      className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signin-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      {copy.auth.emailLabel}
                    </label>
                    <input
                      id="signin-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={
                        selectedRole === 'manager'
                          ? copy.auth.emailPlaceholderManager
                          : copy.auth.emailPlaceholderEmployee
                      }
                      className="w-full min-h-[42px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2 text-sm font-medium text-white transition-colors"
                >
                  {copy.auth.continueBtn}
                </button>
              </form>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() =>
                    void handleSignIn('Ananya Krishnan', 'ananya.demo@company.com', 'employee')
                  }
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <Briefcase className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  {copy.auth.demoEmployeeBtn}
                </button>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() =>
                    void handleSignIn('Kavitha Ramanathan', 'kavitha.demo@company.com', 'manager')
                  }
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  {copy.auth.demoManagerBtn}
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const role: UserRole = dashboard.profile.role === 'manager' ? 'manager' : 'employee';
  const isManager = role === 'manager';
  const pendingConflictsCount =
    dashboard.conflicts.filter((c) => c.status === 'pending').length ?? 0;
  const totalChunks = dashboard.sources.reduce((sum, src) => sum + src.chunkCount, 0) ?? 0;

  const navLabels = isManager ? copy.managerNav : copy.nav;
  const navItems: Array<{
    id: PageRoute;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: navLabels.home, icon: Home },
    { id: 'library', label: navLabels.library, icon: FolderOpen },
    { id: 'graph', label: navLabels.graph, icon: Network },
    { id: 'evolution', label: navLabels.evolution, icon: GitBranch },
    { id: 'add', label: navLabels.add, icon: PlusCircle },
    { id: 'ask', label: navLabels.ask, icon: MessageSquareText },
    {
      id: 'changes',
      label: navLabels.changes,
      icon: GitCompare,
      badge: pendingConflictsCount > 0 ? pendingConflictsCount : undefined,
    },
    { id: 'timeline', label: navLabels.timeline, icon: Clock },
    { id: 'evaluation', label: navLabels.evaluation, icon: BarChart3 },
    { id: 'privacy', label: navLabels.privacy, icon: Shield },
  ];

  const activeNav = navItems.find((item) => item.id === page) ?? navItems[0];

  const mainContent = (
    <>
      {globalError && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-3"
        >
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {page === 'home' &&
        (isManager ? (
          <ManagerHomePage
            language={language}
            sources={dashboard.sources}
            facts={dashboard.facts}
            conflicts={dashboard.conflicts}
            timeline={dashboard.timeline}
            totalChunks={totalChunks}
            loadingSample={loadingSample}
            onLoadSample={handleRequestLoadSample}
            onNavigate={setPage}
          />
        ) : (
          <HomePage
            language={language}
            sources={dashboard.sources}
            facts={dashboard.facts}
            conflicts={dashboard.conflicts}
            timeline={dashboard.timeline}
            totalChunks={totalChunks}
            loadingSample={loadingSample}
            onLoadSample={handleRequestLoadSample}
            onNavigate={setPage}
          />
        ))}

      {page === 'library' && (
        <DocumentLibraryPage
          token={token}
          language={language}
          role={role}
          sources={dashboard.sources}
          loadingSample={loadingSample}
          onLoadSample={handleRequestLoadSample}
          onRefresh={() => refreshDashboard(token)}
          onNavigate={setPage}
        />
      )}

      {page === 'graph' && (
        <KnowledgeGraphPage
          language={language}
          role={role}
          sources={dashboard.sources}
          facts={dashboard.facts}
          conflicts={dashboard.conflicts}
          loadingSample={loadingSample}
          onLoadSample={handleRequestLoadSample}
          onNavigate={setPage}
        />
      )}

      {page === 'evolution' && (
        <MemoryEvolutionPage
          language={language}
          role={role}
          facts={dashboard.facts}
          conflicts={dashboard.conflicts}
          timeline={dashboard.timeline}
          loadingSample={loadingSample}
          onLoadSample={handleRequestLoadSample}
          onNavigate={setPage}
        />
      )}

      {page === 'add' && (
        <AddPage
          token={token}
          language={language}
          role={role}
          consentAccepted={Boolean(dashboard.profile.consentAcceptedAt)}
          onRequireConsent={() => {
            setPendingSampleAfterConsent(false);
            setConsentModalOpen(true);
          }}
          onIngested={() => refreshDashboard(token)}
        />
      )}

      {page === 'ask' && (
        <AskPage
          token={token}
          language={language}
          role={role}
          hasSources={dashboard.sources.length > 0}
        />
      )}

      {page === 'changes' && (
        <ChangesPage
          token={token}
          language={language}
          role={role}
          conflicts={dashboard.conflicts}
          onResolved={() => refreshDashboard(token)}
        />
      )}

      {page === 'timeline' && (
        <TimelinePage language={language} role={role} timeline={dashboard.timeline} />
      )}

      {page === 'evaluation' && (
        <EvaluationPage
          token={token}
          language={language}
          role={role}
          initialCases={dashboard.evalCases}
          initialRun={dashboard.lastEvalRun}
          onUpdated={() => refreshDashboard(token)}
        />
      )}

      {page === 'privacy' && (
        <PrivacyPage
          token={token}
          language={language}
          profile={dashboard.profile}
          sources={dashboard.sources}
          onRequireConsent={() => {
            setPendingSampleAfterConsent(false);
            setConsentModalOpen(true);
          }}
          onRefresh={() => refreshDashboard(token)}
        />
      )}
    </>
  );

  // Unified Business-Class SaaS Template (Sidebar 248px + Top Breadcrumb Bar + Content Workspace)
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        {copy.a11y.skipToMain}
      </a>

      {/* Desktop Left Sidebar Rail (248px) */}
      <aside className="hidden md:flex md:w-62 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 justify-between">
        <div className="min-h-0 flex-1 flex flex-col">
          <div className="h-14 shrink-0 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {copy.appName}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isManager ? copy.auth.managerRole : copy.auth.employeeRole}
            </span>
          </div>

          <nav aria-label="Primary navigation" className="p-3 space-y-0.5 overflow-y-auto flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPage(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[40px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account & Accessibility Controls */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'ta' : 'en'))}
              title={copy.a11y.language}
              className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {language === 'en' ? 'தமிழ்' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              aria-label={copy.a11y.largeText}
              title={copy.a11y.largeText}
              className={`min-h-[40px] flex items-center justify-center rounded-lg border text-xs font-medium ${
                largeText
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <TypeIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? copy.a11y.lightMode : copy.a11y.darkMode}
              title={darkMode ? copy.a11y.lightMode : copy.a11y.darkMode}
              className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="px-1.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {dashboard.profile.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {dashboard.profile.email}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{copy.auth.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Column: Breadcrumb Header + Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Breadcrumb Top Bar (follows 3-zone SaaS Top Bar Contract) */}
        <header className="hidden md:flex sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-6 items-center justify-between gap-8">
          <div className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>{isManager ? copy.auth.managerRole : copy.auth.employeeRole}</span>
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span className="font-semibold text-slate-900 dark:text-slate-100">{activeNav.label}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPage('add')}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{navLabels.add}</span>
            </button>
          </div>
        </header>

        {/* Mobile Compact Header */}
        <header className="md:hidden sticky top-0 z-30 h-13 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 flex items-center justify-between gap-3">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {copy.appName}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'ta' : 'en'))}
              className="min-h-[44px] px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {language === 'en' ? 'தமிழ்' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              aria-label={copy.a11y.largeText}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200"
            >
              <TypeIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? copy.a11y.lightMode : copy.a11y.darkMode}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main
          id="main-content"
          className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 max-w-6xl w-full"
        >
          {mainContent}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md grid grid-cols-5 items-center"
      >
        {navItems.slice(0, 4).map((tab) => {
          const Icon = tab.icon;
          const active = page === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPage(tab.id);
                setMoreSheetOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreSheetOpen((v) => !v)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            navItems.slice(4).some((item) => item.id === page)
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          <span>{navLabels.more}</span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            {navItems.slice(4).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPage(item.id);
                    setMoreSheetOpen(false);
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-4 rounded-lg text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[48px] flex items-center gap-3 px-4 rounded-lg text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
              <span>{copy.auth.signOut}</span>
            </button>
          </div>
        </div>
      )}

      <ConsentModal
        open={consentModalOpen}
        language={language}
        busy={consentBusy}
        onAccept={handleAcceptConsent}
        onClose={() => {
          setConsentModalOpen(false);
          setPendingSampleAfterConsent(false);
        }}
      />
    </div>
  );
}
