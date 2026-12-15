import React, { useState } from 'react';
import { FileText, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { createDefaultStage, STAGE_TYPE_LABEL } from '../lib/templateUtils';
import type {
  AudienceViewMode,
  ExerciseStage,
  StageType,
  TemplateExercise,
  TemplateVariable,
} from '../types/workshop';

const VALID_STAGE_TYPES = Object.keys(STAGE_TYPE_LABEL) as StageType[];

export interface ParsedMarkdownResult {
  title: string;
  description: string;
  variables: TemplateVariable[];
  exercises: Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>>;
}

interface MarkdownImportModalProps {
  defaultMode: 'workshop' | 'exercise';
  allowModeSwitch?: boolean;
  onClose: () => void;
  onConfirmImport: (result: ParsedMarkdownResult, mode: 'workshop' | 'exercise') => Promise<void>;
}

const SAMPLE_MD_PATH = '/assets/aistudio/Download_the_Exercise_1_Markdown_summary_1536a688.md';

export function MarkdownImportModal({
  defaultMode,
  allowModeSwitch = true,
  onClose,
  onConfirmImport,
}: MarkdownImportModalProps) {
  const [mode, setMode] = useState<'workshop' | 'exercise'>(defaultMode);
  const [markdown, setMarkdown] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedMarkdownResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    const text = await file.text();
    setMarkdown(text);
    setParsed(null);
  };

  const handleLoadSample = async () => {
    setError(null);
    try {
      const res = await fetch(SAMPLE_MD_PATH);
      if (!res.ok) throw new Error('Sample Markdown file could not be loaded.');
      const text = await res.text();
      setMarkdown(text);
      setFileName('Exercise_1_Define_Our_AI_Ambition.md');
      setMode('exercise');
      setParsed(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample Markdown.');
    }
  };

  const handleParseWithAI = async () => {
    if (!markdown.trim()) {
      setError('Please upload or paste a Markdown file first.');
      return;
    }
    setParsing(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/parse-markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown, mode }),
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
            : `Failed to parse Markdown (HTTP ${res.status}).`
        );
      }

      const normalized: ParsedMarkdownResult = {
        title: typeof data.title === 'string' && data.title ? data.title : 'Imported Workshop Template',
        description: typeof data.description === 'string' ? data.description : '',
        variables: Array.isArray(data.variables) ? (data.variables as TemplateVariable[]) : [],
        exercises: Array.isArray(data.exercises)
          ? data.exercises.map((ex: Record<string, unknown>, idx: number) => ({
              order: idx,
              title: String(ex.title || `Exercise ${idx + 1}`),
              purpose: String(ex.purpose || ''),
              durationMinutes: Number(ex.durationMinutes) || 30,
              primaryOutcome: String(ex.primaryOutcome || ''),
              outOfScopeItems: Array.isArray(ex.outOfScopeItems)
                ? ex.outOfScopeItems.map(String)
                : [],
              workingCanvasTemplate: String(ex.workingCanvasTemplate || ''),
                stages: Array.isArray(ex.stages)
                  ? (ex.stages as Array<Record<string, unknown>>).map((st, sIdx): ExerciseStage => {
                      const rawType = String(st.stageType || 'opentext') as StageType;
                      const stageType = VALID_STAGE_TYPES.includes(rawType) ? rawType : 'opentext';
                      const defaults = createDefaultStage(
                        stageType,
                        String(st.title || `Stage ${sIdx + 1}`)
                      );
                      const rawAud = (st.audienceView || {}) as Record<string, unknown>;
                      const rawFac = (st.facilitatorView || {}) as Record<string, unknown>;
                      const rawBoard = (st.boardConfig || {}) as Record<string, unknown>;

                      return {
                        ...defaults,
                        id: `stg_${Date.now().toString(36)}_${idx}_${sIdx}`,
                        title: String(st.title || defaults.title),
                        stageType,
                        durationMinutes: Math.max(1, Number(st.durationMinutes) || 5),
                        prompt: String(st.prompt || ''),
                        description: String(st.description || ''),
                        facilitatorNote: String(st.facilitatorNote || ''),
                        isAnonymous:
                          stageType === 'consent_vote' || stageType === 'action_register'
                            ? false
                            : Boolean(st.isAnonymous ?? true),
                        options: Array.isArray(st.options) ? st.options.map(String) : defaults.options,
                        allowMultiple: Boolean(st.allowMultiple),
                        fields: Array.isArray(st.fields)
                          ? (st.fields as ExerciseStage['fields'])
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
                      };
                    })
                  : [],
            }))
          : [],
      };
      setParsed(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI parsing failed.');
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async () => {
    if (!parsed) return;
    setSaving(true);
    setError(null);
    try {
      await onConfirmImport(parsed, mode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save imported template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              AI Markdown Importer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Convert a Markdown brief into a parameterized Workshop Template or Exercise.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {allowModeSwitch && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode('workshop')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'workshop'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Workshop Template
                </button>
                <button
                  type="button"
                  onClick={() => setMode('exercise')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'exercise'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Single Exercise
                </button>
              </div>

              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs font-medium text-[#0B5FFF] hover:underline whitespace-nowrap"
              >
                Load Sample Exercise 1 Markdown
              </button>
            </div>
          )}

          {!allowModeSwitch && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Importing into current Workshop Template as a new exercise
              </span>
              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs font-medium text-[#0B5FFF] hover:underline whitespace-nowrap"
              >
                Load Sample Exercise 1 Markdown
              </button>
            </div>
          )}

          {!parsed ? (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-4 px-4 py-3 border border-dashed border-slate-300 rounded-lg bg-slate-50/60 hover:border-[#0B5FFF] cursor-pointer transition-colors">
                <div className="flex items-center gap-3">
                  <Upload className="w-4 h-4 text-[#0B5FFF] shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {fileName ? fileName : 'Upload a .md or .txt file'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Or paste your exercise/workshop Markdown directly below
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md whitespace-nowrap">
                  Browse File
                </span>
                <input
                  type="file"
                  accept=".md,.markdown,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <textarea
                rows={11}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                placeholder="# Exercise 1: Define Our AI Ambition&#10;&#10;Paste your workshop or exercise Markdown here..."
                className="w-full px-3.5 py-3 text-xs font-mono text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] leading-relaxed"
              />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <input
                    type="text"
                    value={parsed.title}
                    onChange={(e) => setParsed({ ...parsed, title: e.target.value })}
                    className="font-display text-base font-semibold text-slate-900 bg-white border border-slate-200 rounded-md px-3 py-1.5 w-full"
                  />
                  <button
                    type="button"
                    onClick={() => setParsed(null)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    Edit Source MD
                  </button>
                </div>
                <p className="text-xs text-slate-600">{parsed.description}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Extracted Template Variables ({parsed.variables.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {parsed.variables.map((v, idx) => (
                    <div
                      key={`${v.key}_${idx}`}
                      className="p-3 rounded-lg border border-slate-200 bg-white text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{v.label}</span>
                        <span className="font-mono text-[#0B5FFF]">{`{{${v.key}}}`}</span>
                      </div>
                      <p className="text-slate-500 truncate">
                        Default: {v.defaultValue || 'None'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">
                  Generated Exercises &amp; Interactive Stages ({parsed.exercises.length})
                </h3>
                {parsed.exercises.map((ex, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-lg border border-slate-200 bg-white space-y-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-[#0B5FFF] shrink-0" />
                        <span className="font-medium text-sm text-slate-900 truncate">
                          {ex.title}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums shrink-0">
                        {ex.durationMinutes} min · {ex.stages.length} stages
                      </span>
                    </div>
                    {ex.purpose && (
                      <p className="text-xs text-slate-600 leading-relaxed">{ex.purpose}</p>
                    )}
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {ex.stages.map((st, sIdx) => (
                        <div key={st.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <span className="text-slate-800 font-medium truncate">
                            {sIdx + 1}. {st.title}
                          </span>
                          <span className="text-slate-500 shrink-0">
                            {st.stageType.replace('_', ' ')} ·{' '}
                            {st.isAnonymous ? 'Anonymous' : 'Identified/Slide'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>

          {!parsed ? (
            <button
              type="button"
              disabled={parsing || !markdown.trim()}
              onClick={handleParseWithAI}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {parsing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Converting Markdown...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Convert with AI
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Save to Template Studio'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
