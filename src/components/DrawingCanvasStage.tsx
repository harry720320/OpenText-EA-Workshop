import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Highlighter,
  PenTool,
  RotateCcw,
  Square,
  Trash2,
  Type as TypeIcon,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { saveCanvasBoardSnapshot } from '../lib/firestoreService';
import { DEFAULT_WORKSHOP_THEME, ensureAccessibleTheme, generateId } from '../lib/templateUtils';
import type {
  CanvasBackgroundStyle,
  CanvasBoardSnapshot,
  CanvasElement,
  CanvasToolType,
  ExerciseStage,
  WorkshopStyleTheme,
} from '../types/workshop';

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const INK_PALETTE = [
  { hex: '#0F172A', label: 'Ink Slate' },
  { hex: '#0B5FFF', label: 'Cobalt Blue' },
  { hex: '#DC2626', label: 'Crimson' },
  { hex: '#059669', label: 'Emerald' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#7C3AED', label: 'Violet' },
];

const STROKE_WIDTHS = [
  { value: 2, label: 'Fine' },
  { value: 5, label: 'Medium' },
  { value: 10, label: 'Bold' },
];

const BACKGROUNDS: Array<{ value: CanvasBackgroundStyle; label: string }> = [
  { value: 'dot_grid', label: 'Dot Grid' },
  { value: 'blank', label: 'Blank' },
  { value: 'lined', label: 'Lined' },
  { value: 'quadrant', label: '2×2 Quadrant' },
];

interface DrawingCanvasStageProps {
  role: 'host' | 'attendee';
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  hostId: string;
  stage: ExerciseStage;
  theme?: WorkshopStyleTheme | null;
}

function pointNearSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  threshold: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1) <= threshold;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY) <= threshold;
}

function hitTestCanvasElement(el: CanvasElement, px: number, py: number): boolean {
  const pad = Math.max(14, (el.strokeWidth || 4) * 1.8);
  if (el.kind === 'pen' || el.kind === 'highlighter' || el.kind === 'arrow') {
    const pts = el.points || [];
    for (let i = 0; i < pts.length - 2; i += 2) {
      if (pointNearSegment(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pad)) {
        return true;
      }
    }
    return false;
  }
  if (el.kind === 'rect' || el.kind === 'ellipse') {
    const x = el.x || 0;
    const y = el.y || 0;
    const w = el.width || 0;
    const h = el.height || 0;
    const minX = Math.min(x, x + w) - pad;
    const maxX = Math.max(x, x + w) + pad;
    const minY = Math.min(y, y + h) - pad;
    const maxY = Math.max(y, y + h) + pad;
    return px >= minX && px <= maxX && py >= minY && py <= maxY;
  }
  if (el.kind === 'text') {
    const x = el.x || 0;
    const y = el.y || 0;
    const estWidth = Math.max(48, (el.text?.length || 4) * ((el.fontSize || 20) * 0.58));
    const estHeight = (el.fontSize || 20) * 1.4;
    return px >= x - 8 && px <= x + estWidth + 8 && py >= y - 8 && py <= y + estHeight + 8;
  }
  return false;
}

function renderBackgroundLayer(layer: Konva.Layer, bgStyle: CanvasBackgroundStyle) {
  layer.destroyChildren();
  layer.add(
    new Konva.Rect({
      x: 0,
      y: 0,
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      fill: '#FFFFFF',
      listening: false,
    })
  );

  if (bgStyle === 'dot_grid') {
    const step = 32;
    for (let x = step; x < LOGICAL_WIDTH; x += step) {
      for (let y = step; y < LOGICAL_HEIGHT; y += step) {
        layer.add(
          new Konva.Circle({
            x,
            y,
            radius: 1.25,
            fill: '#CBD5E1',
            listening: false,
          })
        );
      }
    }
  } else if (bgStyle === 'lined') {
    for (let y = 44; y < LOGICAL_HEIGHT; y += 36) {
      layer.add(
        new Konva.Line({
          points: [24, y, LOGICAL_WIDTH - 24, y],
          stroke: '#E2E8F0',
          strokeWidth: 1,
          listening: false,
        })
      );
    }
  } else if (bgStyle === 'quadrant') {
    layer.add(
      new Konva.Line({
        points: [LOGICAL_WIDTH / 2, 24, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 24],
        stroke: '#94A3B8',
        strokeWidth: 1.5,
        dash: [6, 4],
        listening: false,
      })
    );
    layer.add(
      new Konva.Line({
        points: [24, LOGICAL_HEIGHT / 2, LOGICAL_WIDTH - 24, LOGICAL_HEIGHT / 2],
        stroke: '#94A3B8',
        strokeWidth: 1.5,
        dash: [6, 4],
        listening: false,
      })
    );
  }
  layer.batchDraw();
}

function buildKonvaNode(el: CanvasElement): Konva.Shape | null {
  if (el.kind === 'pen' || el.kind === 'highlighter') {
    return new Konva.Line({
      points: el.points || [],
      stroke: el.color,
      strokeWidth: el.kind === 'highlighter' ? Math.max(12, el.strokeWidth * 3.4) : el.strokeWidth,
      opacity: el.kind === 'highlighter' ? 0.34 : 1,
      tension: 0.35,
      lineCap: 'round',
      lineJoin: 'round',
      listening: false,
    });
  }
  if (el.kind === 'arrow') {
    const pts = el.points || [0, 0, 0, 0];
    return new Konva.Arrow({
      points: pts,
      stroke: el.color,
      fill: el.color,
      strokeWidth: el.strokeWidth,
      pointerLength: Math.max(10, el.strokeWidth * 2.4),
      pointerWidth: Math.max(9, el.strokeWidth * 2.1),
      lineCap: 'round',
      lineJoin: 'round',
      listening: false,
    });
  }
  if (el.kind === 'rect') {
    const x = el.x || 0;
    const y = el.y || 0;
    const w = el.width || 0;
    const h = el.height || 0;
    return new Konva.Rect({
      x: w < 0 ? x + w : x,
      y: h < 0 ? y + h : y,
      width: Math.abs(w),
      height: Math.abs(h),
      stroke: el.color,
      strokeWidth: el.strokeWidth,
      cornerRadius: 6,
      listening: false,
    });
  }
  if (el.kind === 'ellipse') {
    const x = el.x || 0;
    const y = el.y || 0;
    const w = el.width || 0;
    const h = el.height || 0;
    return new Konva.Ellipse({
      x: x + w / 2,
      y: y + h / 2,
      radiusX: Math.max(1, Math.abs(w) / 2),
      radiusY: Math.max(1, Math.abs(h) / 2),
      stroke: el.color,
      strokeWidth: el.strokeWidth,
      listening: false,
    });
  }
  if (el.kind === 'text') {
    return new Konva.Text({
      x: el.x || 0,
      y: el.y || 0,
      text: el.text || '',
      fontSize: el.fontSize || 20,
      fontFamily: 'DM Sans, Plus Jakarta Sans, sans-serif',
      fontStyle: '600',
      fill: el.color,
      listening: false,
    });
  }
  return null;
}

export function DrawingCanvasStage({
  role,
  sessionId,
  instanceId,
  exerciseId,
  hostId,
  stage,
  theme,
}: DrawingCanvasStageProps) {
  const activeTheme = useMemo(
    () => ensureAccessibleTheme(stage.styleOverride || theme || DEFAULT_WORKSHOP_THEME),
    [stage.styleOverride, theme]
  );

  const initialBg: CanvasBackgroundStyle = stage.canvasConfig?.backgroundStyle || 'dot_grid';
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const [undoStack, setUndoStack] = useState<CanvasElement[][]>([]);
  const [backgroundStyle, setBackgroundStyle] = useState<CanvasBackgroundStyle>(initialBg);
  const [activeTool, setActiveTool] = useState<CanvasToolType>('pen');
  const [inkColor, setInkColor] = useState<string>(stage.canvasConfig?.defaultColor || '#0F172A');
  const [strokeWidth, setStrokeWidth] = useState<number>(
    stage.canvasConfig?.defaultStrokeWidth || 5
  );
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'saved' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [textOverlay, setTextOverlay] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const konvaStageRef = useRef<Konva.Stage | null>(null);
  const bgLayerRef = useRef<Konva.Layer | null>(null);
  const drawLayerRef = useRef<Konva.Layer | null>(null);
  const draftLayerRef = useRef<Konva.Layer | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  const isDrawingRef = useRef(false);
  const draftElementRef = useRef<CanvasElement | null>(null);
  const elementsRef = useRef<CanvasElement[]>([]);
  const bgRef = useRef<CanvasBackgroundStyle>(initialBg);
  const dirtyRef = useRef(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scaleRef = useRef(1);
  const lastSnapshotRef = useRef<string>('');

  elementsRef.current = elements;
  bgRef.current = backgroundStyle;

  // Color palette including current theme primary if distinct
  const colors = useMemo(() => {
    const exists = INK_PALETTE.some(
      (c) => c.hex.toLowerCase() === activeTheme.primaryColor.toLowerCase()
    );
    return exists
      ? INK_PALETTE
      : [{ hex: activeTheme.primaryColor, label: 'Theme Accent' }, ...INK_PALETTE];
  }, [activeTheme.primaryColor]);

  // Initialize Konva Stage once per mount/stageId
  useEffect(() => {
    const hostEl = stageHostRef.current;
    if (!hostEl) return;

    const kStage = new Konva.Stage({
      container: hostEl,
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
    });
    const bgLayer = new Konva.Layer({ listening: false });
    const drawLayer = new Konva.Layer({ listening: false });
    const draftLayer = new Konva.Layer({ listening: false });

    kStage.add(bgLayer);
    kStage.add(drawLayer);
    kStage.add(draftLayer);

    konvaStageRef.current = kStage;
    bgLayerRef.current = bgLayer;
    drawLayerRef.current = drawLayer;
    draftLayerRef.current = draftLayer;

    renderBackgroundLayer(bgLayer, bgRef.current);

    const updateSize = () => {
      const wrap = containerRef.current;
      if (!wrap || !konvaStageRef.current) return;
      const w = Math.max(260, wrap.clientWidth);
      const scale = w / LOGICAL_WIDTH;
      scaleRef.current = scale;
      konvaStageRef.current.width(w);
      konvaStageRef.current.height(Math.round(LOGICAL_HEIGHT * scale));
      konvaStageRef.current.scale({ x: scale, y: scale });
      konvaStageRef.current.batchDraw();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      kStage.destroy();
      konvaStageRef.current = null;
      bgLayerRef.current = null;
      drawLayerRef.current = null;
      draftLayerRef.current = null;
    };
  }, [stage.id]);

  const exportCompressedSnapshot = useCallback((): string => {
    const kStage = konvaStageRef.current;
    if (!kStage || elementsRef.current.length === 0) return '';
    // Temporarily reset scale to 1 for crisp 960x540 snapshot
    const prevW = kStage.width();
    const prevH = kStage.height();
    const prevScale = scaleRef.current;
    kStage.width(LOGICAL_WIDTH);
    kStage.height(LOGICAL_HEIGHT);
    kStage.scale({ x: 1, y: 1 });
    kStage.draw();

    let url = kStage.toDataURL({ mimeType: 'image/jpeg', quality: 0.78, pixelRatio: 1 });
    if (url.length > 56000) {
      url = kStage.toDataURL({ mimeType: 'image/jpeg', quality: 0.56, pixelRatio: 0.85 });
    }

    kStage.width(prevW);
    kStage.height(prevH);
    kStage.scale({ x: prevScale, y: prevScale });
    kStage.batchDraw();
    const trimmed = url.slice(0, 58000);
    lastSnapshotRef.current = trimmed;
    return trimmed;
  }, []);

  // Sync background rendering and refresh cached snapshot
  useEffect(() => {
    if (bgLayerRef.current) {
      renderBackgroundLayer(bgLayerRef.current, backgroundStyle);
      if (elementsRef.current.length > 0) {
        exportCompressedSnapshot();
      }
    }
  }, [backgroundStyle, exportCompressedSnapshot]);

  // Sync committed elements to Konva drawLayer and refresh cached snapshot
  useEffect(() => {
    const layer = drawLayerRef.current;
    if (!layer) return;
    layer.destroyChildren();
    for (const el of elements) {
      const node = buildKonvaNode(el);
      if (node) layer.add(node);
    }
    layer.batchDraw();
    if (elements.length === 0) {
      lastSnapshotRef.current = '';
    } else if (role === 'host') {
      exportCompressedSnapshot();
    }
  }, [elements, role, exportCompressedSnapshot]);

  const persistBoardNow = useCallback(async () => {
    if (role !== 'host') return;
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    dirtyRef.current = false;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const elementsJson = JSON.stringify(elementsRef.current);
      const snapshotUrl =
        elementsRef.current.length === 0
          ? ''
          : exportCompressedSnapshot() || lastSnapshotRef.current;
      await saveCanvasBoardSnapshot({
        sessionId,
        instanceId,
        exerciseId,
        stageId: stage.id,
        hostId,
        stageTitle: stage.title || stage.prompt || 'Drawing Canvas',
        backgroundStyle: bgRef.current,
        elementsJson,
        snapshotUrl,
      });
      setSyncStatus('saved');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Unable to sync canvas.');
    }
  }, [role, sessionId, instanceId, exerciseId, stage.id, stage.title, stage.prompt, hostId, exportCompressedSnapshot]);

  const scheduleSync = useCallback(() => {
    if (role !== 'host') return;
    dirtyRef.current = true;
    setSyncStatus('idle');
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      void persistBoardNow();
    }, 950);
  }, [role, persistBoardNow]);

  const cleanStageId = useMemo(
    () => stage.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'canvas_stage',
    [stage.id]
  );

  // Reset local state on stage switch and subscribe to live canvas board updates
  useEffect(() => {
    setElements([]);
    setUndoStack([]);
    setBackgroundStyle(stage.canvasConfig?.backgroundStyle || 'dot_grid');
    setTextOverlay(null);
    setSyncError(null);
    setSyncStatus('idle');
    dirtyRef.current = false;
    lastSnapshotRef.current = '';

    const boardRef = doc(db, 'liveSessions', sessionId, 'canvasBoards', cleanStageId);
    const unsub = onSnapshot(
      boardRef,
      (snap) => {
        if (!snap.exists()) {
          if (role === 'attendee') {
            setElements([]);
            setBackgroundStyle(stage.canvasConfig?.backgroundStyle || 'dot_grid');
          }
          return;
        }
        if (role === 'host' && (isDrawingRef.current || dirtyRef.current)) {
          return;
        }
        const data = snap.data() as Omit<CanvasBoardSnapshot, 'id'>;
        if (data.backgroundStyle) {
          setBackgroundStyle(data.backgroundStyle);
        }
        if (data.snapshotUrl) {
          lastSnapshotRef.current = data.snapshotUrl;
        }
        try {
          const parsed = JSON.parse(data.elementsJson || '[]');
          if (Array.isArray(parsed)) {
            setElements(parsed as CanvasElement[]);
          }
        } catch {
          // Ignore malformed JSON snapshot
        }
      },
      (err) => {
        if (role === 'host') {
          setSyncError(err instanceof Error ? err.message : 'Canvas sync interrupted.');
        }
      }
    );

    return () => {
      unsub();
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (role === 'host' && dirtyRef.current) {
        dirtyRef.current = false;
        const elementsToSave = JSON.stringify(elementsRef.current);
        const snapshotToSave =
          elementsRef.current.length === 0 ? '' : lastSnapshotRef.current;
        void saveCanvasBoardSnapshot({
          sessionId,
          instanceId,
          exerciseId,
          stageId: cleanStageId,
          hostId,
          stageTitle: stage.title || stage.prompt || 'Drawing Canvas',
          backgroundStyle: bgRef.current,
          elementsJson: elementsToSave,
          snapshotUrl: snapshotToSave,
        }).catch(() => {
          // Best-effort flush during stage transition
        });
      }
    };
  }, [sessionId, cleanStageId, role, instanceId, exerciseId, hostId, stage.title, stage.prompt, stage.canvasConfig?.backgroundStyle]);

  useEffect(() => {
    if (textOverlay) {
      setTimeout(() => textInputRef.current?.focus(), 20);
    }
  }, [textOverlay]);

  const getLogicalPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_WIDTH;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_HEIGHT;
    return {
      x: Math.max(0, Math.min(LOGICAL_WIDTH, Math.round(x * 10) / 10)),
      y: Math.max(0, Math.min(LOGICAL_HEIGHT, Math.round(y * 10) / 10)),
    };
  };

  const commitTextOverlay = () => {
    if (!textOverlay) return;
    const trimmed = textOverlay.value.trim();
    if (trimmed) {
      const nextEl: CanvasElement = {
        id: generateId('cel'),
        kind: 'text',
        color: inkColor,
        strokeWidth,
        x: textOverlay.x,
        y: textOverlay.y,
        text: trimmed.slice(0, 140),
        fontSize: strokeWidth <= 2 ? 16 : strokeWidth >= 10 ? 28 : 21,
      };
      setUndoStack((u) => [...u.slice(-24), elementsRef.current]);
      setElements((prev) => [...prev, nextEl]);
      scheduleSync();
    }
    setTextOverlay(null);
  };

  const renderDraftNode = (el: CanvasElement | null) => {
    const draftLayer = draftLayerRef.current;
    if (!draftLayer) return;
    draftLayer.destroyChildren();
    if (el) {
      const node = buildKonvaNode(el);
      if (node) draftLayer.add(node);
    }
    draftLayer.batchDraw();
  };

  const eraseAtPoint = (px: number, py: number) => {
    const current = elementsRef.current;
    const remaining = current.filter((el) => !hitTestCanvasElement(el, px, py));
    if (remaining.length !== current.length) {
      setUndoStack((u) => [...u.slice(-24), current]);
      setElements(remaining);
      scheduleSync();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (role !== 'host') return;
    if (textOverlay) {
      commitTextOverlay();
      return;
    }

    const pt = getLogicalPointer(e);
    if (activeTool === 'text') {
      setTextOverlay({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (activeTool === 'eraser') {
      eraseAtPoint(pt.x, pt.y);
      return;
    }

    const id = generateId('cel');
    if (activeTool === 'pen' || activeTool === 'highlighter') {
      draftElementRef.current = {
        id,
        kind: activeTool,
        color: inkColor,
        strokeWidth,
        points: [pt.x, pt.y, pt.x + 0.1, pt.y + 0.1],
      };
    } else if (activeTool === 'arrow') {
      draftElementRef.current = {
        id,
        kind: 'arrow',
        color: inkColor,
        strokeWidth,
        points: [pt.x, pt.y, pt.x, pt.y],
      };
    } else if (activeTool === 'rect' || activeTool === 'ellipse') {
      draftElementRef.current = {
        id,
        kind: activeTool,
        color: inkColor,
        strokeWidth,
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
      };
    }
    renderDraftNode(draftElementRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (role !== 'host' || !isDrawingRef.current) return;
    const pt = getLogicalPointer(e);

    if (activeTool === 'eraser') {
      eraseAtPoint(pt.x, pt.y);
      return;
    }

    const draft = draftElementRef.current;
    if (!draft) return;

    if (draft.kind === 'pen' || draft.kind === 'highlighter') {
      const pts = draft.points || [];
      const lx = pts[pts.length - 2] ?? pt.x;
      const ly = pts[pts.length - 1] ?? pt.y;
      if (Math.hypot(pt.x - lx, pt.y - ly) >= 2.2) {
        draft.points = [...pts, pt.x, pt.y];
        renderDraftNode(draft);
      }
    } else if (draft.kind === 'arrow') {
      const pts = draft.points || [pt.x, pt.y, pt.x, pt.y];
      draft.points = [pts[0], pts[1], pt.x, pt.y];
      renderDraftNode(draft);
    } else if (draft.kind === 'rect' || draft.kind === 'ellipse') {
      draft.width = pt.x - (draft.x || 0);
      draft.height = pt.y - (draft.y || 0);
      renderDraftNode(draft);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (role !== 'host' || !isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const draft = draftElementRef.current;
    draftElementRef.current = null;
    renderDraftNode(null);

    if (!draft) return;
    if (
      (draft.kind === 'rect' || draft.kind === 'ellipse') &&
      Math.abs(draft.width || 0) < 4 &&
      Math.abs(draft.height || 0) < 4
    ) {
      return;
    }
    if (
      draft.kind === 'arrow' &&
      Math.hypot(
        (draft.points?.[2] || 0) - (draft.points?.[0] || 0),
        (draft.points?.[3] || 0) - (draft.points?.[1] || 0)
      ) < 6
    ) {
      return;
    }

    setUndoStack((u) => [...u.slice(-24), elementsRef.current]);
    setElements((prev) => [...prev.slice(-240), draft]);
    scheduleSync();
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setElements(prevSnapshot);
    scheduleSync();
  };

  const handleClear = () => {
    if (elements.length === 0) return;
    setUndoStack((u) => [...u.slice(-24), elements]);
    setElements([]);
    scheduleSync();
  };

  const handleDownloadPng = () => {
    const kStage = konvaStageRef.current;
    if (!kStage) return;
    const prevW = kStage.width();
    const prevH = kStage.height();
    const prevScale = scaleRef.current;
    kStage.width(LOGICAL_WIDTH);
    kStage.height(LOGICAL_HEIGHT);
    kStage.scale({ x: 1, y: 1 });
    kStage.draw();

    const dataUrl = kStage.toDataURL({ mimeType: 'image/png', pixelRatio: 1.5 });

    kStage.width(prevW);
    kStage.height(prevH);
    kStage.scale({ x: prevScale, y: prevScale });
    kStage.batchDraw();

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${(stage.title || 'workshop_canvas').replace(/[^a-z0-9]+/gi, '_')}.png`;
    a.click();
  };

  const toolButtons: Array<{
    id: CanvasToolType;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'pen', label: 'Pen', Icon: PenTool },
    { id: 'highlighter', label: 'Highlight', Icon: Highlighter },
    { id: 'rect', label: 'Box', Icon: Square },
    { id: 'ellipse', label: 'Circle', Icon: Circle },
    { id: 'arrow', label: 'Arrow', Icon: ArrowUpRight },
    { id: 'text', label: 'Text', Icon: TypeIcon },
    { id: 'eraser', label: 'Eraser', Icon: Eraser },
  ];

  return (
    <div className="space-y-3">
      {role === 'host' ? (
        <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          {/* Drawing Tools */}
          <div className="flex flex-wrap items-center gap-1">
            {toolButtons.map(({ id, label, Icon }) => {
              const active = activeTool === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (textOverlay) commitTextOverlay();
                    setActiveTool(id);
                  }}
                  title={label}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B5FFF] text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Ink Colors & Width */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1">
              {colors.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setInkColor(c.hex)}
                  aria-label={c.label}
                  title={c.label}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    inkColor.toLowerCase() === c.hex.toLowerCase()
                      ? 'border-slate-900 scale-115 ring-2 ring-[#0B5FFF]/30'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
              {STROKE_WIDTHS.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  onClick={() => setStrokeWidth(sw.value)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                    strokeWidth === sw.value
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sw.label}
                </button>
              ))}
            </div>

            <select
              value={backgroundStyle}
              onChange={(e) => {
                setBackgroundStyle(e.target.value as CanvasBackgroundStyle);
                scheduleSync();
              }}
              aria-label="Canvas background pattern"
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              {BACKGROUNDS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          {/* Undo / Clear / Download / Sync Status */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo last stroke"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={elements.length === 0}
              onClick={handleClear}
              title="Clear canvas"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:text-red-700 hover:border-red-200 disabled:opacity-40 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              title="Download PNG"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => void persistBoardNow()}
              className="px-2.5 py-1.5 text-xs font-medium text-[#0B5FFF] bg-white border border-[#0B5FFF]/30 rounded-lg hover:bg-blue-50 whitespace-nowrap tabular-nums"
            >
              {syncStatus === 'syncing'
                ? 'Syncing...'
                : syncStatus === 'saved'
                ? 'Synced Live'
                : 'Sync Now'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Live Presenter Canvas · View Only</span>
          <span className="font-mono tabular-nums">{elements.length} objects</span>
        </div>
      )}

      {syncError && (
        <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {syncError}
        </div>
      )}

      {/* 16:9 Konva Drawing Surface */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white select-none ${
          role === 'host'
            ? activeTool === 'text'
              ? 'cursor-text'
              : activeTool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair touch-none'
            : ''
        }`}
      >
        <div ref={stageHostRef} className="w-full" />

        {role === 'attendee' && elements.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-6 text-center">
            <p className="text-xs text-slate-500 bg-white/90 px-4 py-2 rounded-lg border border-slate-200">
              Your facilitator hasn&apos;t sketched on this canvas yet—strokes appear here live.
            </p>
          </div>
        )}

        {role === 'host' && textOverlay && (
          <div
            className="absolute z-20"
            style={{
              left: `${(textOverlay.x / LOGICAL_WIDTH) * 100}%`,
              top: `${(textOverlay.y / LOGICAL_HEIGHT) * 100}%`,
              transform: 'translate(-4px, -50%)',
            }}
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <input
              ref={textInputRef}
              type="text"
              value={textOverlay.value}
              onChange={(ev) =>
                setTextOverlay((prev) => (prev ? { ...prev, value: ev.target.value } : null))
              }
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault();
                  commitTextOverlay();
                } else if (ev.key === 'Escape') {
                  setTextOverlay(null);
                }
              }}
              onBlur={commitTextOverlay}
              placeholder="Type text & press Enter..."
              className="px-2.5 py-1 text-sm font-semibold bg-white border border-[#0B5FFF] rounded-md shadow-sm focus:outline-none min-w-[180px]"
              style={{ color: inkColor }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
