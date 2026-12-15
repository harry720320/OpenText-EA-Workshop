import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { saveInstanceSummaryDeck } from '../lib/firestoreService';
import { exportSummaryDeckToPptx } from '../lib/pptxUtils';
import {
  buildOfflineFallbackSummaryDeck,
  computeStageSummary,
  DEFAULT_WORKSHOP_THEME,
  ensureAccessibleTheme,
  formatSummaryDeckMarkdown,
  isNonInteractiveSlideType,
} from '../lib/templateUtils';
import type {
  AttendeeResponse,
  BoardItem,
  CanvasBoardSnapshot,
  InstanceExercise,
  SummarySlide,
  WorkshopInstance,
} from '../types/workshop';

interface SummaryDeckStudioProps {
  instance: WorkshopInstance;
  exercises: InstanceExercise[];
  responses: AttendeeResponse[];
  boardItems?: BoardItem[];
  canvasBoards?: CanvasBoardSnapshot[];
  detailsLoaded?: boolean;
  autoGenerateOnReady?: boolean;
  onConsumeAutoGenerate?: () => void;
  onDeckSaved: (slides: SummarySlide[]) => void;
}

export function SummaryDeckStudio({
  instance,
  exercises,
  responses,
  boardItems = [],
  canvasBoards = [],
  detailsLoaded = true,
  autoGenerateOnReady = false,
  onConsumeAutoGenerate,
  onDeckSaved,
}: SummaryDeckStudioProps) {
  const [slides, setSlides] = useState<SummarySlide[]>(instance.summaryDeck || []);
  const [activeIdx, setActiveIdx] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const autoFiredRef = useRef<string | null>(null);
  const activeTheme = ensureAccessibleTheme(instance.styleTheme || DEFAULT_WORKSHOP_THEME);

  useEffect(() => {
    setSlides(instance.summaryDeck || []);
    setActiveIdx(0);
    setFallbackNotice(null);
    setError(null);
  }, [instance.id, instance.summaryDeck]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (slides.length === 0) return;
      if (e.key === 'ArrowRight') {
        setActiveIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slides.length]);

  const handleGenerate = useCallback(async () => {
    setGenerating(true);
    setError(null);
    setFallbackNotice(null);

    try {
      const exercisesSummary = exercises.map((ex) => ({
        title: ex.title,
        purpose: ex.purpose,
        primaryOutcome: ex.primaryOutcome,
        confirmedCanvasText: ex.confirmedCanvasText,
        isLocked: ex.isLocked,
        stages: (ex.stages || [])
          .filter((st) => !isNonInteractiveSlideType(st.stageType))
          .map((st) => ({
            title: st.title,
            stageType: st.stageType,
            prompt: st.prompt,
            summary: computeStageSummary(st, responses, boardItems),
          })),
      }));

      const validCanvases = canvasBoards.filter((cb) => Boolean(cb.snapshotUrl));
      const canvasMeta = validCanvases.map((cb) => ({
        stageId: cb.stageId,
        stageTitle: cb.stageTitle,
        backgroundStyle: cb.backgroundStyle,
        hasDrawing: true,
      }));

      const res = await fetch('/api/ai/generate-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workshopTitle: instance.title,
          customerName: instance.customerName,
          variableValues: instance.variableValues,
          exercisesSummary,
          canvasBoards: canvasMeta,
          parkingLot: instance.parkingLot,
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
            : `AI synthesis unavailable (HTTP ${res.status}).`
        );
      }

      const attachedStageIds = new Set<string>();
      const rawSlides = Array.isArray(data.slides) ? data.slides : [];
      const nextSlides: SummarySlide[] = rawSlides.map(
        (s: Partial<SummarySlide> & { canvasStageId?: string }, idx: number) => {
          const matchedCanvas = s.canvasStageId
            ? validCanvases.find((cb) => cb.stageId === s.canvasStageId)
            : undefined;
          if (matchedCanvas) {
            attachedStageIds.add(matchedCanvas.stageId);
          }
          return {
            id: `slide_${idx + 1}`,
            slideNumber: s.slideNumber || idx + 1,
            layout: s.layout || 'executive_summary',
            kicker: s.kicker || instance.customerName,
            title: s.title || `Slide ${idx + 1}`,
            summary: s.summary || '',
            bullets: Array.isArray(s.bullets) ? s.bullets : [],
            metrics: Array.isArray(s.metrics) ? s.metrics : [],
            callout: s.callout || '',
            ...(matchedCanvas
              ? {
                  imageDataUrl: matchedCanvas.snapshotUrl,
                  imageCaption: matchedCanvas.stageTitle || 'Facilitator Drawing Canvas',
                }
              : {}),
          };
        }
      );

      // Guarantee every captured drawing canvas appears even if AI omitted canvasStageId
      const unattachedCanvases = validCanvases.filter((cb) => !attachedStageIds.has(cb.stageId));
      if (unattachedCanvases.length > 0 && nextSlides.length > 0) {
        const insertAt = Math.max(1, nextSlides.length - 1);
        const canvasSlides: SummarySlide[] = unattachedCanvases.map((cb) => ({
          id: `slide_canvas_${cb.stageId}`,
          slideNumber: 0,
          layout: 'exercise_findings',
          kicker: 'Facilitator Drawing Canvas Capture',
          title: cb.stageTitle || 'Live Architecture & Workshop Sketch',
          summary: 'Captured directly from the live facilitator drawing canvas.',
          bullets: [],
          metrics: [],
          callout: 'Included in exported PowerPoint (.pptx) deck.',
          imageDataUrl: cb.snapshotUrl,
          imageCaption: cb.stageTitle || 'Facilitator Sketch',
        }));
        nextSlides.splice(insertAt, 0, ...canvasSlides);
        nextSlides.forEach((sl, idx) => {
          sl.id = `slide_${idx + 1}`;
          sl.slideNumber = idx + 1;
        });
      }

      if (nextSlides.length === 0) {
        throw new Error('AI returned zero slides.');
      }

      await saveInstanceSummaryDeck(instance.id, nextSlides);
      setSlides(nextSlides);
      setActiveIdx(0);
      onDeckSaved(nextSlides);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'AI service unavailable';
      const offlineSlides = buildOfflineFallbackSummaryDeck({
        instance,
        exercises,
        responses,
        boardItems,
        canvasBoards,
      });
      try {
        await saveInstanceSummaryDeck(instance.id, offlineSlides);
        setSlides(offlineSlides);
        setActiveIdx(0);
        onDeckSaved(offlineSlides);
        setFallbackNotice(
          `AI summary synthesis failed (${reason}). Generated a Data-Direct Summary deck directly from your ${
            responses.length + boardItems.length
          } captured workshop inputs instead.`
        );
      } catch (saveErr) {
        setError(
          saveErr instanceof Error
            ? saveErr.message
            : `Unable to save summary slides (${reason}).`
        );
      }
    } finally {
      setGenerating(false);
    }
  }, [instance, exercises, responses, boardItems, canvasBoards, onDeckSaved]);

  useEffect(() => {
    if (
      autoGenerateOnReady &&
      detailsLoaded &&
      !generating &&
      autoFiredRef.current !== instance.id
    ) {
      autoFiredRef.current = instance.id;
      onConsumeAutoGenerate?.();
      void handleGenerate();
    }
  }, [
    autoGenerateOnReady,
    detailsLoaded,
    generating,
    instance.id,
    onConsumeAutoGenerate,
    handleGenerate,
  ]);

  const handleDownloadMarkdown = () => {
    const md = formatSummaryDeckMarkdown({ ...instance, summaryDeck: slides });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${instance.customerName.replace(/[^a-z0-9]/gi, '_')}_Workshop_Summary.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPptx = async () => {
    if (slides.length === 0 || exportingPptx) return;
    setExportingPptx(true);
    setError(null);
    try {
      await exportSummaryDeckToPptx({
        instance,
        slides,
        theme: instance.styleTheme,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PowerPoint (.pptx).');
    } finally {
      setExportingPptx(false);
    }
  };

  const activeSlide = slides[activeIdx];
  const totalInputs = responses.length + boardItems.length;

  return (
    <div className="space-y-5">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Executive Summary Slide Deck
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Synthesized from {totalInputs} collected room inputs ({responses.length} poll/feedback,{' '}
            {boardItems.length} board items), {canvasBoards.filter((c) => Boolean(c.snapshotUrl)).length} canvas sketches, confirmed canvases, and {instance.parkingLot.length}{' '}
            parking-lot items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {slides.length > 0 && (
            <>
              <button
                type="button"
                disabled={exportingPptx}
                onClick={handleExportPptx}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingPptx ? 'Exporting PPTX...' : 'Export PowerPoint (.pptx)'}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Markdown
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                PDF
              </button>
            </>
          )}

          <button
            type="button"
            disabled={generating || !detailsLoaded}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-60 whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Synthesizing Deck...
              </>
            ) : !detailsLoaded ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading Session Data...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {slides.length > 0 ? 'Regenerate Summary Slides' : 'Generate Summary Slides'}
              </>
            )}
          </button>
        </div>
      </div>

      {fallbackNotice && (
        <div className="no-print p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <span>{fallbackNotice}</span>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            Retry AI Synthesis
          </button>
        </div>
      )}

      {error && (
        <div className="no-print p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {slides.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-[#0B5FFF] mx-auto" />
          <p className="text-sm font-medium text-slate-900">
            {generating
              ? 'Generating your Executive Summary Deck...'
              : 'No summary deck generated yet'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click <strong>Generate Summary Slides</strong> to turn collected workshop responses,
            Q&amp;A, whiteboard notes, and confirmed outcomes into a styled presentation ready for
            PowerPoint (.pptx) export.
          </p>
        </div>
      ) : (
        <>
          {/* Interactive Screen Deck View */}
          {activeSlide && (
            <div className="no-print space-y-4">
              <div
                className="border border-slate-200 rounded-xl p-8 md:p-12 aspect-[16/9] flex flex-col justify-between"
                style={{
                  backgroundColor: activeTheme.surfaceColor,
                  color: activeTheme.textColor,
                  fontFamily: activeTheme.bodyFont,
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: activeTheme.primaryColor }}>
                    {activeSlide.kicker || instance.customerName}
                  </span>
                  <span className="font-mono tabular-nums" style={{ color: activeTheme.mutedTextColor }}>
                    Slide {activeIdx + 1} / {slides.length}
                  </span>
                </div>

                <div className="space-y-5 my-auto py-4">
                  <h3
                    className="font-display text-2xl md:text-3xl font-bold text-balance leading-tight"
                    style={{ fontFamily: activeTheme.headingFont, color: activeTheme.textColor }}
                  >
                    {activeSlide.title}
                  </h3>
                  {activeSlide.summary && (
                    <p
                      className="text-base leading-relaxed max-w-3xl"
                      style={{ color: activeTheme.mutedTextColor }}
                    >
                      {activeSlide.summary}
                    </p>
                  )}

                  {activeSlide.metrics?.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                      {activeSlide.metrics.map((m, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl border border-black/10"
                          style={{ backgroundColor: activeTheme.backgroundColor }}
                        >
                          <p className="text-xs" style={{ color: activeTheme.mutedTextColor }}>
                            {m.label}
                          </p>
                          <p
                            className="font-display text-2xl font-bold mt-1 tabular-nums"
                            style={{ color: activeTheme.primaryColor }}
                          >
                            {m.value}
                          </p>
                          {m.detail && (
                            <p className="text-xs mt-1" style={{ color: activeTheme.mutedTextColor }}>
                              {m.detail}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {activeSlide.imageDataUrl && (
                    <div className="rounded-xl border border-black/10 bg-white overflow-hidden">
                      <img
                        src={activeSlide.imageDataUrl}
                        alt={activeSlide.imageCaption || activeSlide.title}
                        className="w-full max-h-[250px] object-contain mx-auto"
                      />
                    </div>
                  )}

                  {activeSlide.bullets?.length > 0 && (
                    <ul className="space-y-2.5 text-sm md:text-base">
                      {activeSlide.bullets.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          <span
                            className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                            style={{ backgroundColor: activeTheme.primaryColor }}
                          />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {activeSlide.callout && (
                    <div
                      className="p-4 rounded-xl border text-sm leading-relaxed"
                      style={{
                        borderColor: `${activeTheme.primaryColor}40`,
                        backgroundColor: `${activeTheme.primaryColor}0D`,
                      }}
                    >
                      {activeSlide.callout}
                    </div>
                  )}
                </div>

                <div
                  className="flex items-center justify-between text-xs border-t border-black/10 pt-4"
                  style={{ color: activeTheme.mutedTextColor }}
                >
                  <span>{instance.title}</span>
                  <span>OpenText Enterprise Architect Team</span>
                </div>
              </div>

              {/* Navigation Bar */}
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={activeIdx <= 0}
                  onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous Slide
                </button>

                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {slides.map((sl, idx) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors whitespace-nowrap ${
                        idx === activeIdx
                          ? 'bg-[#0B5FFF] text-white border-[#0B5FFF]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={activeIdx >= slides.length - 1}
                  onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-40 whitespace-nowrap"
                >
                  Next Slide
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Print-only Full Deck Rendering */}
          <div className="hidden print:block space-y-8">
            {slides.map((sl, idx) => (
              <div
                key={sl.id}
                className="print-slide-page bg-white p-10 min-h-[6.5in] flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-[#0B5FFF]">{sl.kicker}</span>
                  <span>
                    Slide {idx + 1} / {slides.length}
                  </span>
                </div>
                <div className="space-y-4 my-auto">
                  <h3 className="font-display text-3xl font-bold text-slate-900">{sl.title}</h3>
                  {sl.summary && <p className="text-base text-slate-700">{sl.summary}</p>}
                  {sl.metrics?.length > 0 && (
                    <div className="grid grid-cols-3 gap-4">
                      {sl.metrics.map((m, mIdx) => (
                        <div key={mIdx} className="p-3 border border-slate-200 rounded-lg">
                          <p className="text-xs text-slate-500">{m.label}</p>
                          <p className="text-xl font-bold text-[#0B5FFF]">{m.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {sl.imageDataUrl && (
                    <img
                      src={sl.imageDataUrl}
                      alt={sl.imageCaption || sl.title}
                      className="max-h-64 w-auto rounded-lg border border-slate-200 object-contain"
                    />
                  )}
                  {sl.bullets?.length > 0 && (
                    <ul className="list-disc list-inside space-y-2 text-sm text-slate-800">
                      {sl.bullets.map((b, bIdx) => (
                        <li key={bIdx}>{b}</li>
                      ))}
                    </ul>
                  )}
                  {sl.callout && (
                    <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-sm">
                      {sl.callout}
                    </div>
                  )}
                </div>
                <div className="flex justify-between text-xs text-slate-400 border-t border-slate-100 pt-3">
                  <span>{instance.title}</span>
                  <span>{instance.customerName}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
