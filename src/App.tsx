import React, { useMemo, useState } from 'react';
import {
  FileStack,
  FolderKanban,
  LogOut,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminRolesPanel } from './components/AdminRolesPanel';
import { AttendeeJoinView } from './components/AttendeeJoinView';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LaunchInstanceModal } from './components/LaunchInstanceModal';
import { MyWorkshopsView } from './components/MyWorkshopsView';
import { PresenterView } from './components/PresenterView';
import { TemplateStudioView } from './components/TemplateStudioView';
import type { TemplateExercise, WorkshopTemplate } from './types/workshop';

type PortalTab = 'workshops' | 'templates' | 'roles';

function PortalShell() {
  const { userAccount, authReady, signOut } = useAuth();

  const initialRoute = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionParam = params.get('session');
    const presentParam = params.get('present');
    const joinParam = params.get('join');
    const isJoinPath = window.location.pathname === '/join';
    return {
      sessionParam,
      presentParam,
      isAttendeeMode: Boolean(!presentParam && (sessionParam || joinParam || isJoinPath)),
    };
  }, []);

  const [attendeeMode, setAttendeeMode] = useState(initialRoute.isAttendeeMode);
  const [presenterSessionId, setPresenterSessionId] = useState<string | null>(
    initialRoute.presentParam
  );
  const [activeTab, setActiveTab] = useState<PortalTab>('workshops');
  const [launchingTemplate, setLaunchingTemplate] = useState<{
    template: WorkshopTemplate;
    exercises: TemplateExercise[];
  } | null>(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  if (attendeeMode) {
    return (
      <AttendeeJoinView
        initialSessionId={initialRoute.sessionParam}
        onBackToPortal={() => {
          window.history.replaceState({}, '', '/');
          setAttendeeMode(false);
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading OpenText EA Portal...</div>
      </div>
    );
  }

  if (!userAccount) {
    return <AuthGate onOpenJoinPage={() => setAttendeeMode(true)} />;
  }

  if (presenterSessionId) {
    return (
      <PresenterView
        sessionId={presenterSessionId}
        onBackToPortal={() => {
          window.history.replaceState({}, '', '/');
          setPresenterSessionId(null);
        }}
      />
    );
  }

  const isAdmin = userAccount.role === 'admin';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Sidebar (260px) */}
      <aside className="w-full lg:w-[260px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between shrink-0">
        <div>
          <div className="px-6 py-5 border-b border-slate-200">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              OpenText EA Workshops
            </span>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('workshops');
                setSelectedInstanceId(null);
              }}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'workshops'
                  ? 'bg-[#0B5FFF]/8 text-[#0B5FFF]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              My Workshops
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'templates'
                  ? 'bg-[#0B5FFF]/8 text-[#0B5FFF]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FileStack className="w-4 h-4 shrink-0" />
              Template Catalog
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('roles')}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'roles'
                    ? 'bg-[#0B5FFF]/8 text-[#0B5FFF]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Team &amp; Roles
              </button>
            )}

            <button
              type="button"
              onClick={() => setAttendeeMode(true)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              Join as Attendee
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 hidden lg:block space-y-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-slate-900 truncate">{userAccount.displayName}</p>
            <p className="font-mono text-slate-500 truncate">{userAccount.email}</p>
            <p className="text-[#0B5FFF] font-medium pt-0.5">
              Role: {userAccount.role === 'admin' ? 'System Admin' : userAccount.role === 'editor' ? 'Editor' : 'Read-Only'}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span>OpenText Enterprise Architect</span>
            <span>/</span>
            <span className="font-medium text-slate-900">
              {activeTab === 'workshops'
                ? 'My Customer Workshops'
                : activeTab === 'templates'
                ? 'Template Catalog'
                : 'Team & Role Governance'}
            </span>
          </div>

          <div className="flex items-center gap-3 lg:hidden">
            <span className="text-xs font-medium text-slate-700 truncate max-w-[140px]">
              {userAccount.displayName}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto p-6 md:p-8">
          {activeTab === 'workshops' && (
            <MyWorkshopsView
              userAccount={userAccount}
              initialInstanceId={selectedInstanceId}
              onBrowseTemplates={() => setActiveTab('templates')}
            />
          )}

          {activeTab === 'templates' && (
            <TemplateStudioView
              userAccount={userAccount}
              onLaunchInstanceFromTemplate={(template, exercises) =>
                setLaunchingTemplate({ template, exercises })
              }
            />
          )}

          {activeTab === 'roles' && isAdmin && <AdminRolesPanel />}
        </main>
      </div>

      {launchingTemplate && (
        <LaunchInstanceModal
          template={launchingTemplate.template}
          templateExercises={launchingTemplate.exercises}
          userAccount={userAccount}
          onClose={() => setLaunchingTemplate(null)}
          onCreated={(instanceId) => {
            setLaunchingTemplate(null);
            setSelectedInstanceId(instanceId);
            setActiveTab('workshops');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PortalShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
