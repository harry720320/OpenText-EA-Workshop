import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  EyeOff,
  FileText,
  GripVertical,
  KeyRound,
  Lock,
  MessageSquare,
  Palette,
  Plus,
  Presentation,
  Share2,
  Sparkles,
  Trash2,
  Variable,
  X,
} from 'lucide-react';
import {
  claimTemplateShareCode,
  createWorkshopTemplate,
  deleteTemplateExercise,
  deleteWorkshopTemplate,
  getTemplateExercises,
  listAccessibleTemplates,
  persistTemplateExercisesOrder,
  saveTemplateExercise,
  updateWorkshopTemplateMeta,
} from '../lib/firestoreService';
import { groupParsedSlidesIntoExercises, parsedSlidesToStages } from '../lib/pptxUtils';
import {
  createDefaultStage,
  DEFAULT_WORKSHOP_THEME,
  generateId,
  STAGE_TYPE_CATALOG,
  STAGE_TYPE_LABEL,
} from '../lib/templateUtils';
import type {
  ExerciseStage,
  StageType,
  TemplateExercise,
  TemplateVariable,
  UserAccount,
  WorkshopStyleTheme,
  WorkshopTemplate,
} from '../types/workshop';
import {
  EXECUTIVE_AI_ALIGNMENT_BLUEPRINT,
  EXECUTIVE_AI_SAMPLE_TITLE,
} from '../data/sampleWorkshops';
import { MarkdownImportModal, type ParsedMarkdownResult } from './MarkdownImportModal';
import { PptxImportModal, type PptxImportConfirmPayload } from './PptxImportModal';
import { ShareTemplateDrawer } from './ShareTemplateDrawer';
import { TemplatePageInspector } from './TemplatePageInspector';
import { ThemeDrawerModal } from './ThemeDrawerModal';
import { WorkshopCoDesignerModal } from './WorkshopCoDesignerModal';

interface TemplateStudioViewProps {
  userAccount: UserAccount;
  onLaunchInstanceFromTemplate: (template: WorkshopTemplate, exercises: TemplateExercise[]) => void;
}

interface FlatPageEntry {
  exerciseIndex: number;
  stageIndex: number;
  exercise: TemplateExercise;
  stage: ExerciseStage;
  globalIndex: number;
}

export function TemplateStudioView({
  userAccount,
  onLaunchInstanceFromTemplate,
}: TemplateStudioViewProps) {
  const [templates, setTemplates] = useState<WorkshopTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState<WorkshopTemplate | null>(null);
  const [exercises, setExercises] = useState<TemplateExercise[]>([]);
  const [loadingExercises, setLoadingExercises] = useState(false);

  const [selectedPageKey, setSelectedPageKey] = useState<string | null>(null);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [draggedPage, setDraggedPage] = useState<{ exerciseId: string; stageId: string } | null>(null);
  const [dragOverStageId, setDragOverStageId] = useState<string | null>(null);

  const [showImportModal, setShowImportModal] = useState<'workshop' | 'exercise' | null>(null);
  const [showPptxModal, setShowPptxModal] = useState<'new' | 'append' | null>(null);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showPagePicker, setShowPagePicker] = useState<{
    afterExerciseId?: string;
    afterStageIndex?: number;
  } | null>(null);

  const [showCoDesigner, setShowCoDesigner] = useState(false);
  const [showShareDrawer, setShowShareDrawer] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [installingSample, setInstallingSample] = useState(false);
  const [sampleCoverError, setSampleCoverError] = useState(false);

  const [showSaveAsModal, setShowSaveAsModal] = useState(false);
  const [saveAsTitle, setSaveAsTitle] = useState('');
  const [saveAsDescription, setSaveAsDescription] = useState('');
  const [saveAsCatalogVisible, setSaveAsCatalogVisible] = useState(true);
  const [savingAsNew, setSavingAsNew] = useState(false);

  const [deleteModalState, setDeleteModalState] = useState<{
    templateId: string;
    title: string;
    exerciseCount: number;
    step: 1 | 2;
    acknowledged: boolean;
  } | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState(false);

  const isGlobalEditor = userAccount.role === 'admin' || userAccount.role === 'editor';

  const flatPages = useMemo<FlatPageEntry[]>(() => {
    const list: FlatPageEntry[] = [];
    exercises.forEach((ex, exIdx) => {
      (ex.stages || []).forEach((st, stIdx) => {
        list.push({
          exerciseIndex: exIdx,
          stageIndex: stIdx,
          exercise: ex,
          stage: st,
          globalIndex: list.length,
        });
      });
    });
    return list;
  }, [exercises]);

  const activeEntry = useMemo(() => {
    if (flatPages.length === 0) return null;
    if (selectedPageKey) {
      const found = flatPages.find((p) => `${p.exercise.id}:${p.stage.id}` === selectedPageKey);
      if (found) return found;
    }
    return flatPages[0];
  }, [flatPages, selectedPageKey]);

  const upgradeExistingExecutiveSampleIfNeeded = async (
    list: WorkshopTemplate[]
  ): Promise<WorkshopTemplate[]> => {
    const sampleTpl = list.find(
      (t) =>
        t.title === EXECUTIVE_AI_SAMPLE_TITLE &&
        !t.description.includes('Drawing Canvas') &&
        (userAccount.role === 'admin' ||
          (isGlobalEditor && t.ownerId === userAccount.uid) ||
          t.writeUserIds.includes(userAccount.uid))
    );
    if (!sampleTpl) return list;

    try {
      const exList = await getTemplateExercises(sampleTpl.id);
      const alreadyHasCanvas = exList.some((ex) =>
        (ex.stages || []).some((st) => st.stageType === 'drawing_canvas')
      );
      const canvasBlueprintEx = EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.exercises[2];
      const canvasStage = canvasBlueprintEx?.stages?.find(
        (st) => st.stageType === 'drawing_canvas'
      );
      if (!alreadyHasCanvas && canvasStage) {
        const targetEx =
          exList.find((ex) => (ex.stages || []).some((st) => st.stageType === 'qa_queue')) ||
          exList[2] ||
          exList[0];
        if (targetEx) {
          await saveTemplateExercise({
            templateId: sampleTpl.id,
            exerciseId: targetEx.id,
            data: {
              order: targetEx.order,
              title: targetEx.title,
              purpose: targetEx.purpose,
              durationMinutes: (targetEx.durationMinutes || 25) + (canvasStage.durationMinutes || 6),
              primaryOutcome: targetEx.primaryOutcome,
              outOfScopeItems: targetEx.outOfScopeItems,
              workingCanvasTemplate: targetEx.workingCanvasTemplate,
              stages: [...(targetEx.stages || []), { ...canvasStage }],
              styleOverride: targetEx.styleOverride ?? null,
            },
          });
        }
      }
      await updateWorkshopTemplateMeta({
        templateId: sampleTpl.id,
        title: sampleTpl.title,
        description: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.description,
        variables: sampleTpl.variables,
        exerciseCount: exList.length,
        styleTheme: sampleTpl.styleTheme,
      });
      setStatusMessage(
        `Added the Drawing Canvas page ("Live AI Operating Model Sketch") to "${EXECUTIVE_AI_SAMPLE_TITLE}".`
      );
      return list.map((t) =>
        t.id === sampleTpl.id
          ? { ...t, description: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.description }
          : t
      );
    } catch {
      return list;
    }
  };

  const loadTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin');
      const upgradedList = await upgradeExistingExecutiveSampleIfNeeded(list);
      setTemplates(upgradedList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workshop templates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTemplates();
  }, [userAccount.uid, userAccount.role]);

  const openTemplate = async (tpl: WorkshopTemplate) => {
    setSelectedTemplate(tpl);
    setLoadingExercises(true);
    setEditingSectionId(null);
    setSelectedPageKey(null);
    setError(null);
    try {
      const exList = await getTemplateExercises(tpl.id);
      setExercises(exList);
      if (exList[0]?.stages?.[0]) {
        setSelectedPageKey(`${exList[0].id}:${exList[0].stages[0].id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load template exercises.');
    } finally {
      setLoadingExercises(false);
    }
  };

  const canEditSelected = Boolean(
    selectedTemplate &&
      (userAccount.role === 'admin' ||
        (isGlobalEditor && selectedTemplate.ownerId === userAccount.uid) ||
        selectedTemplate.writeUserIds.includes(userAccount.uid))
  );

  const handleCreateBlankTemplate = async () => {
    if (!isGlobalEditor) return;
    setError(null);
    try {
      const introSlide = createDefaultStage('presentation_slide', 'Executive Framing');
      introSlide.prompt = 'Pre-Work Hypothesis for {{customer_name}}';
      introSlide.description = '{{prework_hypothesis}}';
      introSlide.facilitatorView = {
        notes: 'Introduce workshop goals and frame customer context.',
        layoutHint: 'bullets',
        bullets: ['Confirm executive objectives', 'Align on architecture scope'],
        privateCue: 'Keep opener to 5 minutes.',
      };

      const priorityPoll = createDefaultStage('poll', 'Priority Vote');
      priorityPoll.prompt = 'Which business outcome matters most for {{customer_name}} in the next 12 months?';
      priorityPoll.options = [
        'Accelerate customer responsiveness',
        'Automate knowledge workflows',
        'Strengthen compliance and trust',
      ];

      const tplId = await createWorkshopTemplate({
        ownerId: userAccount.uid,
        ownerName: userAccount.displayName,
        title: 'New Customer Workshop Template',
        description: 'Reusable OpenText Enterprise Architect workshop blueprint.',
        catalogVisible: true,
        styleTheme: DEFAULT_WORKSHOP_THEME,
        variables: [
          {
            key: 'customer_name',
            label: 'Customer Name',
            type: 'text',
            defaultValue: 'Acme Enterprise',
            placeholder: 'Enter customer organization name',
            required: true,
          },
          {
            key: 'prework_hypothesis',
            label: 'Customer Pre-Work Summary',
            type: 'textarea',
            defaultValue: 'Key business priorities and initial hypotheses collected prior to workshop.',
            placeholder: 'Paste customer pre-work findings or hypothesis',
            required: false,
          },
        ],
        exercises: [
          {
            order: 0,
            title: 'Section 1: Strategic Alignment',
            purpose: 'Align {{customer_name}} leadership on business outcomes.',
            durationMinutes: 25,
            primaryOutcome: 'Shared alignment statement for {{customer_name}}.',
            outOfScopeItems: ['Vendor pricing', 'Low-level infrastructure sizing'],
            workingCanvasTemplate:
              'For {{customer_name}}, our top priority is to [outcome] based on: {{prework_hypothesis}}',
            stages: [introSlide, priorityPoll],
          },
        ],
      });
      await loadTemplates();
      const fresh = (await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin')).find(
        (t) => t.id === tplId
      );
      if (fresh) await openTemplate(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create blank template.');
    }
  };

  const handleInstallExecutiveSample = async () => {
    if (!isGlobalEditor || installingSample) return;
    setInstallingSample(true);
    setError(null);
    try {
      const tplId = await createWorkshopTemplate({
        ownerId: userAccount.uid,
        ownerName: userAccount.displayName,
        title: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.title,
        description: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.description,
        catalogVisible: true,
        styleTheme: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.styleTheme || DEFAULT_WORKSHOP_THEME,
        variables: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.variables,
        exercises: EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.exercises,
      });
      await loadTemplates();
      const fresh = (await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin')).find(
        (t) => t.id === tplId
      );
      if (fresh) await openTemplate(fresh);
      setStatusMessage(`Added "${EXECUTIVE_AI_SAMPLE_TITLE}" to your Workshop Catalog.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to install sample workshop.');
    } finally {
      setInstallingSample(false);
    }
  };

  const handleImportPptxConfirm = async (payload: PptxImportConfirmPayload) => {
    if (payload.mode === 'new') {
      const groupedExercises = groupParsedSlidesIntoExercises(
        payload.selectedSlides,
        payload.typeOverrides,
        null
      );
      const tplId = await createWorkshopTemplate({
        ownerId: userAccount.uid,
        ownerName: userAccount.displayName,
        title: payload.templateTitle,
        description: payload.templateDescription,
        catalogVisible: true,
        styleTheme: payload.applyThemeToTemplate ? payload.parsedTheme : DEFAULT_WORKSHOP_THEME,
        variables: [
          {
            key: 'customer_name',
            label: 'Customer Name',
            type: 'text',
            defaultValue: 'Acme Enterprise',
            placeholder: 'Enter customer organization name',
            required: true,
          },
        ],
        exercises: groupedExercises,
      });
      await loadTemplates();
      const fresh = (await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin')).find(
        (t) => t.id === tplId
      );
      if (fresh) await openTemplate(fresh);
      setStatusMessage(
        `Imported ${payload.selectedSlides.length} PowerPoint slide(s) into new template "${payload.templateTitle}". You can now insert Q&A, Whiteboards, or reorder pages.`
      );
      return;
    }

    // Append mode into currently open template
    if (!selectedTemplate) return;
    const appendedStages = parsedSlidesToStages(payload.selectedSlides, payload.typeOverrides);
    const nextOrder = exercises.length;
    const newExId = await saveTemplateExercise({
      templateId: selectedTemplate.id,
      data: {
        order: nextOrder,
        title: `Imported Slides (${payload.selectedSlides.length})`,
        purpose: 'Imported PowerPoint slide section — reorder or convert any slide below.',
        durationMinutes: Math.max(
          5,
          appendedStages.reduce((acc, s) => acc + (s.durationMinutes || 5), 0)
        ),
        primaryOutcome: 'Presentation context and interactive follow-up.',
        outOfScopeItems: [],
        workingCanvasTemplate: '',
        stages: appendedStages,
      },
    });

    const refreshed = await getTemplateExercises(selectedTemplate.id);
    setExercises(refreshed);

    const nextTheme = payload.applyThemeToTemplate
      ? payload.parsedTheme
      : selectedTemplate.styleTheme;
    await updateWorkshopTemplateMeta({
      templateId: selectedTemplate.id,
      title: selectedTemplate.title,
      description: selectedTemplate.description,
      variables: selectedTemplate.variables,
      exerciseCount: refreshed.length,
      styleTheme: nextTheme,
    });
    setSelectedTemplate({
      ...selectedTemplate,
      exerciseCount: refreshed.length,
      styleTheme: nextTheme,
    });
    if (appendedStages[0]) {
      setSelectedPageKey(`${newExId}:${appendedStages[0].id}`);
    }
    setStatusMessage(
      `Appended ${appendedStages.length} PowerPoint slide(s). Drag and drop any page in the storyboard to reorder.`
    );
  };

  const handleImportMarkdown = async (
    result: ParsedMarkdownResult,
    importMode: 'workshop' | 'exercise'
  ) => {
    if (selectedTemplate && showImportModal === 'exercise') {
      const mergedVars = [...selectedTemplate.variables];
      for (const v of result.variables) {
        if (!mergedVars.some((existing) => existing.key === v.key)) {
          mergedVars.push(v);
        }
      }
      const nextOrder = exercises.length;
      for (let i = 0; i < result.exercises.length; i += 1) {
        const ex = result.exercises[i];
        await saveTemplateExercise({
          templateId: selectedTemplate.id,
          data: { ...ex, order: nextOrder + i },
        });
      }
      const refreshedEx = await getTemplateExercises(selectedTemplate.id);
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: mergedVars,
        exerciseCount: refreshedEx.length,
      });
      setExercises(refreshedEx);
      setSelectedTemplate({
        ...selectedTemplate,
        variables: mergedVars,
        exerciseCount: refreshedEx.length,
      });
      setStatusMessage(`Imported ${result.exercises.length} section(s) into this template.`);
      return;
    }

    const tplId = await createWorkshopTemplate({
      ownerId: userAccount.uid,
      ownerName: userAccount.displayName,
      title: result.title,
      description: result.description,
      catalogVisible: true,
      styleTheme: DEFAULT_WORKSHOP_THEME,
      variables: result.variables,
      exercises: result.exercises,
    });
    await loadTemplates();
    const fresh = (await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin')).find(
      (t) => t.id === tplId
    );
    if (fresh) await openTemplate(fresh);
    setStatusMessage(
      importMode === 'exercise'
        ? 'Created template with AI-converted exercise.'
        : 'Created workshop template.'
    );
  };

  const handleApplyWholeTheme = async (
    theme: WorkshopStyleTheme,
    clearSectionOverrides: boolean
  ) => {
    if (!selectedTemplate || !canEditSelected) return;
    await updateWorkshopTemplateMeta({
      templateId: selectedTemplate.id,
      title: selectedTemplate.title,
      description: selectedTemplate.description,
      variables: selectedTemplate.variables,
      exerciseCount: exercises.length,
      styleTheme: theme,
    });
    setSelectedTemplate({ ...selectedTemplate, styleTheme: theme });
    setTemplates((prev) =>
      prev.map((t) => (t.id === selectedTemplate.id ? { ...t, styleTheme: theme } : t))
    );

    if (clearSectionOverrides && exercises.length > 0) {
      const cleared = exercises.map((ex) => ({
        ...ex,
        styleOverride: null,
        stages: (ex.stages || []).map((s) => ({ ...s, styleOverride: null })),
      }));
      setExercises(cleared);
      await persistTemplateExercisesOrder(selectedTemplate.id, cleared);
    }
    setStatusMessage(`Applied style theme "${theme.name}" across the entire template.`);
  };

  const handleApplyPartialTheme = async (
    theme: WorkshopStyleTheme,
    targetStageIds: Set<string>
  ) => {
    if (!selectedTemplate || !canEditSelected) return;
    const updated = exercises.map((ex) => ({
      ...ex,
      stages: (ex.stages || []).map((st) =>
        targetStageIds.has(st.id) ? { ...st, styleOverride: theme } : st
      ),
    }));
    setExercises(updated);
    await persistTemplateExercisesOrder(selectedTemplate.id, updated);
    setStatusMessage(
      `Applied "${theme.name}" to ${targetStageIds.size} selected page(s).`
    );
  };

  const handleClaimShareCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimCodeInput.trim()) return;
    setClaiming(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await claimTemplateShareCode(claimCodeInput.trim(), userAccount.uid);
      setClaimCodeInput('');
      await loadTemplates();
      setStatusMessage(
        `Access granted in ${res.mode === 'write' ? 'Read-Write' : 'Read-Only'} mode.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim share code.');
    } finally {
      setClaiming(false);
    }
  };

  const handleSaveTemplateMeta = async () => {
    if (!selectedTemplate || !canEditSelected) return;
    setSavingTemplate(true);
    setError(null);
    setStatusMessage(null);
    try {
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: selectedTemplate.variables,
        exerciseCount: exercises.length,
        styleTheme: selectedTemplate.styleTheme,
      });
      setTemplates((prev) =>
        prev.map((t) => (t.id === selectedTemplate.id ? selectedTemplate : t))
      );
      setStatusMessage('Template details, theme, and variables saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleAddBlankSection = async () => {
    if (!selectedTemplate || !canEditSelected) return;
    try {
      const defaultPage = createDefaultStage('qa_queue', 'Live Q&A & Discussion');
      const newExId = await saveTemplateExercise({
        templateId: selectedTemplate.id,
        data: {
          order: exercises.length,
          title: `Section ${exercises.length + 1}: New Workshop Block`,
          purpose: 'Facilitate alignment for {{customer_name}}.',
          durationMinutes: 15,
          primaryOutcome: 'Captured attendee input and summary decision.',
          outOfScopeItems: [],
          workingCanvasTemplate: '',
          stages: [defaultPage],
        },
      });
      const updatedEx = await getTemplateExercises(selectedTemplate.id);
      setExercises(updatedEx);
      setSelectedPageKey(`${newExId}:${defaultPage.id}`);
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: selectedTemplate.variables,
        exerciseCount: updatedEx.length,
      });
      setStatusMessage('Added new workshop section.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add section.');
    }
  };

  const handleInsertPage = async (stageType: StageType) => {
    if (!selectedTemplate || !canEditSelected) return;
    const newStage = createDefaultStage(stageType);
    setShowPagePicker(null);

    if (exercises.length === 0) {
      const newExId = await saveTemplateExercise({
        templateId: selectedTemplate.id,
        data: {
          order: 0,
          title: 'Section 1: Workshop Flow',
          purpose: 'Interactive facilitation & presentation sequence.',
          durationMinutes: newStage.durationMinutes,
          primaryOutcome: 'Aligned stakeholder decisions.',
          outOfScopeItems: [],
          workingCanvasTemplate: '',
          stages: [newStage],
        },
      });
      const updated = await getTemplateExercises(selectedTemplate.id);
      setExercises(updated);
      setSelectedPageKey(`${newExId}:${newStage.id}`);
      return;
    }

    const targetExId = showPagePicker?.afterExerciseId || activeEntry?.exercise.id || exercises[exercises.length - 1].id;
    const targetIdx =
      showPagePicker?.afterStageIndex !== undefined
        ? showPagePicker.afterStageIndex + 1
        : activeEntry && activeEntry.exercise.id === targetExId
        ? activeEntry.stageIndex + 1
        : undefined;

    const updatedExercises = exercises.map((ex) => {
      if (ex.id !== targetExId) return ex;
      const nextStages = [...(ex.stages || [])];
      if (targetIdx !== undefined && targetIdx >= 0 && targetIdx <= nextStages.length) {
        nextStages.splice(targetIdx, 0, newStage);
      } else {
        nextStages.push(newStage);
      }
      return { ...ex, stages: nextStages };
    });

    setExercises(updatedExercises);
    setSelectedPageKey(`${targetExId}:${newStage.id}`);
    await persistTemplateExercisesOrder(selectedTemplate.id, updatedExercises);
    setStatusMessage(`Inserted "${STAGE_TYPE_LABEL[stageType]}" page.`);
  };

  const handleSaveExercise = async (ex: TemplateExercise) => {
    if (!selectedTemplate || !canEditSelected) return;
    setError(null);
    try {
      await saveTemplateExercise({
        templateId: selectedTemplate.id,
        exerciseId: ex.id,
        data: {
          order: ex.order,
          title: ex.title,
          purpose: ex.purpose,
          durationMinutes: ex.durationMinutes,
          primaryOutcome: ex.primaryOutcome,
          outOfScopeItems: ex.outOfScopeItems,
          workingCanvasTemplate: ex.workingCanvasTemplate,
          stages: ex.stages,
          styleOverride: ex.styleOverride,
        },
      });
      setEditingSectionId(null);
      setStatusMessage(`Saved changes to "${ex.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save section.');
    }
  };

  const handleDeleteExercise = async (exerciseId: string) => {
    if (!selectedTemplate || !canEditSelected) return;
    try {
      await deleteTemplateExercise(selectedTemplate.id, exerciseId);
      const next = exercises.filter((e) => e.id !== exerciseId);
      setExercises(next);
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: selectedTemplate.variables,
        exerciseCount: next.length,
      });
      setStatusMessage('Removed section from template.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete section.');
    }
  };

  const reorderPagesAcrossTemplate = async (
    source: { exerciseId: string; stageId: string },
    target: { exerciseId: string; stageId: string }
  ) => {
    if (!selectedTemplate || !canEditSelected) return;
    if (source.exerciseId === target.exerciseId && source.stageId === target.stageId) return;

    const cloned = exercises.map((ex) => ({
      ...ex,
      stages: [...(ex.stages || [])],
    }));

    const srcEx = cloned.find((ex) => ex.id === source.exerciseId);
    const tgtEx = cloned.find((ex) => ex.id === target.exerciseId);
    if (!srcEx || !tgtEx) return;

    const srcIdx = srcEx.stages.findIndex((s) => s.id === source.stageId);
    const tgtIdx = tgtEx.stages.findIndex((s) => s.id === target.stageId);
    if (srcIdx === -1 || tgtIdx === -1) return;

    const [moved] = srcEx.stages.splice(srcIdx, 1);
    const insertIdx = tgtEx.stages.findIndex((s) => s.id === target.stageId);
    tgtEx.stages.splice(insertIdx >= 0 ? insertIdx : tgtEx.stages.length, 0, moved);

    setExercises(cloned);
    setSelectedPageKey(`${tgtEx.id}:${moved.id}`);
    try {
      await persistTemplateExercisesOrder(selectedTemplate.id, cloned);
      setStatusMessage(`Moved "${moved.title}" in workshop sequence.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save page order.');
    }
  };

  const movePageStep = async (entry: FlatPageEntry, direction: -1 | 1) => {
    const neighbor = flatPages[entry.globalIndex + direction];
    if (!neighbor || !selectedTemplate || !canEditSelected) return;

    const cloned = exercises.map((ex) => ({
      ...ex,
      stages: [...(ex.stages || [])],
    }));
    const srcEx = cloned[entry.exerciseIndex];
    const tgtEx = cloned[neighbor.exerciseIndex];
    if (!srcEx || !tgtEx) return;

    if (entry.exerciseIndex === neighbor.exerciseIndex) {
      const [moved] = srcEx.stages.splice(entry.stageIndex, 1);
      srcEx.stages.splice(neighbor.stageIndex, 0, moved);
      setSelectedPageKey(`${srcEx.id}:${moved.id}`);
    } else {
      const [moved] = srcEx.stages.splice(entry.stageIndex, 1);
      if (direction === 1) tgtEx.stages.unshift(moved);
      else tgtEx.stages.push(moved);
      setSelectedPageKey(`${tgtEx.id}:${moved.id}`);
    }

    setExercises(cloned);
    try {
      await persistTemplateExercisesOrder(selectedTemplate.id, cloned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reordered sequence.');
    }
  };

  const handleDeleteTemplate = async (templateId: string, title: string) => {
    setDeletingTemplate(true);
    setError(null);
    try {
      await deleteWorkshopTemplate(templateId);
      setDeleteModalState(null);
      setSelectedTemplate(null);
      await loadTemplates();
      setStatusMessage(`Deleted template "${title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete template.');
    } finally {
      setDeletingTemplate(false);
    }
  };

  const openSaveAsModal = () => {
    if (!selectedTemplate || !isGlobalEditor) return;
    setSaveAsTitle(`${selectedTemplate.title} (Copy)`.slice(0, 180));
    setSaveAsDescription(selectedTemplate.description || '');
    setSaveAsCatalogVisible(selectedTemplate.catalogVisible);
    setShowSaveAsModal(true);
  };

  const handleSaveAsNewTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate || !isGlobalEditor || !saveAsTitle.trim()) return;
    setSavingAsNew(true);
    setError(null);
    setStatusMessage(null);
    try {
      const nextTitle = saveAsTitle.trim().slice(0, 180);
      const tplId = await createWorkshopTemplate({
        ownerId: userAccount.uid,
        ownerName: userAccount.displayName,
        title: nextTitle,
        description: saveAsDescription.trim().slice(0, 1200),
        catalogVisible: saveAsCatalogVisible,
        styleTheme: selectedTemplate.styleTheme || null,
        variables: selectedTemplate.variables,
        exercises: exercises.map((ex, idx) => ({
          order: idx,
          title: ex.title,
          purpose: ex.purpose,
          durationMinutes: ex.durationMinutes,
          primaryOutcome: ex.primaryOutcome,
          outOfScopeItems: ex.outOfScopeItems,
          workingCanvasTemplate: ex.workingCanvasTemplate,
          styleOverride: ex.styleOverride || null,
          stages: (ex.stages || []).map((st) => ({
            ...st,
            id: generateId('stg'),
          })),
        })),
      });
      setShowSaveAsModal(false);
      await loadTemplates();
      const fresh = (await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin')).find(
        (t) => t.id === tplId
      );
      if (fresh) await openTemplate(fresh);
      setStatusMessage(`Saved as new template "${nextTitle}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save as new template.');
    } finally {
      setSavingAsNew(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Template Detail, Master Storyboard & Dual-View Page Editor
  // ---------------------------------------------------------------------------
  if (selectedTemplate) {
    const isOwner = selectedTemplate.ownerId === userAccount.uid || userAccount.role === 'admin';
    const activeTheme = selectedTemplate.styleTheme || DEFAULT_WORKSHOP_THEME;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedTemplate(null);
              setStatusMessage(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Template Catalog
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canEditSelected && (
              <button
                type="button"
                onClick={() => setShowThemeModal(true)}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <span
                  className="w-3 h-3 rounded-full border border-slate-300"
                  style={{ backgroundColor: activeTheme.primaryColor }}
                />
                <span>Theme: {activeTheme.name.slice(0, 18)}</span>
              </button>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={() => setShowShareDrawer(true)}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            )}

            {canEditSelected && (
              <button
                type="button"
                disabled={savingTemplate}
                onClick={handleSaveTemplateMeta}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5 text-[#0B5FFF]" />
                {savingTemplate ? 'Saving...' : 'Save Template'}
              </button>
            )}

            {isGlobalEditor && (
              <button
                type="button"
                disabled={loadingExercises}
                onClick={openSaveAsModal}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                Save as New
              </button>
            )}

            <button
              type="button"
              disabled={loadingExercises}
              onClick={() => onLaunchInstanceFromTemplate(selectedTemplate, exercises)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors whitespace-nowrap"
            >
              <span>Run With Customer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {!canEditSelected && (
          <div className="p-3.5 rounded-lg border border-slate-200 bg-white flex items-center gap-2 text-xs text-slate-600">
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              You are viewing this Workshop Template in <strong>Read-Only</strong> mode. Click{' '}
              <strong>Run With Customer</strong> to customize variables for your customer Workshop Instance.
            </span>
          </div>
        )}

        {statusMessage && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
            {statusMessage}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Template Header Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>
              Owner: <strong className="text-slate-800">{selectedTemplate.ownerName}</strong>
              <span className="mx-2">·</span>
              {selectedTemplate.catalogVisible ? 'Catalog Visible' : 'Restricted Sharing'}
              <span className="mx-2">·</span>
              {exercises.length} Section{exercises.length === 1 ? '' : 's'}
              <span className="mx-2">·</span>
              {flatPages.length} Workshop Page{flatPages.length === 1 ? '' : 's'}
            </span>
            {isOwner && (
              <button
                type="button"
                onClick={() =>
                  setDeleteModalState({
                    templateId: selectedTemplate.id,
                    title: selectedTemplate.title,
                    exerciseCount: exercises.length,
                    step: 1,
                    acknowledged: false,
                  })
                }
                className="text-red-600 hover:text-red-700 font-medium inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Template
              </button>
            )}
          </div>

          {canEditSelected ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <input
                type="text"
                value={selectedTemplate.title}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, title: e.target.value })
                }
                className="w-full font-display text-lg font-bold text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#0B5FFF]"
              />
              <input
                type="text"
                value={selectedTemplate.description}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, description: e.target.value })
                }
                placeholder="Template overview..."
                className="w-full text-xs text-slate-700 bg-slate-50/70 border border-slate-200 rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#0B5FFF]"
              />
            </div>
          ) : (
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                {selectedTemplate.title}
              </h1>
              <p className="text-xs text-slate-600 mt-1">{selectedTemplate.description}</p>
            </div>
          )}
        </div>

        {/* Master Storyboard & Dual-View Page Editor */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Workshop Storyboard &amp; Page Sequence ({flatPages.length} Pages)
              </h2>
              <p className="text-xs text-slate-500">
                Drag and drop pages to reorder sequence across sections, or insert slides, Q&amp;A, whiteboards, and polls.
              </p>
            </div>
            {canEditSelected && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPptxModal('append')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Presentation className="w-3.5 h-3.5 text-[#0B5FFF]" />
                  Import &amp; Append PPTX
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal('exercise')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0B5FFF]" />
                  Import Markdown
                </button>
                <button
                  type="button"
                  onClick={handleAddBlankSection}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Section
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setShowPagePicker({
                      afterExerciseId: activeEntry?.exercise.id,
                      afterStageIndex: activeEntry?.stageIndex,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Insert Page
                </button>
              </div>
            )}
          </div>

          {loadingExercises ? (
            <div className="p-8 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
              Loading workshop pages...
            </div>
          ) : exercises.length === 0 ? (
            <div className="p-10 bg-white border border-slate-200 rounded-xl text-center space-y-3">
              <FileText className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No pages in this template yet</p>
              <p className="text-xs text-slate-500">
                Insert a presentation slide or interactive activity, or import slides from a PowerPoint (.pptx) deck.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 5 cols: Master Sequence List with Drag-and-Drop */}
              <div className="lg:col-span-5 space-y-3">
                {exercises.map((ex, exIdx) => {
                  const isSectionOpen = editingSectionId === ex.id;
                  return (
                    <div
                      key={ex.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            Section {exIdx + 1}
                          </span>
                          <h3 className="text-xs font-semibold text-slate-900 truncate">
                            {ex.title}
                          </h3>
                        </div>
                        {canEditSelected && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setShowPagePicker({
                                  afterExerciseId: ex.id,
                                  afterStageIndex: (ex.stages?.length || 1) - 1,
                                })
                              }
                              className="px-2 py-1 text-[11px] font-medium text-[#0B5FFF] hover:bg-blue-50 rounded"
                            >
                              + Page
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingSectionId(isSectionOpen ? null : ex.id)
                              }
                              className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 rounded"
                            >
                              {isSectionOpen ? 'Close' : 'Details'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExercise(ex.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              aria-label="Delete section"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isSectionOpen && canEditSelected && (
                        <div className="p-3.5 bg-slate-50/40 border-b border-slate-200 space-y-2.5 text-xs">
                          <input
                            type="text"
                            value={ex.title}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((it) =>
                                  it.id === ex.id ? { ...it, title: e.target.value } : it
                                )
                              )
                            }
                            placeholder="Section title..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                          />
                          <textarea
                            rows={2}
                            value={ex.purpose}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((it) =>
                                  it.id === ex.id ? { ...it, purpose: e.target.value } : it
                                )
                              )
                            }
                            placeholder="Section purpose..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                          />
                          <textarea
                            rows={2}
                            value={ex.workingCanvasTemplate}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((it) =>
                                  it.id === ex.id
                                    ? { ...it, workingCanvasTemplate: e.target.value }
                                    : it
                                )
                              )
                            }
                            placeholder="Working Canvas template (optional)..."
                            className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleSaveExercise(ex)}
                              className="px-3 py-1 text-xs font-medium text-white bg-[#0B5FFF] rounded hover:bg-[#094CD1]"
                            >
                              Save Section Details
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="divide-y divide-slate-100">
                        {(ex.stages || []).length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400">
                            No pages in this section. Click + Page above to insert one.
                          </div>
                        ) : (
                          (ex.stages || []).map((st, stIdx) => {
                            const entry = flatPages.find(
                              (p) => p.exercise.id === ex.id && p.stage.id === st.id
                            );
                            const isSelected =
                              activeEntry?.exercise.id === ex.id &&
                              activeEntry?.stage.id === st.id;
                            const isDragTarget = dragOverStageId === st.id;

                            return (
                              <div
                                key={st.id}
                                draggable={canEditSelected}
                                onDragStart={() =>
                                  setDraggedPage({ exerciseId: ex.id, stageId: st.id })
                                }
                                onDragOver={(e) => {
                                  if (!canEditSelected) return;
                                  e.preventDefault();
                                  setDragOverStageId(st.id);
                                }}
                                onDragLeave={() => setDragOverStageId(null)}
                                onDrop={async (e) => {
                                  e.preventDefault();
                                  setDragOverStageId(null);
                                  if (draggedPage) {
                                    await reorderPagesAcrossTemplate(draggedPage, {
                                      exerciseId: ex.id,
                                      stageId: st.id,
                                    });
                                    setDraggedPage(null);
                                  }
                                }}
                                onClick={() => setSelectedPageKey(`${ex.id}:${st.id}`)}
                                className={`px-3 py-2.5 flex items-center gap-2.5 cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-blue-50/70'
                                    : isDragTarget
                                    ? 'bg-amber-50'
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                {canEditSelected && (
                                  <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab" />
                                )}
                                <span className="text-[11px] font-mono text-slate-400 w-5 shrink-0 tabular-nums">
                                  {(entry?.globalIndex ?? stIdx) + 1}.
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`text-xs font-medium truncate ${
                                        isSelected ? 'text-[#0B5FFF]' : 'text-slate-900'
                                      }`}
                                    >
                                      {st.title}
                                    </span>
                                    {st.audienceView?.mode === 'hidden_focus' && (
                                      <span title="Audience View Hidden (Focus Screen)">
                                        <EyeOff className="w-3 h-3 text-slate-400 shrink-0" />
                                      </span>
                                    )}
                                    {st.styleOverride && (
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: st.styleOverride.primaryColor }}
                                        title={`Custom style: ${st.styleOverride.name}`}
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                    <span>{STAGE_TYPE_LABEL[st.stageType] || st.stageType}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{st.durationMinutes}m</span>
                                  </div>
                                </div>

                                {canEditSelected && entry && (
                                  <div
                                    className="flex items-center gap-0.5 shrink-0"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      disabled={entry.globalIndex === 0}
                                      onClick={() => void movePageStep(entry, -1)}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                      aria-label="Move page up"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={entry.globalIndex === flatPages.length - 1}
                                      onClick={() => void movePageStep(entry, 1)}
                                      className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                                      aria-label="Move page down"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right 7 cols: Dual-View Page Inspector */}
              <div className="lg:col-span-7 lg:sticky lg:top-20">
                {activeEntry ? (
                  <TemplatePageInspector
                    stage={activeEntry.stage}
                    sectionTitle={`Section ${activeEntry.exerciseIndex + 1}: ${activeEntry.exercise.title}`}
                    templateTheme={selectedTemplate.styleTheme}
                    canEdit={canEditSelected}
                    onChange={(updatedStage) => {
                      setExercises((prev) =>
                        prev.map((ex) =>
                          ex.id === activeEntry.exercise.id
                            ? {
                                ...ex,
                                stages: ex.stages.map((s) =>
                                  s.id === updatedStage.id ? updatedStage : s
                                ),
                              }
                            : ex
                        )
                      );
                    }}
                    onRequestSave={() => void handleSaveExercise(activeEntry.exercise)}
                    onDelete={async () => {
                      if (!canEditSelected) return;
                      const updated = exercises.map((ex) =>
                        ex.id === activeEntry.exercise.id
                          ? {
                              ...ex,
                              stages: ex.stages.filter((s) => s.id !== activeEntry.stage.id),
                            }
                          : ex
                      );
                      setExercises(updated);
                      setSelectedPageKey(null);
                      await persistTemplateExercisesOrder(selectedTemplate.id, updated);
                      setStatusMessage(`Deleted page "${activeEntry.stage.title}".`);
                    }}
                  />
                ) : (
                  <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                    Select any page on the left or click <strong>Insert Page</strong> to edit Facilitator &amp; Audience Views.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Template Variables Section */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Variable className="w-4 h-4 text-[#0B5FFF]" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Customizable Template Variables
              </h2>
            </div>
            {canEditSelected && (
              <button
                type="button"
                onClick={() =>
                  setSelectedTemplate({
                    ...selectedTemplate,
                    variables: [
                      ...selectedTemplate.variables,
                      {
                        key: `custom_var_${selectedTemplate.variables.length + 1}`,
                        label: 'New Parameter',
                        type: 'text',
                        defaultValue: '',
                        placeholder: 'Enter value...',
                        required: false,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B5FFF] bg-[#0B5FFF]/5 border border-[#0B5FFF]/20 rounded-lg hover:bg-[#0B5FFF]/10 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Variable
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Reference any variable using <code className="font-mono text-[#0B5FFF]">{'{{key}}'}</code>{' '}
            inside slide titles, prompts, or working canvases. Architects fill these in per customer.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {selectedTemplate.variables.map((v, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2"
              >
                {canEditSelected ? (
                  <>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={v.label}
                        onChange={(e) => {
                          const next = [...selectedTemplate.variables];
                          next[idx] = { ...v, label: e.target.value };
                          setSelectedTemplate({ ...selectedTemplate, variables: next });
                        }}
                        placeholder="Label"
                        className="flex-1 text-xs font-medium bg-white border border-slate-200 rounded px-2.5 py-1.5"
                      />
                      <input
                        type="text"
                        value={v.key}
                        onChange={(e) => {
                          const next = [...selectedTemplate.variables];
                          next[idx] = {
                            ...v,
                            key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                          };
                          setSelectedTemplate({ ...selectedTemplate, variables: next });
                        }}
                        placeholder="key"
                        className="w-36 font-mono text-xs text-[#0B5FFF] bg-white border border-slate-200 rounded px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = selectedTemplate.variables.filter((_, i) => i !== idx);
                          setSelectedTemplate({ ...selectedTemplate, variables: next });
                        }}
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Remove variable"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={v.type}
                        onChange={(e) => {
                          const next = [...selectedTemplate.variables];
                          next[idx] = { ...v, type: e.target.value as TemplateVariable['type'] };
                          setSelectedTemplate({ ...selectedTemplate, variables: next });
                        }}
                        className="text-xs bg-white border border-slate-200 rounded px-2 py-1.5"
                      >
                        <option value="text">Short Text</option>
                        <option value="textarea">Long Text / Pre-Work</option>
                        <option value="list">List / Themes</option>
                        <option value="date">Date</option>
                      </select>
                      <input
                        type="text"
                        value={v.defaultValue}
                        onChange={(e) => {
                          const next = [...selectedTemplate.variables];
                          next[idx] = { ...v, defaultValue: e.target.value };
                          setSelectedTemplate({ ...selectedTemplate, variables: next });
                        }}
                        placeholder="Default value..."
                        className="flex-1 text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">{v.label}</span>
                      <span className="font-mono text-[#0B5FFF]">{`{{${v.key}}}`}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Default: {v.defaultValue || '—'}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Categorized 13-Format Insert Page Modal */}
        {showPagePicker && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Insert Workshop Page
                  </h2>
                  <p className="text-xs text-slate-500">
                    Choose any presentation, collaborative board, or structured voting activity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPagePicker(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STAGE_TYPE_CATALOG.map((meta) => (
                  <button
                    key={meta.value}
                    type="button"
                    onClick={() => void handleInsertPage(meta.value)}
                    className="p-3.5 rounded-xl border border-slate-200 hover:border-[#0B5FFF] hover:bg-blue-50/30 text-left transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {meta.label}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0">
                        {meta.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {meta.description}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {showThemeModal && (
          <ThemeDrawerModal
            currentTheme={selectedTemplate.styleTheme}
            exercises={exercises}
            onClose={() => setShowThemeModal(false)}
            onApplyWholeTemplate={handleApplyWholeTheme}
            onApplyToSelectedTargets={handleApplyPartialTheme}
          />
        )}

        {showPptxModal && (
          <PptxImportModal
            mode={showPptxModal}
            existingTemplateTitle={selectedTemplate.title}
            onClose={() => setShowPptxModal(null)}
            onConfirm={handleImportPptxConfirm}
          />
        )}

        {showImportModal && (
          <MarkdownImportModal
            defaultMode={showImportModal}
            allowModeSwitch={false}
            onClose={() => setShowImportModal(null)}
            onConfirmImport={handleImportMarkdown}
          />
        )}

        {showShareDrawer && (
          <ShareTemplateDrawer
            template={selectedTemplate}
            currentUid={userAccount.uid}
            onClose={() => setShowShareDrawer(false)}
            onUpdated={(updated) => {
              setSelectedTemplate(updated);
              setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            }}
          />
        )}

        {showSaveAsModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveAsNewTemplate}
              className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-xl"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Save as New Template
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates an independent copy with all theme styling, variables, and {exercises.length} section(s).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSaveAsModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Template Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={saveAsTitle}
                    onChange={(e) => setSaveAsTitle(e.target.value)}
                    placeholder="Enter new template title..."
                    className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1200}
                    value={saveAsDescription}
                    onChange={(e) => setSaveAsDescription(e.target.value)}
                    placeholder="Template overview..."
                    className="w-full px-3.5 py-2 text-sm text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                  />
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveAsCatalogVisible}
                    onChange={(e) => setSaveAsCatalogVisible(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-xs text-slate-700 leading-relaxed">
                    <strong className="text-slate-900">Publish to Team Catalog</strong> — allow other
                    verified architects to view in Read-Only mode and launch customer workshops.
                  </span>
                </label>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowSaveAsModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAsNew || !saveAsTitle.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-60"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {savingAsNew ? 'Creating Copy...' : 'Save as New Template'}
                </button>
              </div>
            </form>
          </div>
        )}

        {deleteModalState && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    {deleteModalState.step === 1
                      ? 'Delete Workshop Template?'
                      : 'Final Confirmation Required'}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={deletingTemplate}
                  onClick={() => setDeleteModalState(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs text-slate-600 leading-relaxed">
                {deleteModalState.step === 1 ? (
                  <>
                    <p>
                      You are about to delete{' '}
                      <strong className="text-slate-900">{deleteModalState.title}</strong> along with
                      its <strong className="text-slate-900">{deleteModalState.exerciseCount}</strong>{' '}
                      section(s).
                    </p>
                    <p className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                      Existing customer Workshop Instances already launched from this template will
                      remain intact, but this master blueprint will be removed from the catalog.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-800 space-y-1">
                      <p className="font-semibold">This action cannot be undone.</p>
                      <p>
                        Template <span className="font-semibold">{deleteModalState.title}</span> and
                        all {deleteModalState.exerciseCount} section(s) will be permanently deleted.
                      </p>
                    </div>
                    <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deleteModalState.acknowledged}
                        onChange={(e) =>
                          setDeleteModalState({
                            ...deleteModalState,
                            acknowledged: e.target.checked,
                          })
                        }
                        className="mt-0.5"
                      />
                      <span className="text-slate-700 font-medium">
                        Yes, permanently delete this workshop template and all its pages.
                      </span>
                    </label>
                  </>
                )}
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={deletingTemplate}
                  onClick={() => setDeleteModalState(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                {deleteModalState.step === 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteModalState({
                        ...deleteModalState,
                        step: 2,
                      })
                    }
                    className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                  >
                    Continue to Final Confirmation
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={deletingTemplate || !deleteModalState.acknowledged}
                    onClick={() =>
                      handleDeleteTemplate(deleteModalState.templateId, deleteModalState.title)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingTemplate ? 'Deleting...' : 'Permanently Delete Template'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Template Catalog List View
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Workshop Template Catalog
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {isGlobalEditor
              ? 'Design interactive workshops from PowerPoint decks, AI chat, or Markdown, and launch customer sessions.'
              : 'Browse workshop templates and click Run With Customer to launch your own Workshop Instance.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isGlobalEditor && (
            <>
              <button
                type="button"
                onClick={() => setShowCoDesigner(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Co-Design via AI Chat
              </button>
              <button
                type="button"
                onClick={() => setShowPptxModal('new')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5 text-[#0B5FFF]" />
                Import PowerPoint (.pptx)
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal('workshop')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0B5FFF]" />
                Import Markdown
              </button>
              <button
                type="button"
                onClick={handleCreateBlankTemplate}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Blank Template
              </button>
            </>
          )}
        </div>
      </div>

      {/* Share Code Claim Bar */}
      <form
        onSubmit={handleClaimShareCode}
        className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <KeyRound className="w-4 h-4 text-[#0B5FFF] shrink-0" />
          <span>Have a template share code from a colleague? Claim Read-Only or Read-Write access:</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={claimCodeInput}
            onChange={(e) => setClaimCodeInput(e.target.value)}
            placeholder="Paste share code..."
            className="px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] w-48"
          />
          <button
            type="submit"
            disabled={claiming || !claimCodeInput.trim()}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            {claiming ? 'Claiming...' : 'Claim Access'}
          </button>
        </div>
      </form>

      {statusMessage && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800">
          {statusMessage}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Featured Executive Sample Showcase Banner */}
      {isGlobalEditor &&
        !loading &&
        !templates.some((t) => t.title === EXECUTIVE_AI_SAMPLE_TITLE) && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span className="font-semibold text-[#0B5FFF]">Featured v2 Blueprint</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">6 Sections · 17 Pages · 131 min</span>
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {EXECUTIVE_AI_SAMPLE_TITLE}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {EXECUTIVE_AI_ALIGNMENT_BLUEPRINT.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={installingSample}
                  onClick={handleInstallExecutiveSample}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {installingSample
                    ? 'Creating v2 Sample Workshop...'
                    : 'Install v2 Sample Workshop'}
                </button>
                <span className="text-xs text-slate-500">
                  All 14 page types: Slides, Agenda/Break, SVG Diagram, Drawing Canvas, Q&amp;A, Whiteboard, 2×2 Matrix, Action Register &amp; Consent Vote
                </span>
              </div>
            </div>
            <div className="lg:col-span-5 relative min-h-[160px] bg-gradient-to-br from-slate-100 to-blue-50 border-t lg:border-t-0 lg:border-l border-slate-200">
              {!sampleCoverError && (
                <img
                  src="/src/assets/images/workshop_executive_cover_1796511566255.jpg"
                  alt="Executive boardroom workshop environment"
                  referrerPolicy="no-referrer"
                  onError={() => setSampleCoverError(true)}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          </div>
        )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse space-y-3">
              <div className="h-4 w-32 bg-slate-100 rounded" />
              <div className="h-5 w-64 bg-slate-100 rounded" />
              <div className="h-10 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <FileText className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-900">No workshop templates available yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isGlobalEditor
              ? 'Import a PowerPoint (.pptx) deck, co-design with AI chat, or create a blank template to get started.'
              : 'Templates published by OpenText EA Editors or shared with you will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => {
            const accessLabel =
              userAccount.role === 'admin' || tpl.ownerId === userAccount.uid
                ? 'Owner'
                : tpl.writeUserIds.includes(userAccount.uid)
                ? 'Read-Write'
                : 'Read-Only';

            return (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    {tpl.styleTheme && (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: tpl.styleTheme.primaryColor }}
                        title={tpl.styleTheme.name}
                      />
                    )}
                    <span>{tpl.ownerName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.exerciseCount} sections</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.variables.length} variables</span>
                    <span aria-hidden="true">·</span>
                    <span className={accessLabel === 'Read-Only' ? 'text-slate-600' : 'text-[#0B5FFF] font-medium'}>
                      {accessLabel}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {tpl.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {tpl.description || 'Reusable customer workshop template.'}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openTemplate(tpl)}
                    className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
                  >
                    {accessLabel === 'Read-Only' ? 'Inspect Template' : 'Edit Template'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const exList = await getTemplateExercises(tpl.id);
                      onLaunchInstanceFromTemplate(tpl, exList);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors whitespace-nowrap"
                  >
                    <span>Run With Customer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showPptxModal && (
        <PptxImportModal
          mode={showPptxModal}
          onClose={() => setShowPptxModal(null)}
          onConfirm={handleImportPptxConfirm}
        />
      )}

      {showImportModal && (
        <MarkdownImportModal
          defaultMode={showImportModal}
          allowModeSwitch={true}
          onClose={() => setShowImportModal(null)}
          onConfirmImport={handleImportMarkdown}
        />
      )}

      {showCoDesigner && (
        <WorkshopCoDesignerModal
          onClose={() => setShowCoDesigner(false)}
          onSaveDraft={async (draft) => {
            await handleImportMarkdown(draft, 'workshop');
          }}
        />
      )}
    </div>
  );
}
