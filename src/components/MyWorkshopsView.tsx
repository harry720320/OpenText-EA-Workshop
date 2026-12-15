import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  FileText,
  FolderOpen,
  Play,
  Presentation,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteWorkshopInstance,
  getInstanceExercises,
  getTemplateExercises,
  listAccessibleTemplates,
  listMyWorkshopInstances,
  listSessionBoardItems,
  listSessionCanvasBoards,
  listSessionResponses,
  startOrResumeLiveSession,
  updateInstanceParameters,
} from '../lib/firestoreService';
import { computeStageSummary, isNonInteractiveSlideType } from '../lib/templateUtils';
import type {
  AttendeeResponse,
  BoardItem,
  CanvasBoardSnapshot,
  InstanceExercise,
  LiveSession,
  UserAccount,
  WorkshopInstance,
  WorkshopTemplate,
} from '../types/workshop';
import { LiveHostConsole } from './LiveHostConsole';
import { LiveResultsViz } from './LiveResultsViz';
import { SummaryDeckStudio } from './SummaryDeckStudio';

interface MyWorkshopsViewProps {
  userAccount: UserAccount;
  initialInstanceId?: string | null;
  onBrowseTemplates: () => void;
}

export function MyWorkshopsView({
  userAccount,
  initialInstanceId,
  onBrowseTemplates,
}: MyWorkshopsViewProps) {
  const [instances, setInstances] = useState<WorkshopInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'live' | 'completed'>('all');

  const [selectedInstance, setSelectedInstance] = useState<WorkshopInstance | null>(null);
  const [exercises, setExercises] = useState<InstanceExercise[]>([]);
  const [responses, setResponses] = useState<AttendeeResponse[]>([]);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [canvasBoards, setCanvasBoards] = useState<CanvasBoardSnapshot[]>([]);
  const [detailsLoadedId, setDetailsLoadedId] = useState<string | null>(null);
  const [autoGenerateSummary, setAutoGenerateSummary] = useState(false);
  const [sourceTemplate, setSourceTemplate] = useState<WorkshopTemplate | null>(null);
  const [activeTab, setActiveTab] = useState<'prep' | 'review' | 'summary'>('prep');

  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);
  const [startingLive, setStartingLive] = useState(false);
  const [savingParams, setSavingParams] = useState(false);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [instanceTitle, setInstanceTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteModalState, setDeleteModalState] = useState<{
    instance: WorkshopInstance;
    step: 1 | 2;
    acknowledged: boolean;
  } | null>(null);
  const [deletingInstance, setDeletingInstance] = useState(false);

  const loadInstances = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listMyWorkshopInstances(userAccount.uid);
      setInstances(list);
      if (initialInstanceId) {
        const match = list.find((i) => i.id === initialInstanceId);
        if (match) await openInstance(match);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your workshop instances.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInstances();
  }, [userAccount.uid, initialInstanceId]);

  const openInstance = async (
    inst: WorkshopInstance,
    tab: 'prep' | 'review' | 'summary' = 'prep',
    autoGenerate = false
  ) => {
    setSelectedInstance(inst);
    setDetailsLoadedId(null);
    setAutoGenerateSummary(autoGenerate);
    setParamValues(inst.variableValues || {});
    setInstanceTitle(inst.title);
    setCustomerName(inst.customerName);
    setActiveTab(inst.status === 'completed' && tab === 'prep' ? 'review' : tab);
    setError(null);

    try {
      const [exList, allTemplates] = await Promise.all([
        getInstanceExercises(inst.id),
        listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin'),
      ]);
      setExercises(exList);
      setSourceTemplate(allTemplates.find((t) => t.id === inst.sourceTemplateId) || null);

      if (inst.activeSessionId) {
        const [respList, boardList, canvasList] = await Promise.all([
          listSessionResponses(inst.activeSessionId),
          listSessionBoardItems(inst.activeSessionId),
          listSessionCanvasBoards(inst.activeSessionId),
        ]);
        setResponses(respList);
        setBoardItems(boardList);
        setCanvasBoards(canvasList);
      } else {
        setResponses([]);
        setBoardItems([]);
        setCanvasBoards([]);
      }
      setDetailsLoadedId(inst.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workshop details.');
    }
  };

  const handleSaveParameters = async () => {
    if (!selectedInstance) return;
    setSavingParams(true);
    setError(null);
    setNotice(null);
    try {
      const tplExercises = sourceTemplate
        ? await getTemplateExercises(sourceTemplate.id)
        : undefined;
      await updateInstanceParameters({
        instanceId: selectedInstance.id,
        title: instanceTitle.trim() || selectedInstance.title,
        customerName: customerName.trim() || paramValues.customer_name || selectedInstance.customerName,
        variableValues: paramValues,
        templateExercises: tplExercises,
        templateVariables: sourceTemplate?.variables,
        currentExercises: exercises,
      });

      const refreshedEx = await getInstanceExercises(selectedInstance.id);
      setExercises(refreshedEx);
      const updatedInst: WorkshopInstance = {
        ...selectedInstance,
        title: instanceTitle.trim() || selectedInstance.title,
        customerName: customerName.trim() || paramValues.customer_name || selectedInstance.customerName,
        variableValues: paramValues,
      };
      setSelectedInstance(updatedInst);
      setInstances((prev) => prev.map((i) => (i.id === updatedInst.id ? updatedInst : i)));
      setNotice('Customer parameters updated on this Workshop Instance (template untouched).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save parameters.');
    } finally {
      setSavingParams(false);
    }
  };

  const handleStartPresentation = async () => {
    if (!selectedInstance) return;
    setStartingLive(true);
    setError(null);
    try {
      const session = await startOrResumeLiveSession({
        instance: selectedInstance,
        exercises,
      });
      setSelectedInstance({
        ...selectedInstance,
        status: 'live',
        activeSessionId: session.id,
      });
      setLiveSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start live session.');
    } finally {
      setStartingLive(false);
    }
  };

  const handleConfirmDeleteInstance = async () => {
    if (!deleteModalState || deletingInstance) return;
    const target = deleteModalState.instance;
    setDeletingInstance(true);
    setError(null);
    try {
      await deleteWorkshopInstance(target);
      setInstances((prev) => prev.filter((i) => i.id !== target.id));
      if (selectedInstance?.id === target.id) {
        setSelectedInstance(null);
        setExercises([]);
        setResponses([]);
        setBoardItems([]);
        setCanvasBoards([]);
      }
      setDeleteModalState(null);
      setNotice(`Permanently deleted workshop instance "${target.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete workshop instance.');
      setDeleteModalState(null);
    } finally {
      setDeletingInstance(false);
    }
  };

  if (liveSession && selectedInstance) {
    return (
      <LiveHostConsole
        instance={selectedInstance}
        exercises={exercises}
        session={liveSession}
        onExit={() => {
          setLiveSession(null);
          void openInstance(selectedInstance, 'review');
        }}
        onSessionEnded={() => {
          setLiveSession(null);
          const completed = { ...selectedInstance, status: 'completed' as const };
          setSelectedInstance(completed);
          setInstances((prev) => prev.map((i) => (i.id === completed.id ? completed : i)));
          void openInstance(completed, 'summary', true);
        }}
        onInstanceUpdated={(u) => {
          setSelectedInstance(u);
          setInstances((prev) => prev.map((i) => (i.id === u.id ? u : i)));
        }}
        onExercisesUpdated={(u) => setExercises(u)}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // Instance Detail & Historical Review Workspace
  // ---------------------------------------------------------------------------
  if (selectedInstance) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedInstance(null);
              setNotice(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to My Workshop Instances
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                setDeleteModalState({
                  instance: selectedInstance,
                  step: 1,
                  acknowledged: false,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Instance
            </button>

            <button
              type="button"
              disabled={startingLive}
              onClick={handleStartPresentation}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors whitespace-nowrap"
            >
              <Presentation className="w-4 h-4" />
              {startingLive
                ? 'Launching...'
                : selectedInstance.status === 'live'
                ? 'Resume Live Presentation'
                : 'Launch Live QR Presentation'}
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>
              Customer: <strong className="text-slate-900">{selectedInstance.customerName}</strong>
              <span className="mx-2">·</span>
              Template: {selectedInstance.sourceTemplateTitle}
              <span className="mx-2">·</span>
              Status:{' '}
              <span
                className={
                  selectedInstance.status === 'live'
                    ? 'text-emerald-700 font-medium'
                    : selectedInstance.status === 'completed'
                    ? 'text-[#0B5FFF] font-medium'
                    : 'text-slate-700'
                }
              >
                {selectedInstance.status.toUpperCase()}
              </span>
            </span>
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-900">
            {selectedInstance.title}
          </h1>

          {/* Workspace Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(
              [
                { id: 'prep', label: 'Parameters & Pre-Work' },
                { id: 'review', label: `Responses & Outcomes (${responses.length + boardItems.length})` },
                { id: 'summary', label: 'Summary Slides' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {error}
          </div>
        )}

        {activeTab === 'prep' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Instance Variables &amp; Pre-Work Input
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Edits here apply strictly to this customer Workshop Instance.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingParams}
                  onClick={handleSaveParameters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingParams ? 'Updating...' : 'Update Parameters'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Workshop Title
                  </label>
                  <input
                    type="text"
                    value={instanceTitle}
                    onChange={(e) => setInstanceTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setParamValues((prev) => ({ ...prev, customer_name: e.target.value }));
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                {Object.entries(paramValues).map(([k, val]) => (
                  <div key={k}>
                    <label className="block font-mono text-xs text-slate-600 mb-1">
                      {`{{${k}}}`}
                    </label>
                    <textarea
                      rows={val.length > 90 ? 3 : 1}
                      value={val}
                      onChange={(e) =>
                        setParamValues((prev) => ({ ...prev, [k]: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Resolved Workshop Exercises ({exercises.length})
              </h3>
              {exercises.map((ex, idx) => (
                <div key={ex.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Exercise {idx + 1} · {ex.durationMinutes} min · {ex.stages.length} stages
                    </span>
                    {ex.isLocked && (
                      <span className="text-emerald-700 font-medium">Confirmed &amp; Locked</span>
                    )}
                  </div>
                  <h4 className="font-display text-base font-semibold text-slate-900">{ex.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{ex.purpose}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'review' && (
          <div className="space-y-5">
            {exercises.map((ex, idx) => (
              <div key={ex.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="border-b border-slate-100 pb-3">
                  <p className="text-xs text-slate-500">Exercise {idx + 1}</p>
                  <h3 className="font-display text-lg font-semibold text-slate-900">{ex.title}</h3>
                  {ex.confirmedCanvasText && (
                    <div className="mt-3 p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                      <p className="font-semibold">Confirmed Deliverable / Decision</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{ex.confirmedCanvasText}</p>
                    </div>
                  )}
                </div>

                {ex.stages
                  .filter((st) => !isNonInteractiveSlideType(st.stageType))
                  .map((st) => {
                    const stSummary = computeStageSummary(st, responses, boardItems);
                    return (
                      <div key={st.id} className="space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{st.title}</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {stSummary.totalResponses} inputs
                          </span>
                        </div>
                        <LiveResultsViz stage={st} summary={stSummary} />
                      </div>
                    );
                  })}
              </div>
            ))}

            {canvasBoards.some((cb) => Boolean(cb.snapshotUrl)) && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Facilitator Drawing Canvas Captures (
                    {canvasBoards.filter((cb) => Boolean(cb.snapshotUrl)).length})
                  </h3>
                  <span className="text-xs text-slate-500">
                    Included in Summary Slides &amp; PowerPoint export
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {canvasBoards
                    .filter((cb) => Boolean(cb.snapshotUrl))
                    .map((cb) => (
                      <div
                        key={cb.id}
                        className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
                      >
                        <img
                          src={cb.snapshotUrl}
                          alt={cb.stageTitle}
                          className="w-full aspect-video object-contain bg-white border-b border-slate-200"
                        />
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800 truncate">
                            {cb.stageTitle}
                          </span>
                          <a
                            href={cb.snapshotUrl}
                            download={`${(cb.stageTitle || 'canvas').replace(/[^a-z0-9]+/gi, '_')}.jpg`}
                            className="text-[#0B5FFF] font-medium hover:underline shrink-0"
                          >
                            Save Image
                          </a>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {selectedInstance.parkingLot.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Parking Lot Items ({selectedInstance.parkingLot.length})
                </h3>
                <ul className="divide-y divide-slate-100 text-sm text-slate-700">
                  {selectedInstance.parkingLot.map((p) => (
                    <li key={p.id} className="py-2.5">
                      <span>{p.text}</span>
                      <span className="ml-2 text-xs text-slate-400">· {p.category}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'summary' && (
          <SummaryDeckStudio
            instance={selectedInstance}
            exercises={exercises}
            responses={responses}
            boardItems={boardItems}
            canvasBoards={canvasBoards}
            detailsLoaded={detailsLoadedId === selectedInstance.id}
            autoGenerateOnReady={autoGenerateSummary}
            onConsumeAutoGenerate={() => setAutoGenerateSummary(false)}
            onDeckSaved={(slides) => {
              const updated = {
                ...selectedInstance,
                summaryDeck: slides,
                status: 'completed' as const,
              };
              setSelectedInstance(updated);
              setInstances((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
            }}
          />
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // My Workshop Instances Archive List
  // ---------------------------------------------------------------------------
  const filtered = instances.filter((inst) => {
    if (statusFilter !== 'all' && inst.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      inst.customerName.toLowerCase().includes(q) ||
      inst.title.toLowerCase().includes(q) ||
      inst.sourceTemplateTitle.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            My Customer Workshop Instances
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            All customer workshops you have launched are stored permanently under your account for
            live facilitation and later review.
          </p>
        </div>

        <button
          type="button"
          onClick={onBrowseTemplates}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          New Workshop from Template
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['all', 'draft', 'live', 'completed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'All Engagements' : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or workshop..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
          />
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
              <div className="h-4 w-48 bg-slate-100 rounded mb-2" />
              <div className="h-3 w-80 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-900">
            No customer workshop instances yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Select any template from the Template Catalog, fill in your customer&apos;s name and
            pre-work details, and run your interactive session.
          </p>
          <button
            type="button"
            onClick={onBrowseTemplates}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Browse Template Catalog
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((inst) => (
            <div
              key={inst.id}
              onClick={() => openInstance(inst)}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 cursor-pointer transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">{inst.customerName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{inst.sourceTemplateTitle}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      inst.status === 'live'
                        ? 'text-emerald-700 font-medium'
                        : inst.status === 'completed'
                        ? 'text-[#0B5FFF] font-medium'
                        : 'text-slate-600'
                    }
                  >
                    {inst.status.toUpperCase()}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                  {inst.title}
                </h3>
              </div>

              <div className="flex items-center gap-3 shrink-0 text-xs">
                {inst.summaryDeck?.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#0B5FFF] font-medium">
                    <Sparkles className="w-3.5 h-3.5" />
                    {inst.summaryDeck.length} slides
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Calendar className="w-3.5 h-3.5" />
                  Review
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteModalState({
                      instance: inst,
                      step: 1,
                      acknowledged: false,
                    });
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                  aria-label={`Delete ${inst.title}`}
                  title="Delete workshop instance"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Double-Confirm Workshop Instance Deletion Modal */}
      {deleteModalState && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  {deleteModalState.step === 1
                    ? 'Delete Workshop Instance?'
                    : 'Final Confirmation Required'}
                </h2>
              </div>
              <button
                type="button"
                disabled={deletingInstance}
                onClick={() => setDeleteModalState(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600 leading-relaxed">
              {deleteModalState.step === 1 ? (
                <>
                  <p>
                    You are about to delete{' '}
                    <strong className="text-slate-900">{deleteModalState.instance.title}</strong>{' '}
                    for customer{' '}
                    <strong className="text-slate-900">
                      {deleteModalState.instance.customerName}
                    </strong>{' '}
                    ({deleteModalState.instance.status.toUpperCase()}).
                  </p>
                  <p className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                    The master template ({deleteModalState.instance.sourceTemplateTitle}) will
                    remain intact, but this customer instance, any active QR join code, attendee
                    submissions, collaborative board cards, and drawing canvas sketches will be
                    removed.
                  </p>
                </>
              ) : (
                <>
                  <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-800 space-y-1">
                    <p className="font-semibold">This action cannot be undone.</p>
                    <p>
                      Workshop instance{' '}
                      <span className="font-semibold">{deleteModalState.instance.title}</span> and
                      all associated session records will be permanently deleted.
                    </p>
                  </div>
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deleteModalState.acknowledged}
                      onChange={(e) =>
                        setDeleteModalState({
                          ...deleteModalState,
                          acknowledged: e.target.checked,
                        })
                      }
                      className="mt-0.5"
                    />
                    <span className="text-slate-700 font-medium">
                      Yes, permanently delete this customer workshop instance and all its session
                      data.
                    </span>
                  </label>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={deletingInstance}
                onClick={() => setDeleteModalState(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              {deleteModalState.step === 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setDeleteModalState({
                      ...deleteModalState,
                      step: 2,
                    })
                  }
                  className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                >
                  Continue to Final Confirmation
                </button>
              ) : (
                <button
                  type="button"
                  disabled={deletingInstance || !deleteModalState.acknowledged}
                  onClick={handleConfirmDeleteInstance}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingInstance ? 'Deleting...' : 'Delete Permanently'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
