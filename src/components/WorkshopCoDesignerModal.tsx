import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Hammer,
  Info,
  Lightbulb,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { createDefaultStage, STAGE_TYPE_CATALOG, STAGE_TYPE_LABEL } from '../lib/templateUtils';
import type {
  AudienceViewMode,
  ExerciseStage,
  StageType,
  TemplateVariable,
} from '../types/workshop';
import type { ParsedMarkdownResult } from './MarkdownImportModal';

type CoDesignerMode = 'direct' | 'brainstorm' | 'grill_me';
type RightPaneTab = 'brief' | 'blueprint';

interface ProposedApproach {
  name: string;
  summary: string;
  tradeoff: string;
  recommended?: boolean;
}

interface DiscoveryState {
  phaseLabel: string;
  scopeTier: string;
  resolvedDecisions: string[];
  openQuestions: string[];
  risksOrBlindSpots: string[];
  proposedApproaches: ProposedApproach[];
  readyToBuildDraft: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  agentMode?: CoDesignerMode;
  focusedQuestion?: string;
  quickReplies?: string[];
}

interface WorkshopCoDesignerModalProps {
  onClose: () => void;
  onSaveDraft: (draft: ParsedMarkdownResult) => Promise<void>;
}

const VALID_STAGE_TYPES = Object.keys(STAGE_TYPE_LABEL) as StageType[];

interface ModeMeta {
  id: CoDesignerMode;
  label: string;
  shortLabel: string;
  tagline: string;
  placeholder: string;
  thinkingLabel: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  starterHoverClass: string;
  activeTabBorder: string;
  questionBoxClass: string;
  quickReplyClass: string;
  starters: string[];
}

const MODE_META: Record<CoDesignerMode, ModeMeta> = {
  direct: {
    id: 'direct',
    label: 'Direct Co-Design',
    shortLabel: 'Direct',
    tagline: 'Describe your idea directly and watch the runnable blueprint update on every turn.',
    placeholder: 'Describe your workshop idea, audience, timebox, or ask to tweak any stage...',
    thinkingLabel: 'Drafting workshop structure and engagement cues...',
    accentText: 'text-[#0B5FFF]',
    accentBg: 'bg-[#0B5FFF]/5',
    accentBorder: 'border-[#0B5FFF]/30',
    starterHoverClass: 'hover:border-[#0B5FFF]',
    activeTabBorder: 'border-[#0B5FFF] text-[#0B5FFF]',
    questionBoxClass: 'bg-[#0B5FFF]/5 border-[#0B5FFF]/20 text-slate-800',
    quickReplyClass:
      'text-[#0B5FFF] bg-[#0B5FFF]/6 border-[#0B5FFF]/25 hover:bg-[#0B5FFF]/12',
    starters: [
      'We have a 90-minute AI Ambition workshop with an insurance CIO and skeptical VP leads — mix briefing slides, a coffee break, live Q&A, and a 2×2 prioritization matrix.',
      'Design an engaging 60-minute Content Cloud & Governance discovery session with sticky-note whiteboard zones and an action item register.',
      'I want a lively 2-hour workshop to turn a customer’s vague automation goals into an agreed 90-day pilot roadmap.',
    ],
  },
  brainstorm: {
    id: 'brainstorm',
    label: 'Brainstorming Partner',
    shortLabel: 'Brainstorm',
    tagline: 'Explore purpose, scope tier & distinct workshop concepts — one focused question at a time.',
    placeholder: 'Share your rough goal or answer the focused question above...',
    thinkingLabel: 'Exploring workshop angles and distinct concept options...',
    accentText: 'text-emerald-700',
    accentBg: 'bg-emerald-50/70',
    accentBorder: 'border-emerald-200',
    starterHoverClass: 'hover:border-emerald-400',
    activeTabBorder: 'border-emerald-600 text-emerald-700',
    questionBoxClass: 'bg-emerald-50/80 border-emerald-200 text-slate-900',
    quickReplyClass:
      'text-emerald-800 bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/70',
    starters: [
      'Help me brainstorm a fresh workshop format for a global bank skeptical about enterprise AI governance.',
      'I have 2 hours with business and IT leaders who talk past each other — what workshop concepts could align them?',
      'Let’s explore creative ways to run a discovery session on legacy document workflows without boring slide decks.',
    ],
  },
  grill_me: {
    id: 'grill_me',
    label: 'Grill Me Coach',
    shortLabel: 'Grill Me',
    tagline: 'Stress-test assumptions, politics, timing & blind spots — one sharp question at a time.',
    placeholder: 'Defend your choice, pick a trade-off option, or clarify your constraint...',
    thinkingLabel: 'Probing assumptions, boardroom risks, and timing traps...',
    accentText: 'text-amber-800',
    accentBg: 'bg-amber-50/70',
    accentBorder: 'border-amber-200',
    starterHoverClass: 'hover:border-amber-400',
    activeTabBorder: 'border-amber-600 text-amber-800',
    questionBoxClass: 'bg-amber-50/80 border-amber-200 text-slate-900',
    quickReplyClass:
      'text-amber-900 bg-amber-50/70 border-amber-200 hover:bg-amber-100/70',
    starters: [
      'Grill my plan: 60 minutes with the CIO and 15 VPs to agree on AI priorities and leave with funded owners.',
      'Stress-test a half-day Content Cloud transformation workshop where Legal and Engineering disagree on risk.',
      'Challenge our assumption that executives will participate openly in a live consent vote during the first hour.',
    ],
  },
};

const MODE_ORDER: CoDesignerMode[] = ['direct', 'brainstorm', 'grill_me'];

const EMPTY_DISCOVERY: DiscoveryState = {
  phaseLabel: '',
  scopeTier: '',
  resolvedDecisions: [],
  openQuestions: [],
  risksOrBlindSpots: [],
  proposedApproaches: [],
  readyToBuildDraft: false,
};

function ModeIcon({ mode, className }: { mode: CoDesignerMode; className?: string }) {
  if (mode === 'brainstorm') return <Lightbulb className={className} />;
  if (mode === 'grill_me') return <ShieldAlert className={className} />;
  return <Compass className={className} />;
}

function hasDiscoveryContent(state: DiscoveryState): boolean {
  return Boolean(
    state.phaseLabel ||
      state.scopeTier ||
      state.resolvedDecisions.length ||
      state.openQuestions.length ||
      state.risksOrBlindSpots.length ||
      state.proposedApproaches.length
  );
}

function normalizeDiscoveryState(raw: unknown, fallback: DiscoveryState): DiscoveryState {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const toCleanStrings = (val: unknown, max: number) =>
    Array.isArray(val)
      ? val
          .map((item) => String(item || '').trim())
          .filter(Boolean)
          .slice(0, max)
      : [];

  const proposedRaw = Array.isArray(obj.proposedApproaches) ? obj.proposedApproaches : [];
  const proposedApproaches: ProposedApproach[] = proposedRaw
    .map((item) => {
      const p = (item || {}) as Record<string, unknown>;
      return {
        name: String(p.name || '').trim(),
        summary: String(p.summary || '').trim(),
        tradeoff: String(p.tradeoff || '').trim(),
        recommended: Boolean(p.recommended),
      };
    })
    .filter((p) => p.name && p.summary)
    .slice(0, 3);

  return {
    phaseLabel: typeof obj.phaseLabel === 'string' ? obj.phaseLabel.trim() : fallback.phaseLabel,
    scopeTier: typeof obj.scopeTier === 'string' ? obj.scopeTier.trim() : fallback.scopeTier,
    resolvedDecisions: Array.isArray(obj.resolvedDecisions)
      ? toCleanStrings(obj.resolvedDecisions, 12)
      : fallback.resolvedDecisions,
    openQuestions: Array.isArray(obj.openQuestions)
      ? toCleanStrings(obj.openQuestions, 6)
      : fallback.openQuestions,
    risksOrBlindSpots: Array.isArray(obj.risksOrBlindSpots)
      ? toCleanStrings(obj.risksOrBlindSpots, 6)
      : fallback.risksOrBlindSpots,
    proposedApproaches:
      proposedApproaches.length > 0 ? proposedApproaches : fallback.proposedApproaches,
    readyToBuildDraft: Boolean(obj.readyToBuildDraft),
  };
}

function normalizeDraft(raw: Record<string, unknown> | null | undefined): ParsedMarkdownResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const exercisesRaw = Array.isArray(raw.exercises) ? raw.exercises : [];
  return {
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : 'Co-Designed Customer Workshop',
    description: typeof raw.description === 'string' ? raw.description : '',
    variables: Array.isArray(raw.variables)
      ? (raw.variables as TemplateVariable[]).map((v, idx) => ({
          key: String(v.key || `var_${idx + 1}`),
          label: String(v.label || `Parameter ${idx + 1}`),
          type: ['text', 'textarea', 'list', 'date'].includes(v.type) ? v.type : 'text',
          defaultValue: String(v.defaultValue || ''),
          placeholder: String(v.placeholder || ''),
          required: Boolean(v.required),
        }))
      : [],
    exercises: exercisesRaw.map((exRaw, idx) => {
      const ex = (exRaw || {}) as Record<string, unknown>;
      const stagesRaw = Array.isArray(ex.stages) ? ex.stages : [];
      return {
        order: idx,
        title: String(ex.title || `Section ${idx + 1}`),
        purpose: String(ex.purpose || ''),
        durationMinutes: Math.max(5, Number(ex.durationMinutes) || 25),
        primaryOutcome: String(ex.primaryOutcome || ''),
        outOfScopeItems: Array.isArray(ex.outOfScopeItems) ? ex.outOfScopeItems.map(String) : [],
        workingCanvasTemplate: String(ex.workingCanvasTemplate || ''),
        stages: stagesRaw.map((stRaw, sIdx): ExerciseStage => {
          const st = (stRaw || {}) as Record<string, unknown>;
          const rawType = String(st.stageType || 'opentext') as StageType;
          const stageType = VALID_STAGE_TYPES.includes(rawType) ? rawType : 'opentext';
          const defaults = createDefaultStage(stageType, String(st.title || `Page ${sIdx + 1}`));
          const rawAud = (st.audienceView || {}) as Record<string, unknown>;
          const rawFac = (st.facilitatorView || {}) as Record<string, unknown>;
          const rawBoard = (st.boardConfig || {}) as Record<string, unknown>;
          const rawAgenda = (st.agendaConfig || {}) as Record<string, unknown>;

          return {
            ...defaults,
            id: `stg_${Date.now().toString(36)}_${idx}_${sIdx}`,
            title: String(st.title || defaults.title),
            stageType,
            durationMinutes: Math.max(1, Number(st.durationMinutes) || defaults.durationMinutes),
            prompt: String(st.prompt || defaults.prompt),
            description: String(st.description || defaults.description),
            facilitatorNote: String(st.facilitatorNote || ''),
            isAnonymous:
              stageType === 'consent_vote' || stageType === 'action_register'
                ? false
                : Boolean(st.isAnonymous ?? true),
            options: Array.isArray(st.options) ? st.options.map(String) : defaults.options,
            allowMultiple: Boolean(st.allowMultiple),
            fields: Array.isArray(st.fields)
              ? st.fields.map((fRaw) => {
                  const f = (fRaw || {}) as Record<string, unknown>;
                  return {
                    key: String(f.key || 'item'),
                    label: String(f.label || 'Item'),
                    prompt: String(f.prompt || ''),
                  };
                })
              : defaults.fields,
            facilitatorView: {
              notes: String(rawFac.notes || st.facilitatorNote || ''),
              layoutHint: defaults.facilitatorView?.layoutHint || 'activity',
              bullets: Array.isArray(rawFac.bullets)
                ? rawFac.bullets.map(String)
                : defaults.facilitatorView?.bullets || [],
              privateCue: String(rawFac.privateCue || st.facilitatorNote || ''),
            },
            audienceView: {
              mode: (['interactive', 'mirror_slide', 'hidden_focus', 'custom_message'].includes(
                String(rawAud.mode || '')
              )
                ? rawAud.mode
                : defaults.audienceView?.mode || 'interactive') as AudienceViewMode,
              focusTitle: String(rawAud.focusTitle || defaults.audienceView?.focusTitle || ''),
              focusMessage: String(rawAud.focusMessage || defaults.audienceView?.focusMessage || ''),
            },
            ...(defaults.boardConfig || st.boardConfig
              ? {
                  boardConfig: {
                    ...defaults.boardConfig,
                    ...(Array.isArray(rawBoard.columns) && rawBoard.columns.length
                      ? { columns: rawBoard.columns.map(String) }
                      : {}),
                    ...(rawBoard.xAxisLabel ? { xAxisLabel: String(rawBoard.xAxisLabel) } : {}),
                    ...(rawBoard.yAxisLabel ? { yAxisLabel: String(rawBoard.yAxisLabel) } : {}),
                  },
                }
              : {}),
            ...(defaults.agendaConfig || st.agendaConfig
              ? {
                  agendaConfig: {
                    mode: rawAgenda.mode === 'break' ? 'break' : defaults.agendaConfig?.mode || 'agenda',
                    resumeAtLabel: String(rawAgenda.resumeAtLabel || ''),
                    items: Array.isArray(rawAgenda.items)
                      ? rawAgenda.items.map((itRaw) => {
                          const it = (itRaw || {}) as Record<string, unknown>;
                          return {
                            time: String(it.time || 'Slot'),
                            title: String(it.title || 'Agenda Block'),
                            durationMinutes: Number(it.durationMinutes) || 10,
                          };
                        })
                      : defaults.agendaConfig?.items || [],
                  },
                }
              : {}),
            ...(stageType === 'drawing_canvas'
              ? {
                  canvasConfig: defaults.canvasConfig,
                }
              : {}),
          };
        }),
      };
    }),
  };
}

export function WorkshopCoDesignerModal({ onClose, onSaveDraft }: WorkshopCoDesignerModalProps) {
  const [mode, setMode] = useState<CoDesignerMode>('direct');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [buildingDraft, setBuildingDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedMarkdownResult | null>(null);
  const [discoveryState, setDiscoveryState] = useState<DiscoveryState>(EMPTY_DISCOVERY);
  const [attractionTips, setAttractionTips] = useState<string[]>([]);
  const [readyToSave, setReadyToSave] = useState(false);
  const [showGuardrails, setShowGuardrails] = useState(false);
  const [rightTab, setRightTab] = useState<RightPaneTab>('brief');

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const meta = MODE_META[mode];

  const loadPromptIntoComposer = (promptText: string) => {
    setInput(promptText);
    setError(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(promptText.length, promptText.length);
    });
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, buildingDraft]);

  const userMessageCount = messages.filter((m) => m.role === 'user').length;
  const isBusy = sending || buildingDraft;
  const canBuildDraft =
    !isBusy && (userMessageCount > 0 || hasDiscoveryContent(discoveryState));

  const switchMode = (nextMode: CoDesignerMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);
    // Preserve full chat history, discovery brief, and any draft when switching mid-session.
    if (messages.some((m) => m.role === 'user' || m.role === 'assistant')) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys_${Date.now()}_${nextMode}`,
          role: 'system',
          agentMode: nextMode,
          content: `Switched to ${MODE_META[nextMode].label} — keeping full history${
            draft ? ' and current draft untouched' : ''
          }.`,
        },
      ]);
    }
  };

  const runWorkshopChat = async (opts: {
    action: 'chat' | 'build_draft';
    history: ChatMessage[];
    targetMode: CoDesignerMode;
  }) => {
    const apiMessages = opts.history
      .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } =>
        m.role === 'user' || m.role === 'assistant'
      )
      .map((m) => ({
        role: m.role,
        content: m.focusedQuestion ? `${m.content}\n\nQuestion: ${m.focusedQuestion}` : m.content,
        ...(m.agentMode ? { agentMode: m.agentMode } : {}),
      }));

    const res = await fetch('/api/ai/workshop-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: opts.targetMode,
        action: opts.action,
        messages: apiMessages,
        currentDraft: draft,
        discoveryState: hasDiscoveryContent(discoveryState) ? discoveryState : undefined,
      }),
    });

    const rawBody = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string' && data.error
          ? data.error
          : `Workshop Co-Designer request failed (HTTP ${res.status}).`
      );
    }

    const assistantReply: ChatMessage = {
      id: `a_${Date.now()}`,
      role: 'assistant',
      agentMode: opts.targetMode,
      content:
        typeof data.assistantMessage === 'string' && data.assistantMessage.trim()
          ? data.assistantMessage.trim()
          : opts.action === 'build_draft'
          ? 'Built the workshop blueprint from your agreed decisions and risk mitigations.'
          : 'Here is my next suggestion based on your direction.',
      focusedQuestion:
        typeof data.focusedQuestion === 'string' && data.focusedQuestion.trim()
          ? data.focusedQuestion.trim()
          : undefined,
      quickReplies: Array.isArray(data.quickReplies)
        ? data.quickReplies.map(String).filter(Boolean).slice(0, 4)
        : [],
    };

    setMessages((prev) => [...prev, assistantReply]);

    if (data.agentState) {
      setDiscoveryState((prev) => normalizeDiscoveryState(data.agentState, prev));
    }

    if (Array.isArray(data.attractionTips) && data.attractionTips.length > 0) {
      setAttractionTips(data.attractionTips.map(String).filter(Boolean).slice(0, 4));
    }

    // Strictly honor the Draft Gate: only update draft when server confirms draftBuilt === true
    if (Boolean(data.draftBuilt) && data.draft) {
      const nextDraft = normalizeDraft(data.draft as Record<string, unknown> | undefined);
      if (nextDraft && nextDraft.exercises.length > 0) {
        setDraft(nextDraft);
        setRightTab('blueprint');
      }
      setReadyToSave(Boolean(data.readyToSave));
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isBusy) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setSending(true);
    setError(null);

    try {
      await runWorkshopChat({ action: 'chat', history: nextHistory, targetMode: mode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Workshop Co-Designer.');
    } finally {
      setSending(false);
    }
  };

  const handleBuildDraft = async () => {
    if (!canBuildDraft) return;
    setBuildingDraft(true);
    setError(null);
    try {
      await runWorkshopChat({ action: 'build_draft', history: messages, targetMode: mode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build workshop template draft.');
    } finally {
      setBuildingDraft(false);
    }
  };

  const handleReset = () => {
    setMessages([]);
    setInput('');
    setDraft(null);
    setDiscoveryState(EMPTY_DISCOVERY);
    setAttractionTips([]);
    setReadyToSave(false);
    setRightTab('brief');
    setError(null);
  };

  const handleSave = async () => {
    if (!draft || draft.exercises.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveDraft(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save workshop template.');
    } finally {
      setSaving(false);
    }
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const latestQuickReplies = latestAssistant?.quickReplies || [];
  const latestQuickReplyMode = latestAssistant?.agentMode || mode;
  const latestQuickReplyMeta = MODE_META[latestQuickReplyMode];

  const totalMinutes = draft
    ? draft.exercises.reduce((acc, ex) => acc + (ex.durationMinutes || 0), 0)
    : 0;
  const totalStages = draft
    ? draft.exercises.reduce((acc, ex) => acc + (ex.stages?.length || 0), 0)
    : 0;

  const briefHasData = hasDiscoveryContent(discoveryState) || attractionTips.length > 0;
  const emphasizeBuildDraft =
    !draft && (discoveryState.readyToBuildDraft || userMessageCount >= 2);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 md:p-6">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              AI Workshop Co-Designer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Co-design directly, brainstorm distinct concepts, or grill-test assumptions before building your template.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuardrails((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B5FFF] bg-[#0B5FFF]/5 border border-[#0B5FFF]/20 rounded-lg hover:bg-[#0B5FFF]/10 whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5" />
              {showGuardrails ? 'Hide Guardrails' : 'AI Scope & Guardrails'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Session
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
              aria-label="Close co-designer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Anytime 3-Mode Switcher */}
        <div className="px-6 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 sm:gap-2" role="tablist" aria-label="Co-designer agent mode">
            {MODE_ORDER.map((id) => {
              const item = MODE_META[id];
              const isActive = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => switchMode(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? item.activeTabBorder
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ModeIcon mode={id} className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 py-2 hidden md:block">
            {mode === 'direct'
              ? 'Draft updates live on every reply'
              : 'One question at a time · Draft waits until you ask or click Build Draft'}
          </p>
        </div>

        {showGuardrails && (
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-700 grid grid-cols-1 md:grid-cols-2 gap-4 shrink-0">
            <div>
              <p className="font-semibold text-slate-900 mb-1">
                Three Switchable Design Methods
              </p>
              <p className="text-slate-600 leading-relaxed">
                Switch anytime between <strong>Direct Co-Design</strong> (instant blueprint drafting),{' '}
                <strong>Brainstorming Partner</strong> (goal/scope discovery &amp; concept trade-offs), and{' '}
                <strong>Grill Me Coach</strong> (decision-tree assumption &amp; risk testing). Full history stays intact.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 mb-1">
                Strict Runtime Guardrails (14 Runnable Page Types)
              </p>
              <p className="text-slate-600 leading-relaxed">
                Every generated page strictly maps to a supported format ({STAGE_TYPE_CATALOG.map((c) => c.shortLabel).join(', ')}).
                Requests outside the live portal (e.g., video breakouts or external Jira sync) are
                adapted cleanly into runnable boards or presenter-focus screens.
              </p>
            </div>
          </div>
        )}

        {/* Split-Pane Studio */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Pane: Guided Conversation (6 cols) */}
          <div className="lg:col-span-6 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAFC]">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Empty-State 3-Path Chooser */}
              {messages.length === 0 && !isBusy && (
                <div className="space-y-5">
                  <div className="space-y-1">
                    <p className="font-display text-sm font-semibold text-slate-900">
                      How would you like to start co-designing?
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Choose a method below — you can switch anytime without losing conversation history.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {MODE_ORDER.map((id) => {
                      const item = MODE_META[id];
                      const selected = mode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setMode(id)}
                          className={`text-left p-3.5 rounded-xl border transition-colors bg-white ${
                            selected
                              ? `${item.accentBorder} ring-1 ring-inset ring-current/10`
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${item.accentBg} ${item.accentBorder} ${item.accentText}`}
                            >
                              <ModeIcon mode={id} className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900">
                                  {item.label}
                                </span>
                                {selected && (
                                  <span className={`text-[11px] font-medium ${item.accentText}`}>
                                    Active
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                {item.tagline}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-medium text-slate-500">
                      Sample prompts for {meta.label} (click to load &amp; edit before sending):
                    </p>
                    <div className="space-y-2">
                      {meta.starters.map((seed) => (
                        <button
                          key={seed}
                          type="button"
                          onClick={() => loadPromptIntoComposer(seed)}
                          className={`w-full text-left p-3 rounded-lg bg-white border border-slate-200 ${meta.starterHoverClass} text-xs text-slate-700 flex items-start justify-between gap-2 transition-colors`}
                        >
                          <span className="leading-relaxed">{seed}</span>
                          <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${meta.accentText}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Message Stream */}
              {messages.map((m) => {
                if (m.role === 'system') {
                  const switchMeta = MODE_META[m.agentMode || 'direct'];
                  return (
                    <div key={m.id} className="flex items-center gap-3 py-1">
                      <div className="h-px flex-1 bg-slate-200" />
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${switchMeta.accentText}`}>
                        <ModeIcon mode={m.agentMode || 'direct'} className="w-3 h-3" />
                        {m.content}
                      </span>
                      <div className="h-px flex-1 bg-slate-200" />
                    </div>
                  );
                }

                const msgMeta = MODE_META[m.agentMode || 'direct'];

                return (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[#0B5FFF] text-white'
                          : 'bg-white border border-slate-200 text-slate-800 space-y-2.5'
                      }`}
                    >
                      {m.role === 'assistant' && (
                        <p className={`text-[11px] font-semibold flex items-center gap-1.5 ${msgMeta.accentText}`}>
                          <ModeIcon mode={m.agentMode || 'direct'} className="w-3 h-3" />
                          <span>{msgMeta.label}</span>
                        </p>
                      )}
                      <div>{m.content}</div>
                      {m.role === 'assistant' && m.focusedQuestion && (
                        <div className={`p-3 rounded-lg border text-xs leading-relaxed ${msgMeta.questionBoxClass}`}>
                          <p className={`text-[10px] font-semibold uppercase tracking-wide mb-1 ${msgMeta.accentText}`}>
                            Focused Question
                          </p>
                          <p className="font-medium text-slate-900">{m.focusedQuestion}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isBusy && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                    <Loader2 className={`w-3.5 h-3.5 animate-spin ${buildingDraft ? 'text-[#0B5FFF]' : meta.accentText}`} />
                    <span>
                      {buildingDraft
                        ? 'Building runnable workshop template from your decisions...'
                        : meta.thinkingLabel}
                    </span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Option Chips + Composer */}
            <div className="p-4 bg-white border-t border-slate-200 space-y-3 shrink-0">
              {error && (
                <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                  {error}
                </div>
              )}

              {latestQuickReplies.length > 0 && !isBusy && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-slate-400">
                    Quick options (or type your own answer below):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {latestQuickReplies.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => sendMessage(qr)}
                        className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors text-left ${latestQuickReplyMeta.quickReplyClass}`}
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={input.length > 120 ? 4 : 2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder={meta.placeholder}
                  className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] resize-none"
                />
                <button
                  type="submit"
                  disabled={isBusy || !input.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50 min-h-[42px] whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>

          {/* Right Pane: Dual-View Discovery Brief & Live Blueprint (6 cols) */}
          <div className="lg:col-span-6 flex flex-col min-h-0 bg-white">
            {/* Right Pane Sub-Header */}
            <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-4 min-w-0">
                {(draft && briefHasData) ? (
                  <div className="inline-flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setRightTab('blueprint')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        rightTab === 'blueprint'
                          ? 'bg-white text-slate-900 border border-slate-200/80'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Live Blueprint
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab('brief')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        rightTab === 'brief'
                          ? 'bg-white text-slate-900 border border-slate-200/80'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Discovery Brief
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 tabular-nums truncate">
                    {draft ? (
                      <span>
                        Live Blueprint · {draft.exercises.length} exercise
                        {draft.exercises.length === 1 ? '' : 's'} · {totalStages} stages · {totalMinutes} min
                      </span>
                    ) : (
                      <span>
                        Discovery Brief
                        {discoveryState.phaseLabel ? ` · ${discoveryState.phaseLabel}` : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {draft && rightTab === 'blueprint' && readyToSave && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Ready to save
                  </span>
                )}
                {!draft && discoveryState.readyToBuildDraft && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Ready to build
                  </span>
                )}
              </div>
            </div>

            {/* Right Pane Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {rightTab === 'brief' || !draft ? (
                !briefHasData ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
                    <MessageSquare className="w-8 h-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-900">
                      {mode === 'direct'
                        ? 'Your workshop blueprint will take shape here'
                        : 'Your discovery brief & decision ledger will appear here'}
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                      {mode === 'brainstorm'
                        ? 'As we answer one question at a time, I will track scope tier, distinct workshop concepts, settled decisions, and engagement ideas. Your template draft waits until you click Build Draft.'
                        : mode === 'grill_me'
                        ? 'As I grill-test your plan, settled decisions and surfaced risks will stack up here cleanly so you know exactly what still needs hardening before clicking Build Draft.'
                        : 'Start chatting on the left with even a one-sentence idea. We will co-design variables, interactive QR stages, icebreakers, and host facilitation cues.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Phase & Scope Summary */}
                    <div className="pb-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                          Current Stage
                        </p>
                        <p className="font-display text-base font-semibold text-slate-900 mt-0.5">
                          {discoveryState.phaseLabel || 'Active Discovery'}
                        </p>
                      </div>
                      {discoveryState.scopeTier && (
                        <div className="text-right">
                          <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                            Scope Tier
                          </p>
                          <p className="text-xs font-semibold text-slate-800 mt-0.5">
                            {discoveryState.scopeTier}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Ready to Build Callout */}
                    {!draft && discoveryState.readyToBuildDraft && (
                      <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-emerald-900">
                            Core decisions are aligned
                          </p>
                          <p className="text-xs text-emerald-800/90 leading-relaxed">
                            Keep exploring if you want, or click <strong>Build Draft</strong> to turn these decisions into a runnable workshop template.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Proposed Concept Approaches (Brainstorming Partner) */}
                    {discoveryState.proposedApproaches.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-slate-800">
                            Concept Approaches ({discoveryState.proposedApproaches.length})
                          </h3>
                          <span className="text-[11px] text-slate-400">
                            Click to select direction
                          </span>
                        </div>
                        <div className="space-y-2.5">
                          {discoveryState.proposedApproaches.map((approach, idx) => (
                            <button
                              key={`${approach.name}_${idx}`}
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                sendMessage(
                                  `Let's move forward with the "${approach.name}" approach.`
                                )
                              }
                              className={`w-full text-left p-3.5 rounded-xl border transition-colors bg-white disabled:opacity-60 ${
                                approach.recommended
                                  ? 'border-emerald-300 border-l-4 border-l-emerald-600 hover:bg-emerald-50/40'
                                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900">
                                  {approach.name}
                                </span>
                                {approach.recommended && (
                                  <span className="text-[11px] font-medium text-emerald-700">
                                    Recommended
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {approach.summary}
                              </p>
                              {approach.tradeoff && (
                                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                                  Trade-off: {approach.tradeoff}
                                </p>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Resolved Decisions */}
                    {discoveryState.resolvedDecisions.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Resolved Decisions ({discoveryState.resolvedDecisions.length})</span>
                        </h3>
                        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/40">
                          {discoveryState.resolvedDecisions.map((item, idx) => (
                            <li key={idx} className="px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Risks & Blind Spots */}
                    {discoveryState.risksOrBlindSpots.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-amber-900 flex items-center gap-1.5 tabular-nums">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>Risks &amp; Blind Spots ({discoveryState.risksOrBlindSpots.length})</span>
                        </h3>
                        <ul className="divide-y divide-amber-100 border border-amber-200 rounded-xl bg-amber-50/50">
                          {discoveryState.risksOrBlindSpots.map((item, idx) => (
                            <li key={idx} className="px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Open Questions */}
                    {discoveryState.openQuestions.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-slate-800 tabular-nums">
                          Remaining Branches ({discoveryState.openQuestions.length})
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                          {discoveryState.openQuestions.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="font-mono text-slate-400 tabular-nums">
                                0{idx + 1}.
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Experience & Engagement Hooks */}
                    {attractionTips.length > 0 && (
                      <div className="p-4 rounded-xl border border-[#0B5FFF]/25 bg-[#0B5FFF]/5 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Experience &amp; Engagement Hooks</span>
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                          {attractionTips.map((tip, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-mono text-[#0B5FFF] tabular-nums">
                                0{i + 1}.
                              </span>
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )
              ) : (
                <>
                  {/* Title & Overview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-medium text-slate-500">
                        Workshop Template Title
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {draft.exercises.length} exercise{draft.exercises.length === 1 ? '' : 's'} ·{' '}
                        {totalStages} stages · {totalMinutes} min
                      </span>
                    </div>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="w-full font-display text-lg font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#0B5FFF]"
                    />
                    {draft.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{draft.description}</p>
                    )}
                  </div>

                  {/* Experience & Attraction Hooks */}
                  {attractionTips.length > 0 && (
                    <div className="p-4 rounded-xl border border-[#0B5FFF]/25 bg-[#0B5FFF]/5 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B5FFF]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Experience &amp; Engagement Design</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                        {attractionTips.map((tip, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="font-mono text-[#0B5FFF] tabular-nums">
                              0{i + 1}.
                            </span>
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Template Variables */}
                  {draft.variables.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-700">
                        Customer Variables ({draft.variables.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {draft.variables.map((v, idx) => (
                          <div
                            key={`${v.key}_${idx}`}
                            className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-900 truncate">{v.label}</span>
                              <span className="font-mono text-[#0B5FFF] shrink-0">
                                {`{{${v.key}}}`}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Exercises & Stages */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Workshop Flow ({draft.exercises.length} exercises)
                    </h3>
                    {draft.exercises.map((ex, idx) => (
                      <div
                        key={idx}
                        className="border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Exercise {idx + 1} · {ex.durationMinutes} min · {ex.stages.length} stages
                            </p>
                            <h4 className="font-display text-sm font-semibold text-slate-900 mt-0.5">
                              {ex.title}
                            </h4>
                          </div>
                        </div>

                        {ex.purpose && (
                          <p className="text-xs text-slate-600 leading-relaxed">{ex.purpose}</p>
                        )}

                        <div className="divide-y divide-slate-100 border-t border-slate-100">
                          {ex.stages.map((st, sIdx) => (
                            <div key={st.id} className="py-2.5 space-y-1 text-xs">
                              <div className="flex items-center justify-between gap-3">
                                <span className="font-medium text-slate-800">
                                  {sIdx + 1}. {st.title}
                                </span>
                                <span className="text-slate-500 shrink-0 tabular-nums">
                                  {st.stageType.replace('_', ' ')} · {st.durationMinutes}m ·{' '}
                                  {st.isAnonymous ? 'Anonymous' : 'Identified'}
                                </span>
                              </div>
                              {st.prompt && (
                                <p className="text-slate-600 leading-relaxed">{st.prompt}</p>
                              )}
                              {st.facilitatorNote && (
                                <p className="text-[11px] text-[#0B5FFF]">
                                  Host cue: {st.facilitatorNote}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Bottom Actions Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canBuildDraft}
                  onClick={handleBuildDraft}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border transition-colors disabled:opacity-50 whitespace-nowrap ${
                    emphasizeBuildDraft
                      ? 'bg-[#0B5FFF] text-white border-[#0B5FFF] hover:bg-[#094CD1]'
                      : 'bg-white text-[#0B5FFF] border-[#0B5FFF]/35 hover:bg-[#0B5FFF]/5'
                  }`}
                >
                  {buildingDraft ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Hammer className="w-3.5 h-3.5" />
                  )}
                  {buildingDraft
                    ? 'Building Draft...'
                    : draft
                    ? 'Update Draft'
                    : 'Build Draft'}
                </button>
                <button
                  type="button"
                  disabled={!draft || draft.exercises.length === 0 || saving || isBusy}
                  onClick={handleSave}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg disabled:opacity-50 whitespace-nowrap ${
                    emphasizeBuildDraft
                      ? 'bg-slate-200 text-slate-600'
                      : 'bg-[#0B5FFF] text-white hover:bg-[#094CD1]'
                  }`}
                >
                  {saving ? 'Saving Template...' : 'Save as Workshop Template'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
