import React, { useState } from 'react';
import { Check, FileUp, Palette, X } from 'lucide-react';
import { parsePptxFile } from '../lib/pptxUtils';
import { DEFAULT_WORKSHOP_THEME, ensureAccessibleTheme } from '../lib/templateUtils';
import type { TemplateExercise, WorkshopStyleTheme } from '../types/workshop';

const PRESET_THEMES: WorkshopStyleTheme[] = [
  DEFAULT_WORKSHOP_THEME,
  {
    name: 'Executive Midnight Slate',
    primaryColor: '#3B82F6',
    secondaryColor: '#0F172A',
    accentColor: '#38BDF8',
    backgroundColor: '#0F172A',
    surfaceColor: '#1E293B',
    textColor: '#F8FAFC',
    mutedTextColor: '#CBD5E1',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
  },
  {
    name: 'Warm Advisory Ivory',
    primaryColor: '#B45309',
    secondaryColor: '#1C1917',
    accentColor: '#D97706',
    backgroundColor: '#FAFAF9',
    surfaceColor: '#FFFFFF',
    textColor: '#1C1917',
    mutedTextColor: '#57534E',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
  },
  {
    name: 'Emerald Strategy Grid',
    primaryColor: '#047857',
    secondaryColor: '#064E3B',
    accentColor: '#10B981',
    backgroundColor: '#F0FDF4',
    surfaceColor: '#FFFFFF',
    textColor: '#064E3B',
    mutedTextColor: '#374151',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
  },
];

interface ThemeDrawerModalProps {
  currentTheme?: WorkshopStyleTheme | null;
  exercises: TemplateExercise[];
  onClose: () => void;
  onApplyWholeTemplate: (theme: WorkshopStyleTheme, clearSectionOverrides: boolean) => Promise<void>;
  onApplyToSelectedTargets: (
    theme: WorkshopStyleTheme,
    targetStageIds: Set<string>
  ) => Promise<void>;
}

export function ThemeDrawerModal({
  currentTheme,
  exercises,
  onClose,
  onApplyWholeTemplate,
  onApplyToSelectedTargets,
}: ThemeDrawerModalProps) {
  const [draft, setDraft] = useState<WorkshopStyleTheme>(
    ensureAccessibleTheme(currentTheme || DEFAULT_WORKSHOP_THEME)
  );
  const [applyScope, setApplyScope] = useState<'whole' | 'partial'>('whole');
  const [clearOverrides, setClearOverrides] = useState(true);
  const [selectedStageIds, setSelectedStageIds] = useState<Set<string>>(() => {
    const firstId = exercises[0]?.stages?.[0]?.id;
    return firstId ? new Set([firstId]) : new Set();
  });
  const [parsingPptx, setParsingPptx] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImportThemeFromPptx = async (file: File | undefined) => {
    if (!file) return;
    setParsingPptx(true);
    setError(null);
    try {
      const res = await parsePptxFile(file);
      setDraft(ensureAccessibleTheme(res.theme));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract style theme from .pptx file.');
    } finally {
      setParsingPptx(false);
    }
  };

  const toggleSectionAll = (ex: TemplateExercise) => {
    const ids = (ex.stages || []).map((s) => s.id);
    const allSelected = ids.every((id) => selectedStageIds.has(id));
    setSelectedStageIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => {
        if (allSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  const toggleStageId = (id: string) => {
    setSelectedStageIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const accessible = ensureAccessibleTheme(draft);
      if (applyScope === 'whole') {
        await onApplyWholeTemplate(accessible, clearOverrides);
      } else {
        if (selectedStageIds.size === 0) {
          setError('Select at least one page to apply this theme.');
          setSaving(false);
          return;
        }
        await onApplyToSelectedTargets(accessible, selectedStageIds);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply workshop style theme.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0B5FFF]/10 text-[#0B5FFF] flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Workshop Style Theme &amp; PowerPoint Branding
              </h2>
              <p className="text-xs text-slate-500">
                Import colors &amp; typography from a .pptx deck and apply to the entire template or selected pages.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close style theme modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Import & Palette Controls */}
          <div className="lg:col-span-7 space-y-5">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Import Style Theme from PowerPoint (.pptx)
                </p>
                <p className="text-[11px] text-slate-500">
                  Extracts Office theme colors (dk1/lt1/accent1/accent2) and heading/body font pairing.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] cursor-pointer whitespace-nowrap">
                <FileUp className="w-3.5 h-3.5" />
                <span>{parsingPptx ? 'Reading .pptx...' : 'Import .pptx Style'}</span>
                <input
                  type="file"
                  accept=".pptx"
                  className="sr-only"
                  onChange={(e) => void handleImportThemeFromPptx(e.target.files?.[0])}
                />
              </label>
            </div>

            {/* Presets */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700">Quick Presets</span>
              <div className="grid grid-cols-2 gap-2">
                {PRESET_THEMES.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setDraft(ensureAccessibleTheme(preset))}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      draft.name === preset.name
                        ? 'border-[#0B5FFF] bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      {[preset.primaryColor, preset.secondaryColor, preset.backgroundColor].map(
                        (hex, idx) => (
                          <span
                            key={idx}
                            className="w-3.5 h-3.5 rounded-sm border border-slate-300"
                            style={{ backgroundColor: hex }}
                          />
                        )
                      )}
                      <span className="text-xs font-medium text-slate-900 truncate">
                        {preset.name}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Swatches */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(
                [
                  ['primaryColor', 'Primary Accent'],
                  ['secondaryColor', 'Header / Dark'],
                  ['accentColor', 'Secondary Accent'],
                  ['backgroundColor', 'Canvas Background'],
                  ['surfaceColor', 'Card Surface'],
                  ['textColor', 'Body Ink'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center gap-2.5 cursor-pointer"
                >
                  <input
                    type="color"
                    value={draft[field]}
                    onChange={(e) =>
                      setDraft((prev) =>
                        ensureAccessibleTheme({ ...prev, [field]: e.target.value })
                      )
                    }
                    className="w-7 h-7 rounded border border-slate-200 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-slate-700 truncate">
                      {label}
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500">
                      {draft[field]}
                    </span>
                  </div>
                </label>
              ))}
            </div>

            {/* Fonts & Name */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Theme Name
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Heading Font
                </label>
                <input
                  type="text"
                  value={draft.headingFont}
                  onChange={(e) => setDraft({ ...draft, headingFont: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Body Font
                </label>
                <input
                  type="text"
                  value={draft.bodyFont}
                  onChange={(e) => setDraft({ ...draft, bodyFont: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Right: Live Preview & Apply Scope */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700">Live Style Preview</span>
              <div
                className="rounded-xl border border-slate-200 p-4 space-y-3"
                style={{
                  backgroundColor: draft.backgroundColor,
                  fontFamily: draft.bodyFont,
                }}
              >
                <div
                  className="rounded-lg p-4 border border-black/10 space-y-2"
                  style={{
                    backgroundColor: draft.surfaceColor,
                    color: draft.textColor,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: draft.primaryColor }}
                    >
                      Workshop Page Preview
                    </span>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded font-medium"
                      style={{
                        backgroundColor: draft.primaryColor,
                        color: '#FFFFFF',
                      }}
                    >
                      Live
                    </span>
                  </div>
                  <h4
                    className="text-base font-bold leading-snug"
                    style={{ fontFamily: draft.headingFont, color: draft.textColor }}
                  >
                    Enterprise AI Strategy Alignment
                  </h4>
                  <p className="text-xs" style={{ color: draft.mutedTextColor }}>
                    Contrast-verified palette applied cleanly to presenter slides, polls, and
                    attendee phones.
                  </p>
                </div>
              </div>
            </div>

            {/* Scope Selector */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <span className="block text-xs font-semibold text-slate-800">
                Where should this style apply?
              </span>
              <div className="space-y-2 text-xs">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="themeScope"
                    checked={applyScope === 'whole'}
                    onChange={() => setApplyScope('whole')}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="text-slate-900">Entire Workshop Template</strong>
                    <span className="block text-[11px] text-slate-500">
                      Sets the master template theme &amp; executive PPTX export branding.
                    </span>
                  </span>
                </label>
                {applyScope === 'whole' && (
                  <label className="flex items-center gap-2 ml-5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearOverrides}
                      onChange={(e) => setClearOverrides(e.target.checked)}
                    />
                    <span>Reset existing per-page style overrides so every slide matches</span>
                  </label>
                )}

                <label className="flex items-start gap-2 cursor-pointer pt-1">
                  <input
                    type="radio"
                    name="themeScope"
                    checked={applyScope === 'partial'}
                    onChange={() => setApplyScope('partial')}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="text-slate-900">Selected Pages / Sections Only</strong>
                    <span className="block text-[11px] text-slate-500">
                      Apply a distinct look to specific keynote slides or breakout sections.
                    </span>
                  </span>
                </label>
              </div>

              {applyScope === 'partial' && (
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg bg-white p-2 space-y-2">
                  {exercises.map((ex, eIdx) => (
                    <div key={ex.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => toggleSectionAll(ex)}
                        className="text-[11px] font-semibold text-slate-800 hover:text-[#0B5FFF] flex items-center gap-1.5"
                      >
                        <span>
                          Section {eIdx + 1}: {ex.title}
                        </span>
                      </button>
                      <div className="pl-3 space-y-1">
                        {(ex.stages || []).map((st, sIdx) => (
                          <label
                            key={st.id}
                            className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedStageIds.has(st.id)}
                              onChange={() => toggleStageId(st.id)}
                            />
                            <span className="truncate">
                              {sIdx + 1}. {st.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-6 mb-2 p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            {saving
              ? 'Applying...'
              : applyScope === 'whole'
              ? 'Apply to Whole Template'
              : `Apply to ${selectedStageIds.size} Page(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
