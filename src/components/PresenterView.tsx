import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  getInstanceExercises,
  getWorkshopInstance,
  updateLiveSessionStage,
} from '../lib/firestoreService';
import {
  computeStageSummary,
  DEFAULT_WORKSHOP_THEME,
  ensureAccessibleTheme,
  isNonInteractiveSlideType,
  STAGE_TYPE_LABEL,
} from '../lib/templateUtils';
import type {
  AttendeeResponse,
  AudienceViewMode,
  BoardItem,
  InstanceExercise,
  LiveSession,
  WorkshopInstance,
} from '../types/workshop';
import { CollaborativeStagePanel } from './CollaborativeStagePanel';
import { DrawingCanvasStage } from './DrawingCanvasStage';
import { LiveResultsViz } from './LiveResultsViz';

interface PresenterViewProps {
  sessionId: string;
  onBackToPortal: () => void;
}

interface TimerBroadcastMessage {
  type: 'TIMER_SYNC';
  stageKey: string;
  remainingSeconds: number;
  isRunning: boolean;
  senderId: string;
}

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

export function PresenterView({ sessionId, onBackToPortal }: PresenterViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const senderIdRef = useRef<string>(`presenter_${Math.random().toString(36).slice(2, 9)}`);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const [session, setSession] = useState<LiveSession | null>(null);
  const [instance, setInstance] = useState<WorkshopInstance | null>(null);
  const [exercises, setExercises] = useState<InstanceExercise[]>([]);
  const [responses, setResponses] = useState<AttendeeResponse[]>([]);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  const [timerSeconds, setTimerSeconds] = useState<number>(300);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Subscribe to live session document
  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    const unsub = onSnapshot(
      doc(db, 'liveSessions', sessionId),
      (snap) => {
        if (!snap.exists()) {
          setErrorMsg('This live workshop session was not found or has been removed.');
          setSession(null);
          setLoading(false);
          return;
        }
        setSession({ id: snap.id, ...(snap.data() as Omit<LiveSession, 'id'>) });
        setErrorMsg(null);
        setLoading(false);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
          setErrorMsg('Sign in with the workshop host account to open Presenter View.');
        } else {
          setErrorMsg(msg || 'Unable to connect to the live workshop session.');
        }
        setLoading(false);
      }
    );
    return unsub;
  }, [sessionId]);

  // Load parent instance & exercises once instanceId is known (enables Prev/Next nav)
  const loadedInstanceId = session?.instanceId || '';
  useEffect(() => {
    if (!loadedInstanceId) return;
    let cancelled = false;
    Promise.all([
      getWorkshopInstance(loadedInstanceId),
      getInstanceExercises(loadedInstanceId),
    ])
      .then(([inst, exList]) => {
        if (cancelled) return;
        setInstance(inst);
        setExercises(exList);
      })
      .catch(() => {
        // Keep presenter view read-only if instance metadata cannot be loaded
      });
    return () => {
      cancelled = true;
    };
  }, [loadedInstanceId]);

  // Subscribe to live responses (host-authorized)
  useEffect(() => {
    const q = query(collection(db, 'liveSessions', sessionId, 'responses'), limit(500));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setResponses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendeeResponse, 'id'>) }))
        );
      },
      () => {
        // Gracefully keep current state if read is denied
      }
    );
    return unsub;
  }, [sessionId]);

  // Subscribe to live board items
  useEffect(() => {
    const q = query(collection(db, 'liveSessions', sessionId, 'boardItems'), limit(300));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setBoardItems(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BoardItem, 'id'>) }))
        );
      },
      () => {
        // Gracefully keep current state if read is denied
      }
    );
    return unsub;
  }, [sessionId]);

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

  const currentStepIdx = useMemo(() => {
    if (!session || flattenedSteps.length === 0) return -1;
    return flattenedSteps.findIndex(
      (s) =>
        s.exercise.id === session.activeExerciseId &&
        (s.exercise.stages?.[s.stageIndex]?.id || 'default_stage') === session.activeStageId
    );
  }, [session, flattenedSteps]);

  const currentStage = session?.activeStage;
  const currentExercise = currentStepIdx >= 0 ? flattenedSteps[currentStepIdx]?.exercise : undefined;
  const stageKey = session ? `${session.activeExerciseId}_${session.activeStageId}` : '';

  const liveSummary = useMemo(
    () => computeStageSummary(currentStage, responses, boardItems),
    [currentStage, responses, boardItems]
  );

  const effectiveTheme = useMemo(
    () =>
      ensureAccessibleTheme(
        currentStage?.styleOverride ||
          currentExercise?.styleOverride ||
          session?.activeTheme ||
          instance?.styleTheme ||
          DEFAULT_WORKSHOP_THEME
      ),
    [
      currentStage?.styleOverride,
      currentExercise?.styleOverride,
      session?.activeTheme,
      instance?.styleTheme,
    ]
  );

  // Reset timer when stage changes
  useEffect(() => {
    if (!currentStage) return;
    setTimerRunning(false);
    setTimerSeconds(Math.max(60, (currentStage.durationMinutes || 5) * 60));
  }, [stageKey, currentStage?.durationMinutes]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  // BroadcastChannel timer synchronization with Host Console tab
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(`ot_workshop_timer_${sessionId}`);
    channelRef.current = ch;
    ch.onmessage = (event: MessageEvent<TimerBroadcastMessage>) => {
      const msg = event.data;
      if (!msg || msg.type !== 'TIMER_SYNC' || msg.senderId === senderIdRef.current) return;
      if (msg.stageKey && stageKey && msg.stageKey !== stageKey) return;
      setTimerSeconds(Math.max(0, Number(msg.remainingSeconds) || 0));
      setTimerRunning(Boolean(msg.isRunning));
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [sessionId, stageKey]);

  const broadcastTimer = useCallback(
    (nextSeconds: number, nextRunning: boolean) => {
      channelRef.current?.postMessage({
        type: 'TIMER_SYNC',
        stageKey,
        remainingSeconds: nextSeconds,
        isRunning: nextRunning,
        senderId: senderIdRef.current,
      } satisfies TimerBroadcastMessage);
    },
    [stageKey]
  );

  const toggleTimer = useCallback(() => {
    setTimerRunning((prev) => {
      const next = !prev;
      broadcastTimer(timerSeconds, next);
      return next;
    });
  }, [broadcastTimer, timerSeconds]);

  const resetTimer = useCallback(() => {
    const nextSec = Math.max(60, (currentStage?.durationMinutes || 5) * 60);
    setTimerRunning(false);
    setTimerSeconds(nextSec);
    broadcastTimer(nextSec, false);
  }, [broadcastTimer, currentStage?.durationMinutes]);

  const goToStep = useCallback(
    async (nextIdx: number) => {
      if (!session || navigating) return;
      const target = flattenedSteps[nextIdx];
      if (!target) return;
      const ex = target.exercise;
      const st = ex.stages?.[target.stageIndex] || session.activeStage;
      const nextCanvas =
        ex.id === session.activeExerciseId
          ? session.workingCanvasLive || ''
          : ex.confirmedCanvasText || ex.workingCanvasTemplate || '';
      const nextSummary = computeStageSummary(st, responses, boardItems);
      const nextAudMode: AudienceViewMode =
        st.audienceView?.mode ||
        (isNonInteractiveSlideType(st.stageType) ? 'mirror_slide' : 'interactive');
      const nextTheme = ensureAccessibleTheme(
        st.styleOverride || ex.styleOverride || instance?.styleTheme || DEFAULT_WORKSHOP_THEME
      );

      setNavigating(true);
      setNavError(null);
      try {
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
      } catch (err) {
        let friendly = 'Unable to change stage.';
        if (err instanceof Error && err.message) {
          try {
            const parsed = JSON.parse(err.message);
            friendly = parsed?.error || err.message;
          } catch {
            friendly = err.message;
          }
        }
        setNavError(friendly);
      } finally {
        setNavigating(false);
      }
    },
    [session, navigating, flattenedSteps, responses, boardItems, instance?.styleTheme]
  );

  // Fullscreen state tracking
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await rootRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  }, []);

  // Keyboard shortcuts: Left/Right arrows navigate, Space toggles timer, F toggles fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' && currentStepIdx >= 0 && currentStepIdx < flattenedSteps.length - 1) {
        e.preventDefault();
        void goToStep(currentStepIdx + 1);
      } else if (e.key === 'ArrowLeft' && currentStepIdx > 0) {
        e.preventDefault();
        void goToStep(currentStepIdx - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleTimer();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentStepIdx, flattenedSteps.length, goToStep, toggleTimer, toggleFullscreen]);

  const formattedTimer = `${String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:${String(
    timerSeconds % 60
  ).padStart(2, '0')}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1221] flex items-center justify-center p-6 text-slate-300">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
          <span>Loading Presenter View...</span>
        </div>
      </div>
    );
  }

  if (errorMsg || !session || !currentStage) {
    return (
      <div className="min-h-screen bg-[#0B1221] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <h1 className="font-display text-lg font-bold text-slate-900">
            Presenter View Unavailable
          </h1>
          <p className="text-sm text-slate-600">
            {errorMsg || 'Unable to load the active workshop stage.'}
          </p>
          <button
            type="button"
            onClick={onBackToPortal}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1]"
          >
            Back to Portal
          </button>
        </div>
      </div>
    );
  }

  if (!session.isActive) {
    return (
      <div className="min-h-screen bg-[#0B1221] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Workshop Session Concluded
          </h1>
          <p className="text-sm text-slate-600">
            Thank you for participating in {session.workshopTitle}.
          </p>
        </div>
      </div>
    );
  }

  const totalSteps = flattenedSteps.length;
  const pageNumber = currentStepIdx >= 0 ? currentStepIdx + 1 : 0;
  const progressPct = totalSteps > 0 && pageNumber > 0 ? Math.round((pageNumber / totalSteps) * 100) : 0;
  const canPrev = currentStepIdx > 0 && !navigating;
  const canNext = currentStepIdx >= 0 && currentStepIdx < totalSteps - 1 && !navigating;

  return (
    <div
      ref={rootRef}
      className="min-h-screen bg-[#0B1221] flex flex-col justify-between"
      style={{ fontFamily: effectiveTheme.bodyFont }}
    >
      {/* Main Clean Projection Stage */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div
          className="w-full max-w-6xl rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
          style={{
            backgroundColor: effectiveTheme.surfaceColor,
            color: effectiveTheme.textColor,
          }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`${session.activeExerciseId}_${currentStage.id}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="p-8 sm:p-10 lg:p-14 space-y-8 min-h-[68vh] flex flex-col justify-center"
            >
              <div className="space-y-3">
                <p
                  className="text-xs font-medium tracking-wide"
                  style={{ color: effectiveTheme.mutedTextColor }}
                >
                  {session.customerName}
                  <span className="mx-2 opacity-50" aria-hidden="true">·</span>
                  {session.activeExerciseTitle}
                </p>

                <h1
                  className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-balance leading-tight tracking-tight"
                  style={{
                    fontFamily: effectiveTheme.headingFont,
                    color: effectiveTheme.textColor,
                  }}
                >
                  {currentStage.prompt || currentStage.title}
                </h1>

                {currentStage.description &&
                  currentStage.stageType !== 'facilitator_slide' &&
                  currentStage.stageType !== 'presentation_slide' && (
                    <p
                      className="text-base lg:text-lg leading-relaxed max-w-4xl"
                      style={{ color: effectiveTheme.mutedTextColor }}
                    >
                      {currentStage.description}
                    </p>
                  )}
              </div>

              {currentStage.stageType === 'drawing_canvas' ? (
                <DrawingCanvasStage
                  role="attendee"
                  sessionId={session.id}
                  instanceId={session.instanceId}
                  exerciseId={session.activeExerciseId}
                  hostId={session.hostId}
                  stage={currentStage}
                  theme={effectiveTheme}
                />
              ) : COLLABORATIVE_OR_SLIDE_TYPES.has(currentStage.stageType) ? (
                <CollaborativeStagePanel
                  role="attendee"
                  displayOnly={true}
                  sessionId={session.id}
                  instanceId={session.instanceId}
                  exerciseId={session.activeExerciseId}
                  stage={currentStage}
                  boardItems={boardItems}
                  acceptingResponses={session.acceptingResponses}
                  theme={effectiveTheme}
                />
              ) : (
                <LiveResultsViz stage={currentStage} summary={liveSummary} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Compact Bottom Navigation & Timer Bar */}
      <footer className="relative bg-[#070D1B] border-t border-white/10 text-slate-200">
        {totalSteps > 0 && (
          <div className="h-0.5 w-full bg-white/10">
            <div
              className="h-full bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {navError && (
          <div className="px-6 py-1.5 bg-red-950/90 border-b border-red-500/30 text-xs text-red-200">
            {navError}
          </div>
        )}

        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Left: Stage Navigation & Page Number */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => void goToStep(currentStepIdx - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/8 border border-white/10 rounded-lg hover:bg-white/15 disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
              aria-label="Previous stage"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Prev</span>
            </button>

            <span className="font-mono text-xs font-semibold tabular-nums text-white whitespace-nowrap">
              {totalSteps > 0
                ? `${String(pageNumber).padStart(2, '0')} / ${String(totalSteps).padStart(2, '0')}`
                : '-- / --'}
            </span>

            <button
              type="button"
              disabled={!canNext}
              onClick={() => void goToStep(currentStepIdx + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-35 transition-colors whitespace-nowrap shrink-0"
              aria-label="Next stage"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Center: Unboxed Stage Type Label */}
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 truncate min-w-0">
            <span className="truncate">{STAGE_TYPE_LABEL[currentStage.stageType] || 'Stage'}</span>
            {!COLLABORATIVE_OR_SLIDE_TYPES.has(currentStage.stageType) &&
              currentStage.stageType !== 'drawing_canvas' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-300 shrink-0">
                    {liveSummary.totalResponses} input{liveSummary.totalResponses === 1 ? '' : 's'}
                  </span>
                </>
              )}
          </div>

          {/* Right: Compact Countdown Timer & Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/8 border border-white/10">
              <Timer
                className={`w-3.5 h-3.5 shrink-0 ${
                  timerSeconds <= 60 ? 'text-amber-400' : 'text-slate-400'
                }`}
              />
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  timerSeconds <= 60 ? 'text-amber-300' : 'text-white'
                }`}
              >
                {formattedTimer}
              </span>
              <button
                type="button"
                onClick={toggleTimer}
                className="p-0.5 text-slate-300 hover:text-white transition-colors"
                aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                title={timerRunning ? 'Pause timer (Space)' : 'Start timer (Space)'}
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="p-0.5 text-slate-400 hover:text-white transition-colors"
                aria-label="Reset timer"
                title="Reset timer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="p-2 text-slate-300 hover:text-white bg-white/8 border border-white/10 rounded-lg hover:bg-white/15 transition-colors"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
