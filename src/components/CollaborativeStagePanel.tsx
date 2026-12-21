import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Pin,
  Plus,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import {
  createBoardItem,
  deleteBoardItem,
  updateBoardItemByHost,
  upvoteBoardItem,
} from '../lib/firestoreService';
import { DEFAULT_WORKSHOP_THEME, ensureAccessibleTheme } from '../lib/templateUtils';
import type {
  BoardItem,
  BoardItemStatus,
  ExerciseStage,
  WorkshopStyleTheme,
} from '../types/workshop';

interface CollaborativeStagePanelProps {
  role: 'host' | 'attendee';
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  stage: ExerciseStage;
  boardItems: BoardItem[];
  acceptingResponses: boolean;
  theme?: WorkshopStyleTheme | null;
  voterToken?: string;
  compact?: boolean;
  displayOnly?: boolean;
}

const STICKY_COLORS = ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FED7AA'];

export function CollaborativeStagePanel({
  role,
  sessionId,
  instanceId,
  exerciseId,
  stage,
  boardItems,
  acceptingResponses,
  theme,
  voterToken = 'host_device',
  compact = false,
  displayOnly = false,
}: CollaborativeStagePanelProps) {
  const activeTheme = useMemo(
    () => ensureAccessibleTheme(stage.styleOverride || theme || DEFAULT_WORKSHOP_THEME),
    [stage.styleOverride, theme]
  );

  const stageItems = useMemo(
    () => boardItems.filter((item) => item.stageId === stage.id),
    [boardItems, stage.id]
  );

  const defaultColumns = useMemo(
    () =>
      stage.boardConfig?.columns && stage.boardConfig.columns.length > 0
        ? stage.boardConfig.columns
        : ['Opportunities', 'Friction & Risks', 'Quick Wins'],
    [stage.boardConfig?.columns]
  );
  const stickyPalette = useMemo(
    () =>
      stage.boardConfig?.stickyColors && stage.boardConfig.stickyColors.length > 0
        ? stage.boardConfig.stickyColors
        : STICKY_COLORS,
    [stage.boardConfig?.stickyColors]
  );

  const [textInput, setTextInput] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [columnInput, setColumnInput] = useState(defaultColumns[0]);
  const [colorInput, setColorInput] = useState(stickyPalette[0]);
  const [impactScore, setImpactScore] = useState(8);
  const [effortScore, setEffortScore] = useState(3);
  const [ownerInput, setOwnerInput] = useState('');
  const [dueInput, setDueInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    setTextInput('');
    setAuthorInput('');
    setColumnInput(defaultColumns[0]);
    setColorInput(stickyPalette[0]);
    setImpactScore(8);
    setEffortScore(3);
    setOwnerInput('');
    setDueInput('');
    setActionError(null);
  }, [stage.id, defaultColumns, stickyPalette]);

  const formatActionError = (err: unknown, fallback: string): string => {
    if (err instanceof Error && err.message) {
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.error) return String(parsed.error);
      } catch {
        return err.message;
      }
      return err.message;
    }
    return fallback;
  };

  const runBoardAction = async (fn: () => Promise<unknown>, fallback: string) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(formatActionError(err, fallback));
    }
  };

  const errorBanner = actionError ? (
    <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span>{actionError}</span>
    </div>
  ) : null;

  const showHostControls = role === 'host' && !displayOnly;
  const canPost =
    !displayOnly &&
    (role === 'host' || (acceptingResponses && stage.boardConfig?.allowGuestAdd !== false));

  // -------------------------------------------------------------------------
  // 1. Presentation Slide (or Legacy Facilitator Slide)
  // -------------------------------------------------------------------------
  if (stage.stageType === 'presentation_slide' || stage.stageType === 'facilitator_slide') {
    const bullets =
      stage.facilitatorView?.bullets && stage.facilitatorView.bullets.length > 0
        ? stage.facilitatorView.bullets.filter(Boolean)
        : (stage.description || '')
            .split('\n')
            .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
            .filter(Boolean);

    return (
      <div
        className="rounded-xl border border-slate-200 p-6 space-y-4"
        style={{
          backgroundColor: activeTheme.surfaceColor,
          color: activeTheme.textColor,
          fontFamily: activeTheme.bodyFont,
        }}
      >
        <div
          className="h-1 w-16 rounded-full"
          style={{ backgroundColor: activeTheme.primaryColor }}
        />
        {bullets.length > 0 ? (
          <ul className="space-y-2.5 text-sm md:text-base leading-relaxed">
            {bullets.map((b, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span
                  className="font-mono text-xs font-bold mt-1 shrink-0"
                  style={{ color: activeTheme.primaryColor }}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm leading-relaxed" style={{ color: activeTheme.mutedTextColor }}>
            {stage.description || stage.prompt}
          </p>
        )}

        {showHostControls && stage.facilitatorView?.notes && (
          <div className="mt-4 pt-3 border-t border-black/10 text-xs space-y-1">
            <p className="font-semibold" style={{ color: activeTheme.primaryColor }}>
              Private Presenter Notes (Hidden from Attendees)
            </p>
            <p className="whitespace-pre-wrap" style={{ color: activeTheme.mutedTextColor }}>
              {stage.facilitatorView.notes}
            </p>
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 2. Agenda & Break Transition Screen
  // -------------------------------------------------------------------------
  if (stage.stageType === 'agenda_break') {
    const cfg = stage.agendaConfig;
    const isBreak = cfg?.mode === 'break';
    return (
      <div
        className="rounded-xl border border-slate-200 p-6 space-y-4"
        style={{
          backgroundColor: activeTheme.surfaceColor,
          color: activeTheme.textColor,
          fontFamily: activeTheme.bodyFont,
        }}
      >
        {isBreak ? (
          <div className="py-6 text-center space-y-2">
            <Clock className="w-8 h-8 mx-auto" style={{ color: activeTheme.primaryColor }} />
            <h3 className="text-lg font-bold">Session Break</h3>
            <p className="text-sm" style={{ color: activeTheme.mutedTextColor }}>
              {cfg?.resumeAtLabel || 'Taking a short break — watch the live countdown timer above.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: activeTheme.primaryColor }}>
              Workshop Agenda
            </div>
            <div className="divide-y divide-black/10">
              {(cfg?.items || []).map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="font-mono text-xs font-semibold tabular-nums shrink-0"
                      style={{ color: activeTheme.primaryColor }}
                    >
                      {item.time || `#${idx + 1}`}
                    </span>
                    <span className="font-medium truncate">{item.title}</span>
                  </div>
                  <span className="font-mono text-xs tabular-nums shrink-0" style={{ color: activeTheme.mutedTextColor }}>
                    {item.durationMinutes}m
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 3. Rich Media Slide
  // -------------------------------------------------------------------------
  if (stage.stageType === 'media_slide') {
    const media = stage.mediaConfig;
    return (
      <div
        className="rounded-xl border border-slate-200 p-5 space-y-3"
        style={{
          backgroundColor: activeTheme.surfaceColor,
          color: activeTheme.textColor,
        }}
      >
        {media?.url && media.kind === 'video' ? (
          <a
            href={media.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-4 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-medium text-[#0B5FFF]"
          >
            <span>Open Reference Video Walkthrough</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        ) : media?.url ? (
          <img
            src={media.url}
            alt={media.altText || stage.title}
            className="w-full max-h-[380px] object-contain rounded-lg border border-slate-200 bg-white"
          />
        ) : (
          <div className="p-10 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center space-y-2">
            <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs text-slate-500">
              {stage.description || 'Architecture diagram / visual slide'}
            </p>
          </div>
        )}
        {media?.caption && (
          <p className="text-xs" style={{ color: activeTheme.mutedTextColor }}>
            {media.caption}
          </p>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 4. Moderated Live Q&A Queue with Upvoting
  // -------------------------------------------------------------------------
  if (stage.stageType === 'qa_queue') {
    const sorted = [...stageItems].sort((a, b) => {
      if (a.status === 'pinned' && b.status !== 'pinned') return -1;
      if (b.status === 'pinned' && a.status !== 'pinned') return 1;
      return b.upvotes - a.upvotes;
    });

    const handleSubmitQuestion = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!textInput.trim() || submitting) return;
      setSubmitting(true);
      setActionError(null);
      try {
        await createBoardItem({
          sessionId,
          instanceId,
          exerciseId,
          stageId: stage.id,
          kind: 'qa_question',
          text: textInput,
          authorLabel: stage.isAnonymous ? '' : authorInput,
          status: 'open',
        });
        setTextInput('');
      } catch (err) {
        setActionError(formatActionError(err, 'Unable to submit question. Please try again.'));
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        {canPost && (
          <form onSubmit={handleSubmitQuestion} className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              {!stage.isAnonymous && (
                <input
                  type="text"
                  value={authorInput}
                  onChange={(e) => setAuthorInput(e.target.value)}
                  placeholder="Your name (optional)"
                  className="sm:w-44 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              )}
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Ask a question for the room or speaker..."
                className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
              />
              <button
                type="submit"
                disabled={submitting || !textInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
                style={{ backgroundColor: activeTheme.primaryColor }}
              >
                <Send className="w-3.5 h-3.5" />
                Ask
              </button>
            </div>
          </form>
        )}

        {sorted.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
            {displayOnly
              ? 'Waiting for live questions from participants...'
              : 'No questions submitted yet. Ask the first question above!'}
          </div>
        ) : (
          <div className={`space-y-2.5 ${displayOnly ? 'max-h-[54vh]' : 'max-h-[380px]'} overflow-y-auto pr-1`}>
            {sorted.map((q) => {
              const hasUpvoted = (q.upvoterTokens || []).includes(voterToken);
              return (
                <div
                  key={q.id}
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                    q.status === 'pinned'
                      ? 'border-[#0B5FFF]/50 bg-blue-50/40'
                      : q.status === 'answered'
                      ? 'border-emerald-200 bg-emerald-50/30 opacity-80'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      {q.status === 'pinned' && (
                        <span className="font-semibold text-[#0B5FFF] inline-flex items-center gap-1">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      {q.status === 'answered' && (
                        <span className="font-semibold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Answered
                        </span>
                      )}
                      <span>{q.authorLabel || 'Anonymous Participant'}</span>
                    </div>
                    <p className="text-sm text-slate-900 leading-snug">{q.text}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {displayOnly ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-semibold tabular-nums text-slate-700">
                        <ThumbsUp className="w-3.5 h-3.5 text-slate-400" />
                        {q.upvotes}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={hasUpvoted || (role === 'attendee' && !acceptingResponses)}
                        onClick={() =>
                          void runBoardAction(
                            () => upvoteBoardItem(q, voterToken),
                            'Unable to record upvote.'
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          hasUpvoted
                            ? 'border-[#0B5FFF] bg-[#0B5FFF] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0B5FFF]'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        {q.upvotes}
                      </button>
                    )}

                    {showHostControls && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void runBoardAction(
                              () =>
                                updateBoardItemByHost(sessionId, q.id, {
                                  status: q.status === 'pinned' ? 'open' : 'pinned',
                                }),
                              'Unable to update question status.'
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-[#0B5FFF]"
                          title="Pin to top"
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runBoardAction(
                              () =>
                                updateBoardItemByHost(sessionId, q.id, {
                                  status: q.status === 'answered' ? 'open' : 'answered',
                                }),
                              'Unable to update question status.'
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-emerald-600"
                          title="Mark answered"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runBoardAction(
                              () => deleteBoardItem(sessionId, q.id),
                              'Unable to delete question.'
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          title="Remove question"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 5. Interactive Sticky-Note Whiteboard Canvas
  // -------------------------------------------------------------------------
  if (stage.stageType === 'whiteboard') {
    const columns = defaultColumns;

    const handleAddSticky = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!textInput.trim() || submitting) return;
      setSubmitting(true);
      setActionError(null);
      try {
        await createBoardItem({
          sessionId,
          instanceId,
          exerciseId,
          stageId: stage.id,
          kind: 'sticky_note',
          text: textInput,
          authorLabel: stage.isAnonymous ? '' : authorInput,
          color: colorInput,
          columnKey: columns.includes(columnInput) ? columnInput : columns[0],
        });
        setTextInput('');
      } catch (err) {
        setActionError(formatActionError(err, 'Unable to post sticky note. Please try again.'));
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        {canPost && (
          <form onSubmit={handleAddSticky} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={columns.includes(columnInput) ? columnInput : columns[0]}
                onChange={(e) => setColumnInput(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
              >
                {columns.map((col) => (
                  <option key={col} value={col}>
                    Zone: {col}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5">
                {stickyPalette.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorInput(hex)}
                    className={`w-5 h-5 rounded-full border ${
                      colorInput === hex ? 'border-slate-900 scale-110' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Sticky color ${hex}`}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Write a sticky note idea..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
              />
              <button
                type="submit"
                disabled={submitting || !textInput.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
                style={{ backgroundColor: activeTheme.primaryColor }}
              >
                <Plus className="w-3.5 h-3.5" />
                Post Note
              </button>
            </div>
          </form>
        )}

        <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-3'} gap-3`}>
          {columns.map((col, colIdx) => {
            const colNotes = stageItems.filter(
              (n) => n.columnKey === col || (colIdx === 0 && !columns.includes(n.columnKey))
            );
            return (
              <div
                key={col}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 min-h-[160px]"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 border-b border-slate-200 pb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#0B5FFF]" />
                    {col}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">{colNotes.length}</span>
                </div>
                <div className="space-y-2">
                  {colNotes.map((note) => (
                    <div
                      key={note.id}
                      className="p-3 rounded-lg border border-black/10 text-xs text-slate-900 shadow-xs space-y-1.5"
                      style={{ backgroundColor: note.color || '#FEF08A' }}
                    >
                      <p className="leading-snug font-medium">{note.text}</p>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-600">
                        <span>{note.authorLabel || 'Note'}</span>
                        <div className="flex items-center gap-1.5">
                          {displayOnly ? (
                            <span className="inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums text-slate-700">
                              <ThumbsUp className="w-3 h-3" /> {note.upvotes}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                (note.upvoterTokens || []).includes(voterToken) ||
                                (role === 'attendee' && !acceptingResponses)
                              }
                              onClick={() =>
                                void runBoardAction(
                                  () => upvoteBoardItem(note, voterToken),
                                  'Unable to record upvote.'
                                )
                              }
                              className="inline-flex items-center gap-0.5 font-mono font-semibold hover:text-slate-900 disabled:opacity-50"
                            >
                              <ThumbsUp className="w-3 h-3" /> {note.upvotes}
                            </button>
                          )}
                          {showHostControls && (
                            <button
                              type="button"
                              onClick={() =>
                                void runBoardAction(
                                  () => deleteBoardItem(sessionId, note.id),
                                  'Unable to delete note.'
                                )
                              }
                              className="text-slate-600 hover:text-red-700"
                              aria-label="Delete note"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 6. 2x2 Prioritization Matrix (Impact vs Effort)
  // -------------------------------------------------------------------------
  if (stage.stageType === 'matrix_2x2') {
    const handleAddCard = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!textInput.trim() || submitting) return;
      setSubmitting(true);
      setActionError(null);
      try {
        await createBoardItem({
          sessionId,
          instanceId,
          exerciseId,
          stageId: stage.id,
          kind: 'matrix_card',
          text: textInput,
          authorLabel: stage.isAnonymous ? '' : authorInput,
          x: effortScore * 10,
          y: impactScore * 10,
        });
        setTextInput('');
      } catch (err) {
        setActionError(formatActionError(err, 'Unable to plot matrix card. Please try again.'));
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        {canPost && (
          <form onSubmit={handleAddCard} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Initiative or capability to plot on the 2×2..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={submitting || !textInput.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
                style={{ backgroundColor: activeTheme.primaryColor }}
              >
                <Plus className="w-3.5 h-3.5" />
                Plot Card
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                <span className="font-medium text-slate-700">Impact: {impactScore}/10</span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={impactScore}
                  onChange={(e) => setImpactScore(Number(e.target.value))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                <span className="font-medium text-slate-700">Effort: {effortScore}/10</span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={effortScore}
                  onChange={(e) => setEffortScore(Number(e.target.value))}
                />
              </label>
            </div>
          </form>
        )}

        {/* 2x2 Quadrant Canvas */}
        <div className="relative h-80 rounded-xl border border-slate-300 bg-white overflow-hidden">
          {/* Quadrant Gridlines & Labels */}
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 pointer-events-none">
            <div className="border-r border-b border-dashed border-slate-200 p-2.5 bg-emerald-50/35">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                Quick Wins (High Impact · Low Effort)
              </span>
            </div>
            <div className="border-b border-dashed border-slate-200 p-2.5 bg-blue-50/35 text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B5FFF]">
                Strategic Bets (High Impact · High Effort)
              </span>
            </div>
            <div className="border-r border-dashed border-slate-200 p-2.5 flex items-end">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Fill-Ins (Low Impact · Low Effort)
              </span>
            </div>
            <div className="p-2.5 flex items-end justify-end bg-slate-50/50">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Reconsider (Low Impact · High Effort)
              </span>
            </div>
          </div>

          {stageItems.map((card) => {
            const rawX = Number.isFinite(card.x) ? card.x : 50;
            const rawY = Number.isFinite(card.y) ? card.y : 50;
            const leftPct = Math.max(8, Math.min(88, rawX));
            const topPct = Math.max(12, Math.min(88, 100 - rawY));
            return (
              <div
                key={card.id}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 max-w-[170px] bg-white border border-slate-300 shadow-sm rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-900 flex items-center gap-1.5"
              >
                <span className="truncate">{card.text}</span>
                {showHostControls && (
                  <button
                    type="button"
                    onClick={() =>
                      void runBoardAction(
                        () => deleteBoardItem(sessionId, card.id),
                        'Unable to delete matrix card.'
                      )
                    }
                    className="text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Y-Axis: {stage.boardConfig?.yAxisLabel || 'Business Impact'}</span>
          <span>X-Axis: {stage.boardConfig?.xAxisLabel || 'Implementation Effort'}</span>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // 7. Action Item & Decision Register
  // -------------------------------------------------------------------------
  if (stage.stageType === 'action_register') {
    const handleAddAction = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!textInput.trim() || submitting) return;
      setSubmitting(true);
      setActionError(null);
      try {
        await createBoardItem({
          sessionId,
          instanceId,
          exerciseId,
          stageId: stage.id,
          kind: 'action_item',
          text: textInput,
          ownerName: ownerInput || 'TBD',
          dueDate: dueInput || 'Next 30 days',
          status: 'agreed',
        });
        setTextInput('');
        setOwnerInput('');
        setDueInput('');
      } catch (err) {
        setActionError(formatActionError(err, 'Unable to save action item. Please try again.'));
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        {canPost && (
          <form onSubmit={handleAddAction} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Agreed action or decision..."
              className="sm:col-span-6 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              placeholder="Owner (e.g. VP Ops)"
              className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={dueInput}
              onChange={(e) => setDueInput(e.target.value)}
              placeholder="Due date"
              className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              disabled={submitting || !textInput.trim()}
              className="sm:col-span-1 inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-white rounded-lg disabled:opacity-50"
              style={{ backgroundColor: activeTheme.primaryColor }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          {stageItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {displayOnly
                ? 'No action items logged yet.'
                : 'No action items logged yet. Capture owners and target dates above.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stageItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-medium text-slate-900">{item.text}</p>
                    <p className="text-[11px] text-slate-500">
                      Owner: <strong className="text-slate-700">{item.ownerName || 'TBD'}</strong> ·
                      Due: {item.dueDate || 'TBD'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {showHostControls ? (
                      <>
                        <select
                          value={item.status}
                          onChange={(e) =>
                            void runBoardAction(
                              () =>
                                updateBoardItemByHost(sessionId, item.id, {
                                  status: e.target.value as BoardItemStatus,
                                }),
                              'Unable to update action status.'
                            )
                          }
                          className="px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded"
                        >
                          <option value="agreed">Agreed</option>
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="deferred">Deferred</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            void runBoardAction(
                              () => deleteBoardItem(sessionId, item.id),
                              'Unable to delete action item.'
                            )
                          }
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] font-semibold uppercase text-emerald-700">
                        {item.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
