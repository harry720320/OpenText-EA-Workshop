import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Pause,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  confirmInstanceExerciseDecision,
  endLiveSession,
  publishLiveCanvasAndSummary,
  updateInstanceParkingLot,
  updateLiveSessionStage,
} from '../lib/firestoreService';
import {
  computeStageSummary,
  DEFAULT_WORKSHOP_THEME,
  ensureAccessibleTheme,
  generateId,
  isNonInteractiveSlideType,
  STAGE_TYPE_LABEL,
} from '../lib/templateUtils';
import type {
  AttendeeResponse,
  AudienceViewMode,
  BoardItem,
  InstanceExercise,
  LiveSession,
  ParkingLotItem,
  WorkshopInstance,
} from '../types/workshop';
import { CollaborativeStagePanel } from './CollaborativeStagePanel';
import { DrawingCanvasStage } from './DrawingCanvasStage';
import { LiveResultsViz } from './LiveResultsViz';

interface LiveHostConsoleProps {
  instance: WorkshopInstance;
  exercises: InstanceExercise[];
  session: LiveSession;
  onExit: () => void;
  onSessionEnded: () => void;
  onInstanceUpdated: (updated: WorkshopInstance) => void;
  onExercisesUpdated: (updated: InstanceExercise[]) => void;
}

const STAGE_BACKDROP_IMG = '/src/assets/images/workshop_stage_backdrop_1796511565661.jpg';
const COLLABORATIVE_OR_SLIDE_TYPES = new Set([
  'presentation_slide',
  'facilitator_slide',
  'agenda_break',
  'media_slide',
  'qa_queue',
  'whiteboard',
  'matrix_2x2',
  'action_register',
]);

export function LiveHostConsole({
  instance,
  exercises,
  session: initialSession,
  onExit,
  onSessionEnded,
  onInstanceUpdated,
  onExercisesUpdated,
}: LiveHostConsoleProps) {
  const prefersReducedMotion = useReducedMotion();
  const [session, setSession] = useState<LiveSession>(initialSession);
  const [responses, setResponses] = useState<AttendeeResponse[]>([]);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [canvasDraft, setCanvasDraft] = useState<string>(initialSession.workingCanvasLive || '');
  const [parkingText, setParkingText] = useState('');
  const [parkingItems, setParkingItems] = useState<ParkingLotItem[]>(instance.parkingLot || []);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPresenterUrl, setCopiedPresenterUrl] = useState(false);
  const [savingCanvas, setSavingCanvas] = useState(false);
  const [ending, setEnding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [backdropError, setBackdropError] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState<number>(
    Math.max(60, (initialSession.activeStage?.durationMinutes || 5) * 60)
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const timerChannelRef = useRef<BroadcastChannel | null>(null);
  const timerSenderIdRef = useRef<string>(`host_${Math.random().toString(36).slice(2, 9)}`);
  const lastRemoteStageKeyRef = useRef<string>(
    `${initialSession.activeExerciseId}_${initialSession.activeStageId}`
  );

  const flattenedSteps = useMemo(() => {
    const steps: Array<{ exercise: InstanceExercise; exerciseIndex: number; stageIndex: number }> = [];
    exercises.forEach((ex, exIdx) => {
      const stages = ex.stages?.length
        ? ex.stages
        : [
            {
              id: 'default_stage',
              title: ex.title,
              stageType: 'facilitator_slide' as const,
              durationMinutes: ex.durationMinutes,
              prompt: ex.purpose,
              description: ex.primaryOutcome,
              isAnonymous: true,
              options: [],
              allowMultiple: false,
              fields: [],
            },
          ];
      stages.forEach((_, sIdx) =>
        steps.push({ exercise: ex, exerciseIndex: exIdx, stageIndex: sIdx })
      );
    });
    return steps;
  }, [exercises]);

  const currentStepIdx = Math.max(
    0,
    flattenedSteps.findIndex(
      (s) =>
        s.exercise.id === session.activeExerciseId &&
        (s.exercise.stages?.[s.stageIndex]?.id || 'default_stage') === session.activeStageId
    )
  );
  const currentStep = flattenedSteps[currentStepIdx] || flattenedSteps[0];
  const currentExercise = currentStep?.exercise;
  const currentStage = session.activeStage;

  useEffect(() => {
    const path = `liveSessions/${session.id}`;
    const unsub = onSnapshot(
      doc(db, 'liveSessions', session.id),
      (snap) => {
        if (!snap.exists()) return;
        const incoming = { id: snap.id, ...(snap.data() as Omit<LiveSession, 'id'>) };
        const incomingStageKey = `${incoming.activeExerciseId}_${incoming.activeStageId}`;
        setSession(incoming);
        if (incomingStageKey !== lastRemoteStageKeyRef.current) {
          lastRemoteStageKeyRef.current = incomingStageKey;
          setCanvasDraft(incoming.workingCanvasLive || '');
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
    return unsub;
  }, [session.id]);

  useEffect(() => {
    const path = `liveSessions/${session.id}/responses`;
    const q = query(collection(db, 'liveSessions', session.id, 'responses'), limit(500));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AttendeeResponse, 'id'>),
        }));
        setResponses(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [session.id]);

  useEffect(() => {
    const path = `liveSessions/${session.id}/boardItems`;
    const q = query(collection(db, 'liveSessions', session.id, 'boardItems'), limit(300));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BoardItem, 'id'>),
        }));
        setBoardItems(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [session.id]);

  const liveSummary = useMemo(
    () => computeStageSummary(currentStage, responses, boardItems),
    [currentStage, responses, boardItems]
  );

  const effectiveTheme = useMemo(
    () =>
      ensureAccessibleTheme(
        currentStage?.styleOverride ||
          currentExercise?.styleOverride ||
          instance.styleTheme ||
          DEFAULT_WORKSHOP_THEME
      ),
    [currentStage?.styleOverride, currentExercise?.styleOverride, instance.styleTheme]
  );

  const effectiveAudienceMode: AudienceViewMode =
    session.activeAudienceMode ||
    currentStage?.audienceView?.mode ||
    (currentStage && isNonInteractiveSlideType(currentStage.stageType)
      ? 'mirror_slide'
      : 'interactive');

  const activeStageKey = `${session.activeExerciseId}_${session.activeStageId}`;

  useEffect(() => {
    setTimerRunning(false);
    setTimerSeconds(Math.max(60, (currentStage?.durationMinutes || 5) * 60));
  }, [currentStage?.id, currentStepIdx, currentStage?.durationMinutes]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(`ot_workshop_timer_${session.id}`);
    timerChannelRef.current = ch;
    ch.onmessage = (
      event: MessageEvent<{
        type: string;
        stageKey: string;
        remainingSeconds: number;
        isRunning: boolean;
        senderId: string;
      }>
    ) => {
      const msg = event.data;
      if (!msg || msg.type !== 'TIMER_SYNC' || msg.senderId === timerSenderIdRef.current) return;
      if (msg.stageKey && activeStageKey && msg.stageKey !== activeStageKey) return;
      setTimerSeconds(Math.max(0, Number(msg.remainingSeconds) || 0));
      setTimerRunning(Boolean(msg.isRunning));
    };
    return () => {
      ch.close();
      timerChannelRef.current = null;
    };
  }, [session.id, activeStageKey]);

  const broadcastTimer = useCallback(
    (nextSeconds: number, nextRunning: boolean) => {
      timerChannelRef.current?.postMessage({
        type: 'TIMER_SYNC',
        stageKey: activeStageKey,
        remainingSeconds: nextSeconds,
        isRunning: nextRunning,
        senderId: timerSenderIdRef.current,
      });
    },
    [activeStageKey]
  );

  const formattedTimer = `${String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:${String(
    timerSeconds % 60
  ).padStart(2, '0')}`;
  const progressPct = flattenedSteps.length
    ? Math.round(((currentStepIdx + 1) / flattenedSteps.length) * 100)
    : 100;

  useEffect(() => {
    if (!session.showResultsToAttendees) return;
    const timer = setTimeout(() => {
      void publishLiveCanvasAndSummary({
        sessionId: session.id,
        workingCanvasLive: canvasDraft,
        publicSummary: liveSummary,
        showResultsToAttendees: true,
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [session.showResultsToAttendees, liveSummary, session.id, canvasDraft]);

  const goToStep = async (nextIdx: number) => {
    const target = flattenedSteps[nextIdx];
    if (!target) return;
    const ex = target.exercise;
    const st = ex.stages?.[target.stageIndex] || currentStage;
    const nextCanvas =
      ex.id === currentExercise?.id
        ? canvasDraft
        : ex.confirmedCanvasText || ex.workingCanvasTemplate || '';
    const nextSummary = computeStageSummary(st, responses, boardItems);
    const nextAudMode: AudienceViewMode =
      st.audienceView?.mode ||
      (isNonInteractiveSlideType(st.stageType) ? 'mirror_slide' : 'interactive');
    const nextTheme = ensureAccessibleTheme(
      st.styleOverride || ex.styleOverride || instance.styleTheme || DEFAULT_WORKSHOP_THEME
    );

    setCanvasDraft(nextCanvas);
    lastRemoteStageKeyRef.current = `${ex.id}_${st.id}`;
    const updated: LiveSession = {
      ...session,
      activeExerciseId: ex.id,
      activeExerciseTitle: ex.title,
      activeStageId: st.id,
      activeStage: st,
      activeAudienceMode: nextAudMode,
      activeTheme: nextTheme,
      workingCanvasLive: nextCanvas,
      publicSummary: nextSummary,
    };
    setSession(updated);

    await updateLiveSessionStage({
      sessionId: session.id,
      activeExerciseId: ex.id,
      activeExerciseTitle: ex.title,
      activeStage: st,
      acceptingResponses: session.acceptingResponses,
      showResultsToAttendees: session.showResultsToAttendees,
      workingCanvasLive: nextCanvas,
      publicSummary: nextSummary,
      activeAudienceMode: nextAudMode,
      activeTheme: nextTheme,
    });
  };

  const toggleAccepting = async () => {
    const next = !session.acceptingResponses;
    setSession({ ...session, acceptingResponses: next });
    await updateLiveSessionStage({
      sessionId: session.id,
      activeExerciseId: session.activeExerciseId,
      activeExerciseTitle: session.activeExerciseTitle,
      activeStage: session.activeStage,
      acceptingResponses: next,
      showResultsToAttendees: session.showResultsToAttendees,
      workingCanvasLive: canvasDraft,
      publicSummary: liveSummary,
      activeAudienceMode: effectiveAudienceMode,
      activeTheme: effectiveTheme,
    });
  };

  const toggleShowSummary = async () => {
    const next = !session.showResultsToAttendees;
    setSession({ ...session, showResultsToAttendees: next, publicSummary: liveSummary });
    await publishLiveCanvasAndSummary({
      sessionId: session.id,
      workingCanvasLive: canvasDraft,
      publicSummary: liveSummary,
      showResultsToAttendees: next,
    });
  };

  const handleOverrideAudienceMode = async (mode: AudienceViewMode) => {
    setSession({ ...session, activeAudienceMode: mode });
    await publishLiveCanvasAndSummary({
      sessionId: session.id,
      workingCanvasLive: canvasDraft,
      publicSummary: liveSummary,
      showResultsToAttendees: session.showResultsToAttendees,
      activeAudienceMode: mode,
    });
  };

  const handleConfirmCanvas = async () => {
    if (!currentExercise) return;
    setSavingCanvas(true);
    try {
      await confirmInstanceExerciseDecision({
        instanceId: instance.id,
        exerciseId: currentExercise.id,
        confirmedCanvasText: canvasDraft,
      });
      await publishLiveCanvasAndSummary({
        sessionId: session.id,
        workingCanvasLive: canvasDraft,
        publicSummary: liveSummary,
        showResultsToAttendees: session.showResultsToAttendees,
      });
      onExercisesUpdated(
        exercises.map((e) =>
          e.id === currentExercise.id
            ? { ...e, confirmedCanvasText: canvasDraft, isLocked: true }
            : e
        )
      );
      setNotice(`Confirmed and locked outcome for "${currentExercise.title}".`);
      setTimeout(() => setNotice(null), 3500);
    } finally {
      setSavingCanvas(false);
    }
  };

  const handleAddParkingItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parkingText.trim()) return;
    const nextItem: ParkingLotItem = {
      id: generateId('pk'),
      text: parkingText.trim().slice(0, 300),
      category: currentExercise?.title || 'General',
      addedAt: new Date().toISOString(),
    };
    const nextList = [...parkingItems, nextItem];
    setParkingItems(nextList);
    setParkingText('');
    await updateInstanceParkingLot(instance.id, nextList);
    onInstanceUpdated({ ...instance, parkingLot: nextList });
  };

  const handleEndSession = async () => {
    setEnding(true);
    try {
      await endLiveSession({
        ...session,
        workingCanvasLive: canvasDraft,
        publicSummary: liveSummary,
      });
      onSessionEnded();
    } finally {
      setEnding(false);
    }
  };

  const joinUrl = `${window.location.origin}/?session=${session.id}`;
  const presentUrl = `${window.location.origin}/?present=${session.id}`;
  const nextInteractiveIdx = flattenedSteps.findIndex(
    (step, idx) =>
      idx > currentStepIdx &&
      !isNonInteractiveSlideType(step.exercise.stages?.[step.stageIndex]?.stageType || 'presentation_slide')
  );

  return (
    <div className="min-h-screen bg-[#0B1221] flex flex-col">
      {/* Executive Keynote Top Header with Layered Glass Backdrop */}
      <header className="relative overflow-hidden bg-[#070D1B] border-b border-white/10">
        {!backdropError && (
          <img
            src={STAGE_BACKDROP_IMG}
            alt="Executive presentation stage backdrop"
            referrerPolicy="no-referrer"
            onError={() => setBackdropError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D1B]/95 via-[#0A152C]/85 to-[#070D1B]/95 pointer-events-none" />

        <div className="relative z-10 max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Exit Stage
            </button>
            <span className="text-white/20" aria-hidden="true">
              |
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-blue-300 font-medium">
                <span className="truncate">{instance.customerName}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400 truncate">{session.activeExerciseTitle}</span>
              </div>
              <p className="font-display text-base font-semibold text-white truncate">
                {instance.title}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleAccepting}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                session.acceptingResponses
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {session.acceptingResponses ? (
                <>
                  <PlayCircle className="w-3.5 h-3.5" />
                  Responses Open
                </>
              ) : (
                <>
                  <PauseCircle className="w-3.5 h-3.5" />
                  Responses Paused
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleShowSummary}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                session.showResultsToAttendees
                  ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white'
                  : 'border-white/15 bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              {session.showResultsToAttendees ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Sharing Summary Live
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Share Summary to Room
                </>
              )}
            </button>

            <div className="inline-flex items-center rounded-lg border border-white/15 bg-white/8 overflow-hidden">
              <a
                href={presentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 transition-colors whitespace-nowrap"
                title="Open clean attendee-safe Presenter View in a new browser tab"
              >
                <ExternalLink className="w-3.5 h-3.5 text-blue-300" />
                Presenter View
              </a>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(presentUrl);
                  setCopiedPresenterUrl(true);
                  setTimeout(() => setCopiedPresenterUrl(false), 2000);
                }}
                className="px-2.5 py-2 border-l border-white/15 text-slate-300 hover:text-white hover:bg-white/15 transition-colors"
                aria-label="Copy Presenter View URL"
                title="Copy Presenter View URL"
              >
                {copiedPresenterUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <button
              type="button"
              disabled={ending}
              onClick={handleEndSession}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-900 bg-white rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0B5FFF]" />
              {ending ? 'Closing...' : 'End & Summary Slides'}
            </button>
          </div>
        </div>

        {/* Workshop Journey Strip */}
        <div className="relative z-10 border-t border-white/10 bg-[#060B17]/75">
          <div className="max-w-[1440px] mx-auto px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
            {flattenedSteps.map((step, idx) => {
              const st = step.exercise.stages?.[step.stageIndex];
              const isCurrent = idx === currentStepIdx;
              const isDone = idx < currentStepIdx;
              return (
                <button
                  key={`${step.exercise.id}_${step.stageIndex}`}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-[#0B5FFF] text-white font-semibold'
                      : isDone
                      ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                      : 'text-slate-400 hover:text-white hover:bg-white/8'
                  }`}
                >
                  <span className="font-mono tabular-nums opacity-80">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate max-w-[160px]">{st?.title || step.exercise.title}</span>
                </button>
              );
            })}
          </div>
          <div className="h-0.5 w-full bg-white/10">
            <div
              className="h-full bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      {notice && (
        <div className="bg-emerald-950/90 border-b border-emerald-500/30 px-6 py-2.5 text-xs text-emerald-200 font-medium">
          <div className="max-w-[1440px] mx-auto">{notice}</div>
        </div>
      )}

      {/* Main Boardroom Theater Grid */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Elevated Hero Presentation Stage (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden">
            {/* Crisp Stage Meta Bar */}
            <div className="px-8 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2.5 text-slate-500">
                <span className="font-mono font-semibold tabular-nums" style={{ color: effectiveTheme.primaryColor }}>
                  Page {String(currentStepIdx + 1).padStart(2, '0')} /{' '}
                  {String(flattenedSteps.length).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-800">
                  {STAGE_TYPE_LABEL[currentStage.stageType] || 'Page'}
                </span>
                <span aria-hidden="true">·</span>
                <select
                  value={effectiveAudienceMode}
                  onChange={(e) => void handleOverrideAudienceMode(e.target.value as AudienceViewMode)}
                  className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded-md text-slate-700"
                  title="Control what attendees currently see on their devices"
                >
                  <option value="interactive">Audience: Interactive</option>
                  <option value="mirror_slide">Audience: Mirror Slide</option>
                  <option value="hidden_focus">Audience: Hide Screen (Focus Here)</option>
                  <option value="custom_message">Audience: Custom Directive</option>
                </select>
              </div>

              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1 bg-white">
                  <Timer
                    className={`w-3.5 h-3.5 ${
                      timerSeconds <= 60 ? 'text-amber-600' : 'text-slate-500'
                    }`}
                  />
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      timerSeconds <= 60 ? 'text-amber-700' : 'text-slate-800'
                    }`}
                  >
                    {formattedTimer}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTimerRunning((r) => {
                        const next = !r;
                        broadcastTimer(timerSeconds, next);
                        return next;
                      })
                    }
                    className="p-0.5 text-slate-600 hover:text-[#0B5FFF]"
                    aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSec = Math.max(60, (currentStage?.durationMinutes || 5) * 60);
                      setTimerRunning(false);
                      setTimerSeconds(nextSec);
                      broadcastTimer(nextSec, false);
                    }}
                    className="p-0.5 text-slate-500 hover:text-slate-900"
                    aria-label="Reset timer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>

                <span className="font-mono tabular-nums text-slate-900 font-semibold">
                  {liveSummary.totalResponses} input{liveSummary.totalResponses === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Animated Stage Body */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${currentExercise?.id}_${currentStage.id}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="p-8 space-y-6"
                style={{
                  backgroundColor: effectiveTheme.surfaceColor,
                  color: effectiveTheme.textColor,
                  fontFamily: effectiveTheme.bodyFont,
                }}
              >
                <div className="space-y-3">
                  <h1
                    className="font-display text-2xl md:text-4xl font-bold text-balance leading-tight tracking-tight"
                    style={{ fontFamily: effectiveTheme.headingFont, color: effectiveTheme.textColor }}
                  >
                    {currentStage.prompt || currentStage.title}
                  </h1>
                  {currentStage.description &&
                    currentStage.stageType !== 'facilitator_slide' &&
                    currentStage.stageType !== 'presentation_slide' && (
                      <p
                        className="text-base leading-relaxed max-w-3xl"
                        style={{ color: effectiveTheme.mutedTextColor }}
                      >
                        {currentStage.description}
                      </p>
                    )}
                </div>

                {currentStage.stageType === 'drawing_canvas' ? (
                  <DrawingCanvasStage
                    role="host"
                    sessionId={session.id}
                    instanceId={instance.id}
                    exerciseId={currentExercise?.id || session.activeExerciseId}
                    hostId={instance.hostId}
                    stage={currentStage}
                    theme={effectiveTheme}
                  />
                ) : COLLABORATIVE_OR_SLIDE_TYPES.has(currentStage.stageType) ? (
                  <CollaborativeStagePanel
                    role="host"
                    sessionId={session.id}
                    instanceId={instance.id}
                    exerciseId={currentExercise?.id || session.activeExerciseId}
                    stage={currentStage}
                    boardItems={boardItems}
                    acceptingResponses={session.acceptingResponses}
                    theme={effectiveTheme}
                  />
                ) : (
                  <LiveResultsViz stage={currentStage} summary={liveSummary} />
                )}

                {(currentStage.facilitatorNote || currentStage.facilitatorView?.privateCue) && (
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/90 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-900">Host Facilitation Cue</p>
                    <p className="leading-relaxed">
                      {currentStage.facilitatorView?.privateCue || currentStage.facilitatorNote}
                    </p>
                  </div>
                )}

                {isNonInteractiveSlideType(currentStage.stageType) && (
                  <div className="p-4 rounded-xl border border-[#0B5FFF]/25 bg-[#0B5FFF]/5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-800">
                    <span>
                      {effectiveAudienceMode === 'hidden_focus'
                        ? 'Attendee devices are currently hidden ("Eyes on Main Screen").'
                        : 'Attendee devices are mirroring this briefing content.'}
                    </span>
                    {nextInteractiveIdx !== -1 && (
                      <button
                        type="button"
                        onClick={() => goToStep(nextInteractiveIdx)}
                        className="px-3.5 py-1.5 font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
                      >
                        Jump to Next Activity (Page {nextInteractiveIdx + 1})
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Stage Stepper Footer */}
            <div className="px-8 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={currentStepIdx <= 0}
                onClick={() => goToStep(currentStepIdx - 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                Previous Stage
              </button>

              <span className="text-xs text-slate-500 hidden sm:inline truncate">
                {currentExercise?.title}
              </span>

              <button
                type="button"
                disabled={currentStepIdx >= flattenedSteps.length - 1}
                onClick={() => goToStep(currentStepIdx + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-40 whitespace-nowrap"
              >
                Next Stage
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Working Canvas & Decision Confirmation */}
          {currentExercise && (currentExercise.workingCanvasTemplate || canvasDraft) && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Live Working Canvas · {currentExercise.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Co-edit the charter statement live with executives, then confirm &amp; lock on
                    sponsor sign-off.
                  </p>
                </div>
                {currentExercise.isLocked ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <Lock className="w-3.5 h-3.5" />
                    Decision Confirmed &amp; Locked
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={savingCanvas}
                    onClick={handleConfirmCanvas}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingCanvas ? 'Locking...' : 'Confirm & Lock Decision'}
                  </button>
                )}
              </div>

              <textarea
                rows={4}
                disabled={currentExercise.isLocked}
                value={canvasDraft}
                onChange={(e) => setCanvasDraft(e.target.value)}
                className="w-full px-4 py-3 text-sm font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#0B5FFF] disabled:opacity-75"
              />
            </div>
          )}
        </div>

        {/* Right: Spotlight QR Join Dock & Parking Lot (4 cols) */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-[#070D1B] border border-white/15 rounded-2xl p-6 text-center space-y-5 text-white">
            <div className="space-y-1">
              <p className="text-xs font-medium text-blue-300">Scan QR to Participate Live</p>
              <p className="font-display text-base font-semibold text-white">
                {instance.customerName} Room
              </p>
            </div>

            <div className="inline-flex p-4 bg-white rounded-2xl shadow-lg">
              <QRCodeSVG value={joinUrl} size={188} level="M" fgColor="#070D1B" bgColor="#FFFFFF" />
            </div>

            <div className="pt-3 border-t border-white/10 space-y-1">
              <p className="text-xs text-slate-400">Or enter Join Code at /join</p>
              <p className="font-mono text-3xl font-bold tracking-[0.22em] text-blue-400 tabular-nums">
                {session.joinCode}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-left pt-2">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">Stage Inputs</p>
                <p className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                  {liveSummary.totalResponses}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">Total Session</p>
                <p className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                  {responses.length}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(joinUrl);
                setCopiedUrl(true);
                setTimeout(() => setCopiedUrl(false), 2000);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-900 bg-white rounded-xl hover:bg-slate-100 transition-colors"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Attendee Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Attendee URL
                </>
              )}
            </button>
          </div>

          {/* Parking Lot Panel */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">Parking Lot</h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {parkingItems.length}
              </span>
            </div>
            <form onSubmit={handleAddParkingItem} className="flex items-center gap-2">
              <input
                type="text"
                value={parkingText}
                onChange={(e) => setParkingText(e.target.value)}
                placeholder="Log out-of-scope follow-up..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
              />
              <button
                type="submit"
                className="p-2 text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1]"
                aria-label="Add parking lot item"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {parkingItems.length > 0 && (
              <ul className="divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs text-slate-700">
                {parkingItems.map((item) => (
                  <li key={item.id} className="py-2">
                    <p>{item.text}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.category}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
