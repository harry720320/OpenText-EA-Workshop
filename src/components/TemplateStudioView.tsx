import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileText,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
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
  saveTemplateExercise,
  updateWorkshopTemplateMeta,
} from '../lib/firestoreService';
import { generateId } from '../lib/templateUtils';
import type {
  ExerciseStage,
  StageType,
  TemplateExercise,
  TemplateVariable,
  UserAccount,
  WorkshopTemplate,
} from '../types/workshop';
import {
  EXECUTIVE_AI_ALIGNMENT_BLUEPRINT,
  EXECUTIVE_AI_SAMPLE_TITLE,
} from '../data/sampleWorkshops';
import { MarkdownImportModal, type ParsedMarkdownResult } from './MarkdownImportModal';
import { ShareTemplateDrawer } from './ShareTemplateDrawer';
import { WorkshopCoDesignerModal } from './WorkshopCoDesignerModal';

interface TemplateStudioViewProps {
  userAccount: UserAccount;
  onLaunchInstanceFromTemplate: (template: WorkshopTemplate, exercises: TemplateExercise[]) => void;
}

const STAGE_TYPE_OPTIONS: Array<{ value: StageType; label: string }> = [
  { value: 'facilitator_slide', label: 'Facilitator Slide / Canvas' },
  { value: 'poll', label: 'Multiple-Choice Poll' },
  { value: 'rating', label: '1–5 Rating Scale' },
  { value: 'wordcloud', label: 'Word Cloud' },
  { value: 'opentext', label: 'Open Text' },
  { value: 'structured_feedback', label: 'Structured Feedback (Keep / Change / Remove...)' },
  { value: 'consent_vote', label: 'Identified Consent Vote (Green / Amber / Red)' },
];

export function TemplateStudioView({
  userAccount,
  onLaunchInstanceFromTemplate,
}: TemplateStudioViewProps) {
  const [templates, setTemplates] = useState<WorkshopTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState<WorkshopTemplate | null>(null);
  const [exercises, setExercises] = useState<TemplateExercise[]>([]);
  const [loadingExercises, setLoadingExercises] = useState(false);

  const [showImportModal, setShowImportModal] = useState<'workshop' | 'exercise' | null>(null);
  const [showCoDesigner, setShowCoDesigner] = useState(false);
  const [showShareDrawer, setShowShareDrawer] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [installingSample, setInstallingSample] = useState(false);
  const [sampleCoverError, setSampleCoverError] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);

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

  const loadTemplates = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAccessibleTemplates(userAccount.uid, userAccount.role === 'admin');
      setTemplates(list);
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
    setEditingExerciseId(null);
    setError(null);
    try {
      const exList = await getTemplateExercises(tpl.id);
      setExercises(exList);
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
      const tplId = await createWorkshopTemplate({
        ownerId: userAccount.uid,
        ownerName: userAccount.displayName,
        title: 'New Customer Workshop Template',
        description: 'Reusable OpenText Enterprise Architect workshop blueprint.',
        catalogVisible: true,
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
            title: 'Exercise 1: Strategic Alignment',
            purpose: 'Align {{customer_name}} leadership on business outcomes.',
            durationMinutes: 25,
            primaryOutcome: 'Shared alignment statement for {{customer_name}}.',
            outOfScopeItems: ['Vendor pricing', 'Low-level infrastructure sizing'],
            workingCanvasTemplate:
              'For {{customer_name}}, our top priority is to [outcome] based on: {{prework_hypothesis}}',
            stages: [
              {
                id: generateId('stg'),
                title: 'Pre-Work Framing',
                stageType: 'facilitator_slide',
                durationMinutes: 5,
                prompt: 'Pre-Work Hypothesis for {{customer_name}}',
                description: '{{prework_hypothesis}}',
                isAnonymous: true,
                options: [],
                allowMultiple: false,
                fields: [],
              },
              {
                id: generateId('stg'),
                title: 'Priority Vote',
                stageType: 'poll',
                durationMinutes: 10,
                prompt: 'Which business outcome matters most for {{customer_name}} in the next 12 months?',
                description: '',
                isAnonymous: true,
                options: [
                  'Accelerate customer responsiveness',
                  'Automate knowledge workflows',
                  'Strengthen compliance and trust',
                ],
                allowMultiple: false,
                fields: [],
              },
            ],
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

  const handleImportMarkdown = async (
    result: ParsedMarkdownResult,
    importMode: 'workshop' | 'exercise'
  ) => {
    if (selectedTemplate && showImportModal === 'exercise') {
      // Append exercise(s) into current template and merge new variables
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
      const updatedCount = exercises.length + result.exercises.length;
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: mergedVars,
        exerciseCount: updatedCount,
      });
      const refreshedEx = await getTemplateExercises(selectedTemplate.id);
      setExercises(refreshedEx);
      setSelectedTemplate({
        ...selectedTemplate,
        variables: mergedVars,
        exerciseCount: updatedCount,
      });
      setStatusMessage(`Imported ${result.exercises.length} exercise(s) into this template.`);
      return;
    }

    // Create a brand new Workshop Template (from workshop or single exercise markdown)
    const tplId = await createWorkshopTemplate({
      ownerId: userAccount.uid,
      ownerName: userAccount.displayName,
      title: result.title,
      description: result.description,
      catalogVisible: true,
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
        : 'Created workshop template from Markdown.'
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
      });
      setTemplates((prev) =>
        prev.map((t) => (t.id === selectedTemplate.id ? selectedTemplate : t))
      );
      setStatusMessage('Template details and variables saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleAddBlankExercise = async () => {
    if (!selectedTemplate || !canEditSelected) return;
    try {
      const newExId = await saveTemplateExercise({
        templateId: selectedTemplate.id,
        data: {
          order: exercises.length,
          title: `Exercise ${exercises.length + 1}: New Interactive Session`,
          purpose: 'Facilitate alignment for {{customer_name}}.',
          durationMinutes: 20,
          primaryOutcome: 'Captured attendee input and summary decision.',
          outOfScopeItems: [],
          workingCanvasTemplate: '',
          stages: [
            {
              id: generateId('stg'),
              title: 'Interactive Input',
              stageType: 'poll',
              durationMinutes: 10,
              prompt: 'What is the top priority for {{customer_name}}?',
              description: '',
              isAnonymous: true,
              options: ['Option A', 'Option B', 'Option C'],
              allowMultiple: false,
              fields: [],
            },
          ],
        },
      });
      const updatedEx = await getTemplateExercises(selectedTemplate.id);
      setExercises(updatedEx);
      setEditingExerciseId(newExId);
      await updateWorkshopTemplateMeta({
        templateId: selectedTemplate.id,
        title: selectedTemplate.title,
        description: selectedTemplate.description,
        variables: selectedTemplate.variables,
        exerciseCount: updatedEx.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add exercise.');
    }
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
        },
      });
      setEditingExerciseId(null);
      setStatusMessage(`Saved "${ex.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save exercise.');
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete exercise.');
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
        variables: selectedTemplate.variables,
        exercises: exercises.map((ex, idx) => ({
          order: idx,
          title: ex.title,
          purpose: ex.purpose,
          durationMinutes: ex.durationMinutes,
          primaryOutcome: ex.primaryOutcome,
          outOfScopeItems: ex.outOfScopeItems,
          workingCanvasTemplate: ex.workingCanvasTemplate,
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
  // Template Detail & Parameterized Editor View
  // ---------------------------------------------------------------------------
  if (selectedTemplate) {
    const isOwner = selectedTemplate.ownerId === userAccount.uid || userAccount.role === 'admin';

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

          <div className="flex flex-wrap items-center gap-2.5">
            {isOwner && (
              <button
                type="button"
                onClick={() => setShowShareDrawer(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share Permissions
              </button>
            )}

            {canEditSelected && (
              <button
                type="button"
                disabled={savingTemplate}
                onClick={handleSaveTemplateMeta}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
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
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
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
          <div className="p-3.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                You are viewing this Workshop Template in <strong>Read-Only</strong> mode. Click{' '}
                <strong>Run With Customer</strong> to customize variables for your own customer
                Workshop Instance.
              </span>
            </div>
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
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>
              Template Owner: <strong className="text-slate-800">{selectedTemplate.ownerName}</strong>
              <span className="mx-2">·</span>
              {selectedTemplate.catalogVisible ? 'Catalog Visible' : 'Restricted Sharing'}
              <span className="mx-2">·</span>
              {exercises.length} Exercise{exercises.length === 1 ? '' : 's'}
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
            <div className="space-y-3">
              <input
                type="text"
                value={selectedTemplate.title}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, title: e.target.value })
                }
                className="w-full font-display text-xl font-bold text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#0B5FFF]"
              />
              <textarea
                rows={2}
                value={selectedTemplate.description}
                onChange={(e) =>
                  setSelectedTemplate({ ...selectedTemplate, description: e.target.value })
                }
                placeholder="Template overview..."
                className="w-full text-sm text-slate-700 bg-slate-50/70 border border-slate-200 rounded-lg px-3.5 py-2 focus:outline-none focus:border-[#0B5FFF]"
              />
            </div>
          ) : (
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                {selectedTemplate.title}
              </h1>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                {selectedTemplate.description}
              </p>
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
            inside exercise prompts, slides, or canvas templates. Architects fill these in per
            customer when launching a Workshop Instance.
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

        {/* Exercises List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Template Exercises ({exercises.length})
            </h2>
            {canEditSelected && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal('exercise')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0B5FFF]" />
                  Import Exercise Markdown
                </button>
                <button
                  type="button"
                  onClick={handleAddBlankExercise}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Exercise
                </button>
              </div>
            )}
          </div>

          {loadingExercises ? (
            <div className="p-8 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
              Loading exercises...
            </div>
          ) : exercises.length === 0 ? (
            <div className="p-10 bg-white border border-slate-200 rounded-xl text-center space-y-2">
              <FileText className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No exercises in this template yet</p>
              <p className="text-xs text-slate-500">
                Add a blank exercise or import a Markdown briefing with AI.
              </p>
            </div>
          ) : (
            exercises.map((ex, idx) => {
              const isEditing = editingExerciseId === ex.id && canEditSelected;
              return (
                <div
                  key={ex.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span>Exercise {idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.stages.length} stage{ex.stages.length === 1 ? '' : 's'}</span>
                      </div>
                      {isEditing ? (
                        <input
                          type="text"
                          value={ex.title}
                          onChange={(e) =>
                            setExercises((prev) =>
                              prev.map((item) =>
                                item.id === ex.id ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          className="w-full font-display text-base font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5"
                        />
                      ) : (
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          {ex.title}
                        </h3>
                      )}
                    </div>

                    {canEditSelected && (
                      <div className="flex items-center gap-2 shrink-0">
                        {isEditing ? (
                          <button
                            type="button"
                            onClick={() => handleSaveExercise(ex)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
                          >
                            Save Exercise
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingExerciseId(ex.id)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                          >
                            Edit Exercise
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteExercise(ex.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          aria-label="Delete exercise"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="space-y-4 pt-2 border-t border-slate-100">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Purpose
                          </label>
                          <textarea
                            rows={2}
                            value={ex.purpose}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id ? { ...item, purpose: e.target.value } : item
                                )
                              )
                            }
                            className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Working Canvas Template
                          </label>
                          <textarea
                            rows={2}
                            value={ex.workingCanvasTemplate}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? { ...item, workingCanvasTemplate: e.target.value }
                                    : item
                                )
                              )
                            }
                            className="w-full text-xs font-mono bg-white border border-slate-200 rounded-lg px-3 py-2"
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Exercise Stages
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? {
                                        ...item,
                                        stages: [
                                          ...item.stages,
                                          {
                                            id: generateId('stg'),
                                            title: `Stage ${item.stages.length + 1}`,
                                            stageType: 'poll',
                                            durationMinutes: 5,
                                            prompt: '',
                                            description: '',
                                            isAnonymous: true,
                                            options: ['Option 1', 'Option 2'],
                                            allowMultiple: false,
                                            fields: [],
                                          },
                                        ],
                                      }
                                    : item
                                )
                              )
                            }
                            className="text-xs font-medium text-[#0B5FFF] hover:underline"
                          >
                            + Add Stage
                          </button>
                        </div>

                        {ex.stages.map((st, sIdx) => (
                          <div
                            key={st.id}
                            className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={st.title}
                                onChange={(e) => {
                                  const nextStages = [...ex.stages];
                                  nextStages[sIdx] = { ...st, title: e.target.value };
                                  setExercises((prev) =>
                                    prev.map((item) =>
                                      item.id === ex.id ? { ...item, stages: nextStages } : item
                                    )
                                  );
                                }}
                                className="flex-1 min-w-[180px] text-xs font-medium bg-white border border-slate-200 rounded px-2.5 py-1.5"
                              />
                              <select
                                value={st.stageType}
                                onChange={(e) => {
                                  const nextType = e.target.value as StageType;
                                  const nextStages = [...ex.stages];
                                  nextStages[sIdx] = {
                                    ...st,
                                    stageType: nextType,
                                    isAnonymous: nextType === 'consent_vote' ? false : st.isAnonymous,
                                    options:
                                      nextType === 'poll' && st.options.length === 0
                                        ? ['Option 1', 'Option 2']
                                        : st.options,
                                    fields:
                                      nextType === 'structured_feedback' && st.fields.length === 0
                                        ? [
                                            { key: 'keep', label: 'KEEP', prompt: 'What should stay?' },
                                            { key: 'change', label: 'CHANGE', prompt: 'What should change?' },
                                          ]
                                        : st.fields,
                                  };
                                  setExercises((prev) =>
                                    prev.map((item) =>
                                      item.id === ex.id ? { ...item, stages: nextStages } : item
                                    )
                                  );
                                }}
                                className="text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                              >
                                {STAGE_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                                <input
                                  type="checkbox"
                                  checked={st.isAnonymous}
                                  onChange={(e) => {
                                    const nextStages = [...ex.stages];
                                    nextStages[sIdx] = { ...st, isAnonymous: e.target.checked };
                                    setExercises((prev) =>
                                      prev.map((item) =>
                                        item.id === ex.id ? { ...item, stages: nextStages } : item
                                      )
                                    );
                                  }}
                                />
                                Anonymous
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStages = ex.stages.filter((_, i) => i !== sIdx);
                                  setExercises((prev) =>
                                    prev.map((item) =>
                                      item.id === ex.id ? { ...item, stages: nextStages } : item
                                    )
                                  );
                                }}
                                className="p-1 text-slate-400 hover:text-red-600"
                                aria-label="Remove stage"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <input
                              type="text"
                              value={st.prompt}
                              onChange={(e) => {
                                const nextStages = [...ex.stages];
                                nextStages[sIdx] = { ...st, prompt: e.target.value };
                                setExercises((prev) =>
                                  prev.map((item) =>
                                    item.id === ex.id ? { ...item, stages: nextStages } : item
                                  )
                                );
                              }}
                              placeholder="Slide prompt or question (supports {{variable_key}})..."
                              className="w-full text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                            />

                            <input
                              type="text"
                              value={st.facilitatorNote || ''}
                              onChange={(e) => {
                                const nextStages = [...ex.stages];
                                nextStages[sIdx] = { ...st, facilitatorNote: e.target.value };
                                setExercises((prev) =>
                                  prev.map((item) =>
                                    item.id === ex.id ? { ...item, stages: nextStages } : item
                                  )
                                );
                              }}
                              placeholder="Host facilitation cue / engagement hook (optional, hidden from attendees)..."
                              className="w-full text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                            />

                            {st.stageType === 'poll' && (
                              <input
                                type="text"
                                value={st.options.join(', ')}
                                onChange={(e) => {
                                  const nextStages = [...ex.stages];
                                  nextStages[sIdx] = {
                                    ...st,
                                    options: e.target.value.split(',').map((s) => s.trimStart()),
                                  };
                                  setExercises((prev) =>
                                    prev.map((item) =>
                                      item.id === ex.id ? { ...item, stages: nextStages } : item
                                    )
                                  );
                                }}
                                onBlur={() => {
                                  const nextStages = [...ex.stages];
                                  nextStages[sIdx] = {
                                    ...st,
                                    options: st.options.map((s) => s.trim()).filter(Boolean),
                                  };
                                  setExercises((prev) =>
                                    prev.map((item) =>
                                      item.id === ex.id ? { ...item, stages: nextStages } : item
                                    )
                                  );
                                }}
                                placeholder="Poll options separated by commas..."
                                className="w-full text-xs bg-white border border-slate-200 rounded px-2.5 py-1.5"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {ex.purpose && (
                        <p className="text-sm text-slate-600 leading-relaxed">{ex.purpose}</p>
                      )}
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {ex.stages.map((st, sIdx) => (
                          <div
                            key={st.id}
                            className="py-2.5 flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800">
                                {sIdx + 1}. {st.title}
                              </span>
                              {st.prompt && (
                                <span className="text-slate-500 ml-2 truncate">
                                  — {st.prompt}
                                </span>
                              )}
                            </div>
                            <span className="text-slate-500 shrink-0 whitespace-nowrap">
                              {st.stageType.replace('_', ' ')} · {st.durationMinutes}m
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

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
                    Creates an independent copy with all variables and {exercises.length} exercise(s).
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
                      exercise(s).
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
                        all {deleteModalState.exerciseCount} exercise(s) will be permanently deleted.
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
                        Yes, permanently delete this workshop template and all its exercises.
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
              ? 'Create and share parameterized workshop templates, or launch a customer Workshop Instance.'
              : 'Browse workshop templates and click Run With Customer to launch your own Workshop Instance.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isGlobalEditor && (
            <>
              <button
                type="button"
                onClick={() => setShowCoDesigner(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Co-Design via AI Chat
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
                  <span className="font-semibold text-[#0B5FFF]">Featured Blueprint</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">4 Exercises · 8 Stages · 85 min</span>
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
                    ? 'Creating Sample Workshop...'
                    : 'Install Sample Workshop'}
                </button>
                <span className="text-xs text-slate-500">
                  Includes Word Cloud, Alignment Pulse, Red-Team Matrix &amp; Consent Vote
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
              ? 'Create a blank template or import an OpenText exercise Markdown file with AI to get started.'
              : 'Templates published by OpenText EA Editors or shared with you will appear here.'}
          </p>
          {isGlobalEditor && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowCoDesigner(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Co-Design via AI Chat
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal('workshop')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0B5FFF]" />
                Import Markdown with AI
              </button>
            </div>
          )}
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
                    <span>{tpl.ownerName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.exerciseCount} exercises</span>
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
