import React, { useState } from 'react';
import {
  CheckSquare,
  FileUp,
  Layers,
  Palette,
  Presentation,
  Square,
  X,
} from 'lucide-react';
import { parsePptxFile, type ParsedPptxResult } from '../lib/pptxUtils';
import { STAGE_TYPE_CATALOG } from '../lib/templateUtils';
import type { StageType, WorkshopStyleTheme } from '../types/workshop';

export interface PptxImportConfirmPayload {
  mode: 'new' | 'append';
  templateTitle: string;
  templateDescription: string;
  parsedTheme: WorkshopStyleTheme;
  applyThemeToTemplate: boolean;
  selectedSlides: ParsedPptxResult['slides'];
  typeOverrides: Record<number, StageType>;
}

interface PptxImportModalProps {
  mode: 'new' | 'append';
  existingTemplateTitle?: string;
  onClose: () => void;
  onConfirm: (payload: PptxImportConfirmPayload) => Promise<void>;
}

export function PptxImportModal({
  mode,
  existingTemplateTitle,
  onClose,
  onConfirm,
}: PptxImportModalProps) {
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedPptxResult | null>(null);

  const [templateTitle, setTemplateTitle] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [applyTheme, setApplyTheme] = useState(mode === 'new');
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [typeOverrides, setTypeOverrides] = useState<Record<number, StageType>>({});

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pptx')) {
      setError('Please select a valid PowerPoint (.pptx) file.');
      return;
    }
    setParsing(true);
    setError(null);
    try {
      const res = await parsePptxFile(file);
      setParsed(res);
      setTemplateTitle(res.deckTitle || file.name.replace(/\.pptx$/i, ''));
      setTemplateDescription(
        `Imported from ${file.name} (${res.slides.length} slide${res.slides.length === 1 ? '' : 's'}).`
      );
      setSelectedIndices(new Set(res.slides.map((s) => s.index)));
      const defaults: Record<number, StageType> = {};
      res.slides.forEach((s) => {
        defaults[s.index] = s.suggestedStageType;
      });
      setTypeOverrides(defaults);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to read .pptx file. Ensure it is an uncompressed Office Open XML deck.'
      );
    } finally {
      setParsing(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!parsed) return;
    const selectedSlides = parsed.slides.filter((s) => selectedIndices.has(s.index));
    if (selectedSlides.length === 0) {
      setError('Select at least one slide to import.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await onConfirm({
        mode,
        templateTitle: templateTitle.trim() || parsed.deckTitle,
        templateDescription: templateDescription.trim(),
        parsedTheme: parsed.theme,
        applyThemeToTemplate: applyTheme,
        selectedSlides,
        typeOverrides,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import PowerPoint slides.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0B5FFF]/10 text-[#0B5FFF] flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
                {mode === 'append'
                  ? 'Import & Append PowerPoint Slides'
                  : 'Import PowerPoint (.pptx) as Workshop Template'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'append'
                  ? `Appends clean slides & speaker notes into "${existingTemplateTitle || 'current template'}" for editing and reordering.`
                  : 'Extracts titles, bullets, speaker notes, layouts, colors, and fonts cleanly.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg shrink-0"
            aria-label="Close PowerPoint import modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!parsed ? (
            <label className="block border-2 border-dashed border-slate-300 hover:border-[#0B5FFF] rounded-2xl p-10 text-center cursor-pointer transition-colors bg-slate-50/60">
              <input
                type="file"
                accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                className="sr-only"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <FileUp className="w-9 h-9 text-[#0B5FFF] mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-900">
                {parsing ? 'Extracting PowerPoint slides & theme...' : 'Choose a PowerPoint (.pptx) file'}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                Text, bullet lists, speaker notes (converted to Facilitator Notes), slide layouts,
                and color/font themes are parsed locally in your browser. After import you can insert
                Live Q&amp;A, Whiteboards, Polls, and reorder any page.
              </p>
            </label>
          ) : (
            <>
              {mode === 'new' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      New Workshop Template Title
                    </label>
                    <input
                      type="text"
                      value={templateTitle}
                      onChange={(e) => setTemplateTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={templateDescription}
                      onChange={(e) => setTemplateDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                    />
                  </div>
                </div>
              )}

              {/* Extracted Style Theme Strip */}
              <div className="border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <Palette className="w-4 h-4 text-[#0B5FFF] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      Detected PowerPoint Style: {parsed.theme.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      Fonts: {parsed.theme.headingFont} / {parsed.theme.bodyFont}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 ml-2 shrink-0">
                    {[
                      parsed.theme.primaryColor,
                      parsed.theme.secondaryColor,
                      parsed.theme.accentColor,
                      parsed.theme.backgroundColor,
                    ].map((hex, i) => (
                      <span
                        key={i}
                        title={hex}
                        className="w-5 h-5 rounded border border-slate-300"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={applyTheme}
                    onChange={(e) => setApplyTheme(e.target.checked)}
                  />
                  <span>
                    {mode === 'append'
                      ? 'Adopt this style theme for template'
                      : 'Apply extracted theme to template'}
                  </span>
                </label>
              </div>

              {/* Slide selection & page-type assignment */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Layers className="w-4 h-4 text-[#0B5FFF]" />
                    <span>
                      Extracted Slides ({selectedIndices.size} of {parsed.slides.length} selected)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedIndices(new Set(parsed.slides.map((s) => s.index)))}
                      className="text-[#0B5FFF] font-medium hover:underline"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIndices(new Set())}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                    <label className="text-slate-600 cursor-pointer hover:text-slate-900 font-medium">
                      <input
                        type="file"
                        accept=".pptx"
                        className="sr-only"
                        onChange={(e) => void handleFileChange(e.target.files?.[0])}
                      />
                      Choose Another File
                    </label>
                  </div>
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {parsed.slides.map((sl) => {
                    const checked = selectedIndices.has(sl.index);
                    const chosenType = typeOverrides[sl.index] || sl.suggestedStageType;
                    return (
                      <div
                        key={sl.index}
                        className={`p-3.5 rounded-xl border transition-colors ${
                          checked
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-200 bg-slate-50 opacity-60'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleIndex(sl.index)}
                            className="flex items-start gap-2.5 text-left flex-1 min-w-[220px]"
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#0B5FFF] mt-0.5 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900">
                                Slide {sl.index + 1}: {sl.title}
                              </div>
                              {sl.bullets.length > 0 && (
                                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                                  {sl.bullets.slice(0, 3).join(' · ')}
                                </p>
                              )}
                              {sl.notes && (
                                <p className="text-[11px] text-[#0B5FFF] mt-0.5 line-clamp-1">
                                  Facilitator Notes: {sl.notes}
                                </p>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            {sl.imageDataUrl && (
                              <img
                                src={sl.imageDataUrl}
                                alt={sl.title}
                                className="w-12 h-8 object-cover rounded border border-slate-200"
                              />
                            )}
                            <select
                              value={chosenType}
                              onChange={(e) =>
                                setTypeOverrides((prev) => ({
                                  ...prev,
                                  [sl.index]: e.target.value as StageType,
                                }))
                              }
                              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800"
                            >
                              {STAGE_TYPE_CATALOG.map((meta) => (
                                <option key={meta.value} value={meta.value}>
                                  {meta.shortLabel}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            {parsed
              ? `Ready to ${mode === 'append' ? 'append' : 'create'} ${selectedIndices.size} editable workshop page(s).`
              : 'Supports standard PowerPoint .pptx decks.'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed || importing || selectedIndices.size === 0}
              onClick={handleSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50 whitespace-nowrap"
            >
              {importing
                ? 'Importing...'
                : mode === 'append'
                ? `Append ${selectedIndices.size} Slide(s)`
                : `Create Template (${selectedIndices.size} Pages)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
