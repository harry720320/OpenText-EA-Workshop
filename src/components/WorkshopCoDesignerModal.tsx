import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Info } from 'lucide-react';
import { createDefaultStage, STAGE_TYPE_CATALOG, STAGE_TYPE_LABEL } from '../lib/templateUtils';
import type {
  AudienceViewMode,
  ExerciseStage,
  StageType,
  TemplateVariable,
} from '../types/workshop';
import type { ParsedMarkdownResult } from './MarkdownImportModal';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  quickReplies?: string[];
}

interface WorkshopCoDesignerModalProps {
  onClose: () => void;
  onSaveDraft: (draft: ParsedMarkdownResult) => Promise<void>;
}

const VALID_STAGE_TYPES = Object.keys(STAGE_TYPE_LABEL) as StageType[];

const STARTER_IDEAS = [
  'We have a 90-minute AI Ambition workshop with an insurance CIO and skeptical VP leads — mix briefing slides, a coffee break, live Q&A, and a 2×2 prioritization matrix.',
  'Design an engaging 60-minute Content Cloud & Governance discovery session with sticky-note whiteboard zones and an action item register.',
  'I want a lively 2-hour workshop to turn a customer’s vague automation goals into an agreed 90-day pilot roadmap.',
];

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
              bullets: Array.isArray(rawFac.bullets) ? rawFac.bullets.map(String) : defaults.facilitatorView?.bullets || [],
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
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'intro',
      role: 'assistant',
      content:
        'Share even a rough customer scenario, timebox, or goal. I will ask a few sharp framing questions, suggest ways to raise room energy and executive engagement, and shape a reusable Workshop Template live on the right.',
      quickReplies: [],
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedMarkdownResult | null>(null);
  const [attractionTips, setAttractionTips] = useState<string[]>([]);
  const [readyToSave, setReadyToSave] = useState(false);
  const [showGuardrails, setShowGuardrails] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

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
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'intro')
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/ai/workshop-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          currentDraft: draft,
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
        content:
          typeof data.assistantMessage === 'string' && data.assistantMessage
            ? data.assistantMessage
            : 'Here is an updated workshop structure based on your direction.',
        quickReplies: Array.isArray(data.quickReplies)
          ? data.quickReplies.map(String).slice(0, 4)
          : [],
      };

      setMessages((prev) => [...prev, assistantReply]);

      const nextDraft = normalizeDraft(data.draft as Record<string, unknown> | undefined);
      if (nextDraft && nextDraft.exercises.length > 0) {
        setDraft(nextDraft);
      }
      if (Array.isArray(data.attractionTips)) {
        setAttractionTips(data.attractionTips.map(String).slice(0, 4));
      }
      setReadyToSave(Boolean(data.readyToSave));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Workshop Co-Designer.');
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'intro',
        role: 'assistant',
        content:
          'Share even a rough customer scenario, timebox, or goal. I will ask a few sharp framing questions, suggest ways to raise room energy and executive engagement, and shape a reusable Workshop Template live on the right.',
        quickReplies: [],
      },
    ]);
    setDraft(null);
    setAttractionTips([]);
    setReadyToSave(false);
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

  const latestQuickReplies =
    [...messages].reverse().find((m) => m.role === 'assistant')?.quickReplies || [];

  const totalMinutes = draft
    ? draft.exercises.reduce((acc, ex) => acc + (ex.durationMinutes || 0), 0)
    : 0;
  const totalStages = draft
    ? draft.exercises.reduce((acc, ex) => acc + (ex.stages?.length || 0), 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 md:p-6">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              AI Workshop Co-Designer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Brainstorm rough ideas, refine engagement mechanics, and save directly as a parameterized template.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuardrails((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B5FFF] bg-[#0B5FFF]/5 border border-[#0B5FFF]/20 rounded-lg hover:bg-[#0B5FFF]/10 whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5" />
              {showGuardrails ? 'Hide AI Guardrails' : 'AI Scope & Guardrails'}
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

        {showGuardrails && (
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-700 grid grid-cols-1 md:grid-cols-2 gap-4 shrink-0">
            <div>
              <p className="font-semibold text-slate-900 mb-1">
                Guided Creativity (What AI Can Design Freely)
              </p>
              <p className="text-slate-600 leading-relaxed">
                AI can invent bespoke workshop storylines, icebreakers, provocative prompts,
                facilitator coaching notes, customer variables (<code className="font-mono">{'{{key}}'}</code>),
                and decide when attendees focus on the main screen vs. interact on their devices.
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
          {/* Left Pane: Brainstorming Chat (6 cols) */}
          <div className="lg:col-span-6 flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAFC]">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#0B5FFF] text-white'
                        : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.role === 'assistant' && (
                      <p className="text-[11px] font-semibold text-[#0B5FFF] mb-1">
                        Workshop Co-Designer
                      </p>
                    )}
                    {m.content}
                  </div>
                </div>
              ))}

              {messages.length === 1 && !sending && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-medium text-slate-500">
                    Try a rough starting prompt:
                  </p>
                  <div className="space-y-2">
                    {STARTER_IDEAS.map((seed) => (
                      <button
                        key={seed}
                        type="button"
                        onClick={() => sendMessage(seed)}
                        className="w-full text-left p-3 rounded-lg bg-white border border-slate-200 hover:border-[#0B5FFF] text-xs text-slate-700 flex items-start justify-between gap-2 transition-colors"
                      >
                        <span className="leading-relaxed">{seed}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#0B5FFF] shrink-0 mt-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B5FFF]" />
                    <span>Thinking through structure and engagement hooks...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Quick Reply Suggestions + Input Composer */}
            <div className="p-4 bg-white border-t border-slate-200 space-y-3 shrink-0">
              {error && (
                <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                  {error}
                </div>
              )}

              {latestQuickReplies.length > 0 && !sending && (
                <div className="flex flex-wrap gap-1.5">
                  {latestQuickReplies.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => sendMessage(qr)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0B5FFF] bg-[#0B5FFF]/6 border border-[#0B5FFF]/25 rounded-lg hover:bg-[#0B5FFF]/12 transition-colors text-left"
                    >
                      {qr}
                    </button>
                  ))}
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
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Describe your rough idea, answer the questions, or ask to tweak any exercise..."
                  className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] resize-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50 min-h-[42px] whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>

          {/* Right Pane: Live Workshop Blueprint (6 cols) */}
          <div className="lg:col-span-6 flex flex-col min-h-0 bg-white">
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="text-xs text-slate-500 tabular-nums">
                {draft ? (
                  <span>
                    Live Blueprint · {draft.exercises.length} exercise
                    {draft.exercises.length === 1 ? '' : 's'} · {totalStages} stages · {totalMinutes} min
                  </span>
                ) : (
                  <span>Live Blueprint Preview</span>
                )}
              </div>
              {readyToSave && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Ready to save
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {!draft ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
                  <MessageSquare className="w-8 h-8 text-slate-300" />
                  <p className="text-sm font-medium text-slate-900">
                    Your workshop blueprint will take shape here
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                    Start chatting on the left with even a one-sentence idea. We will co-design
                    variables, interactive QR stages, icebreakers, and host facilitation cues.
                  </p>
                </div>
              ) : (
                <>
                  {/* Title & Overview */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-500">
                      Workshop Template Title
                    </label>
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

            {/* Bottom Save Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draft || draft.exercises.length === 0 || saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Saving Template...' : 'Save as Workshop Template'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
