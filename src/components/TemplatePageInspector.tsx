import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  FileUp,
  Monitor,
  Palette,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  createDefaultStage,
  DEFAULT_WORKSHOP_THEME,
  STAGE_TYPE_CATALOG,
} from '../lib/templateUtils';
import type {
  AudienceViewMode,
  CanvasBackgroundStyle,
  ExerciseStage,
  FacilitatorViewConfig,
  StageType,
  WorkshopStyleTheme,
} from '../types/workshop';

interface TemplatePageInspectorProps {
  stage: ExerciseStage;
  sectionTitle: string;
  templateTheme?: WorkshopStyleTheme | null;
  canEdit: boolean;
  onChange: (updated: ExerciseStage) => void;
  onDelete: () => void;
  onRequestSave: () => void;
}

const AUDIENCE_MODES: Array<{ value: AudienceViewMode; label: string; desc: string }> = [
  {
    value: 'interactive',
    label: 'Interactive Controls',
    desc: 'Attendees submit votes, Q&A, sticky notes, or ratings from their device.',
  },
  {
    value: 'mirror_slide',
    label: 'Mirror Slide Content',
    desc: 'Read-only view of the slide bullets, agenda, or diagram on attendee devices.',
  },
  {
    value: 'hidden_focus',
    label: 'Hide Audience View (Focus Screen)',
    desc: 'Hides all controls and shows a calm "Eyes on Main Screen" directive.',
  },
  {
    value: 'custom_message',
    label: 'Custom Companion Directive',
    desc: 'Displays custom instructions or links while you present verbally.',
  },
];

export function TemplatePageInspector({
  stage,
  sectionTitle,
  templateTheme,
  canEdit,
  onChange,
  onDelete,
  onRequestSave,
}: TemplatePageInspectorProps) {
  const [viewTab, setViewTab] = useState<'content' | 'facilitator' | 'audience'>('content');
  const activeTheme = stage.styleOverride || templateTheme || DEFAULT_WORKSHOP_THEME;
  const audienceMode: AudienceViewMode = stage.audienceView?.mode || 'interactive';

  const updateFacilitatorView = (patch: Partial<FacilitatorViewConfig>) => {
    onChange({
      ...stage,
      facilitatorView: {
        notes: stage.facilitatorView?.notes || '',
        layoutHint: stage.facilitatorView?.layoutHint || 'activity',
        bullets: stage.facilitatorView?.bullets || [],
        privateCue: stage.facilitatorView?.privateCue || '',
        ...patch,
      },
    });
  };

  const handleStageTypeChange = (nextType: StageType) => {
    const templateDefaults = createDefaultStage(nextType, stage.title);
    onChange({
      ...stage,
      stageType: nextType,
      isAnonymous:
        nextType === 'consent_vote' || nextType === 'action_register'
          ? false
          : stage.isAnonymous,
      options:
        nextType === 'poll' && stage.options.length === 0
          ? templateDefaults.options
          : stage.options,
      fields:
        nextType === 'structured_feedback' && stage.fields.length === 0
          ? templateDefaults.fields
          : stage.fields,
      agendaConfig:
        nextType === 'agenda_break'
          ? stage.agendaConfig || templateDefaults.agendaConfig
          : stage.agendaConfig,
      mediaConfig:
        nextType === 'media_slide'
          ? stage.mediaConfig || templateDefaults.mediaConfig
          : stage.mediaConfig,
      boardConfig:
        ['qa_queue', 'whiteboard', 'matrix_2x2', 'action_register'].includes(nextType)
          ? stage.boardConfig || templateDefaults.boardConfig
          : stage.boardConfig,
      canvasConfig:
        nextType === 'drawing_canvas'
          ? stage.canvasConfig || templateDefaults.canvasConfig
          : stage.canvasConfig,
      audienceView: {
        ...(stage.audienceView || templateDefaults.audienceView!),
        mode: templateDefaults.audienceView!.mode,
      },
    });
  };

  const handleUploadMediaImage = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 760 / Math.max(1, img.width));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        onChange({
          ...stage,
          mediaConfig: {
            kind: 'image',
            url: dataUrl.slice(0, 39000),
            caption: stage.mediaConfig?.caption || stage.title,
            altText: stage.mediaConfig?.altText || file.name,
          },
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Top Bar */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="truncate">{sectionTitle}</span>
            {stage.styleOverride && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0B5FFF] font-medium inline-flex items-center gap-1">
                  <Palette className="w-3 h-3" />
                  Custom Page Style ({stage.styleOverride.name})
                </span>
              </>
            )}
          </div>
          <h3 className="font-display text-sm font-semibold text-slate-900 truncate mt-0.5">
            {stage.title || 'Untitled Workshop Page'}
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canEdit && stage.styleOverride && (
            <button
              type="button"
              onClick={() => onChange({ ...stage, styleOverride: null })}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Reset Page Theme
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={onRequestSave}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] whitespace-nowrap"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                aria-label="Delete page"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="px-5 border-b border-slate-200 flex items-center gap-5 bg-white">
        {(
          [
            ['content', 'Page Content & Format', Sparkles],
            ['facilitator', 'Facilitator View', Monitor],
            ['audience', 'Audience View', Smartphone],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setViewTab(key)}
            className={`py-2.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
              viewTab === key
                ? 'border-[#0B5FFF] text-[#0B5FFF]'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="p-5 space-y-4">
        {viewTab === 'content' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Page Title
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={stage.title}
                  onChange={(e) => onChange({ ...stage, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                />
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Page Format / Element Type
                </label>
                <select
                  disabled={!canEdit}
                  value={stage.stageType}
                  onChange={(e) => handleStageTypeChange(e.target.value as StageType)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                >
                  {STAGE_TYPE_CATALOG.map((meta) => (
                    <option key={meta.value} value={meta.value}>
                      {meta.label}
                    </option>
                  ))}
                  {stage.stageType === 'facilitator_slide' && (
                    <option value="facilitator_slide">Briefing Slide (Legacy)</option>
                  )}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Minutes
                </label>
                <input
                  type="number"
                  min={1}
                  max={240}
                  disabled={!canEdit}
                  value={stage.durationMinutes}
                  onChange={(e) =>
                    onChange({
                      ...stage,
                      durationMinutes: Math.max(1, Math.min(240, Number(e.target.value) || 5)),
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Headline / Room Prompt <span className="text-slate-400">(supports {'{{variable}}'})</span>
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={stage.prompt}
                onChange={(e) => onChange({ ...stage, prompt: e.target.value })}
                placeholder="Prompt shown to participants or slide subtitle..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Body Copy / Slide Bullets / Context
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={stage.description}
                onChange={(e) => onChange({ ...stage, description: e.target.value })}
                placeholder="Supporting context or bullet points (one per line)..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
              />
            </div>

            {/* Format-specific config blocks */}
            {stage.stageType === 'poll' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Poll Choices</span>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={stage.allowMultiple}
                      onChange={(e) => onChange({ ...stage, allowMultiple: e.target.checked })}
                    />
                    Allow multiple selections
                  </label>
                </div>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={(stage.options || []).join('\n')}
                  onChange={(e) =>
                    onChange({
                      ...stage,
                      options: e.target.value.split('\n').map((s) => s.trimStart()),
                    })
                  }
                  onBlur={() =>
                    onChange({
                      ...stage,
                      options: (stage.options || []).map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  placeholder="One poll option per line..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            )}

            {stage.stageType === 'agenda_break' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="radio"
                        disabled={!canEdit}
                        checked={(stage.agendaConfig?.mode || 'agenda') === 'agenda'}
                        onChange={() =>
                          onChange({
                            ...stage,
                            agendaConfig: {
                              mode: 'agenda',
                              items: stage.agendaConfig?.items || [],
                              resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                            },
                          })
                        }
                      />
                      Agenda Roadmap
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="radio"
                        disabled={!canEdit}
                        checked={stage.agendaConfig?.mode === 'break'}
                        onChange={() =>
                          onChange({
                            ...stage,
                            agendaConfig: {
                              mode: 'break',
                              items: stage.agendaConfig?.items || [],
                              resumeAtLabel: stage.agendaConfig?.resumeAtLabel || 'Resuming in 10 minutes',
                            },
                          })
                        }
                      />
                      Break &amp; Timer Screen
                    </label>
                  </div>
                  {stage.agendaConfig?.mode === 'break' && (
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={stage.agendaConfig?.resumeAtLabel || ''}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          agendaConfig: {
                            mode: 'break',
                            items: stage.agendaConfig?.items || [],
                            resumeAtLabel: e.target.value,
                          },
                        })
                      }
                      placeholder="Resume time note (e.g. 10:30 AM)"
                      className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  {(stage.agendaConfig?.items || []).map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={item.time}
                        onChange={(e) => {
                          const items = [...(stage.agendaConfig?.items || [])];
                          items[idx] = { ...item, time: e.target.value };
                          onChange({
                            ...stage,
                            agendaConfig: {
                              mode: stage.agendaConfig?.mode || 'agenda',
                              resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                              items,
                            },
                          });
                        }}
                        placeholder="09:00"
                        className="w-20 px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={item.title}
                        onChange={(e) => {
                          const items = [...(stage.agendaConfig?.items || [])];
                          items[idx] = { ...item, title: e.target.value };
                          onChange({
                            ...stage,
                            agendaConfig: {
                              mode: stage.agendaConfig?.mode || 'agenda',
                              resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                              items,
                            },
                          });
                        }}
                        placeholder="Agenda item..."
                        className="flex-1 px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                      />
                      <input
                        type="number"
                        min={1}
                        disabled={!canEdit}
                        value={item.durationMinutes}
                        onChange={(e) => {
                          const items = [...(stage.agendaConfig?.items || [])];
                          items[idx] = { ...item, durationMinutes: Number(e.target.value) || 10 };
                          onChange({
                            ...stage,
                            agendaConfig: {
                              mode: stage.agendaConfig?.mode || 'agenda',
                              resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                              items,
                            },
                          });
                        }}
                        className="w-16 px-2 py-1 text-xs bg-white border border-slate-200 rounded tabular-nums"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            const items = (stage.agendaConfig?.items || []).filter((_, i) => i !== idx);
                            onChange({
                              ...stage,
                              agendaConfig: {
                                mode: stage.agendaConfig?.mode || 'agenda',
                                resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                                items,
                              },
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const items = [
                          ...(stage.agendaConfig?.items || []),
                          { time: 'Next', title: 'New Agenda Block', durationMinutes: 15 },
                        ];
                        onChange({
                          ...stage,
                          agendaConfig: {
                            mode: stage.agendaConfig?.mode || 'agenda',
                            resumeAtLabel: stage.agendaConfig?.resumeAtLabel || '',
                            items,
                          },
                        });
                      }}
                      className="text-xs font-medium text-[#0B5FFF] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Agenda Row
                    </button>
                  )}
                </div>
              </div>
            )}

            {stage.stageType === 'media_slide' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Rich Media Asset</span>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#0B5FFF] bg-white border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                      <FileUp className="w-3.5 h-3.5" />
                      Upload Image
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleUploadMediaImage(e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select
                    disabled={!canEdit}
                    value={stage.mediaConfig?.kind || 'image'}
                    onChange={(e) =>
                      onChange({
                        ...stage,
                        mediaConfig: {
                          url: stage.mediaConfig?.url || '',
                          caption: stage.mediaConfig?.caption || '',
                          altText: stage.mediaConfig?.altText || '',
                          kind: e.target.value as 'image' | 'diagram_svg' | 'video',
                        },
                      })
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    <option value="image">Image / Diagram</option>
                    <option value="diagram_svg">Architecture Placeholder</option>
                    <option value="video">Video Embed URL</option>
                  </select>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={stage.mediaConfig?.url || ''}
                    onChange={(e) =>
                      onChange({
                        ...stage,
                        mediaConfig: {
                          kind: stage.mediaConfig?.kind || 'image',
                          caption: stage.mediaConfig?.caption || '',
                          altText: stage.mediaConfig?.altText || '',
                          url: e.target.value,
                        },
                      })
                    }
                    placeholder="https://... or uploaded image"
                    className="md:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  />
                </div>
                {stage.mediaConfig?.url && stage.mediaConfig.kind !== 'video' && (
                  <img
                    src={stage.mediaConfig.url}
                    alt={stage.mediaConfig.altText || stage.title}
                    className="max-h-36 rounded-lg border border-slate-200 object-contain bg-white"
                  />
                )}
              </div>
            )}

            {stage.stageType === 'whiteboard' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                <span className="block text-xs font-semibold text-slate-800">
                  Whiteboard Zones / Columns (comma-separated)
                </span>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={(stage.boardConfig?.columns || ['Opportunities', 'Friction & Risks', 'Quick Wins']).join(', ')}
                  onChange={(e) =>
                    onChange({
                      ...stage,
                      boardConfig: {
                        ...stage.boardConfig,
                        columns: e.target.value.split(',').map((s) => s.trimStart()),
                      },
                    })
                  }
                  onBlur={() =>
                    onChange({
                      ...stage,
                      boardConfig: {
                        ...stage.boardConfig,
                        columns: (stage.boardConfig?.columns || []).map((s) => s.trim()).filter(Boolean),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded"
                />
              </div>
            )}

            {stage.stageType === 'matrix_2x2' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    X-Axis Label (Effort / Cost)
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={stage.boardConfig?.xAxisLabel || 'Implementation Effort (Low -> High)'}
                    onChange={(e) =>
                      onChange({
                        ...stage,
                        boardConfig: { ...stage.boardConfig, xAxisLabel: e.target.value },
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Y-Axis Label (Impact / Value)
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={stage.boardConfig?.yAxisLabel || 'Business Impact (Low -> High)'}
                    onChange={(e) =>
                      onChange({
                        ...stage,
                        boardConfig: { ...stage.boardConfig, yAxisLabel: e.target.value },
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  />
                </div>
              </div>
            )}

            {stage.stageType === 'drawing_canvas' && (
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Facilitator Drawing Canvas Settings
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Facilitator draws live · Attendees watch view-only
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Default Background Grid
                    </label>
                    <select
                      disabled={!canEdit}
                      value={stage.canvasConfig?.backgroundStyle || 'dot_grid'}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          canvasConfig: {
                            defaultColor: stage.canvasConfig?.defaultColor || '#0F172A',
                            defaultStrokeWidth: stage.canvasConfig?.defaultStrokeWidth || 5,
                            backgroundStyle: e.target.value as CanvasBackgroundStyle,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="dot_grid">Dot Grid</option>
                      <option value="blank">Blank White</option>
                      <option value="lined">Lined Notes</option>
                      <option value="quadrant">2×2 Quadrant Crosshairs</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Default Ink Color
                    </label>
                    <select
                      disabled={!canEdit}
                      value={stage.canvasConfig?.defaultColor || '#0F172A'}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          canvasConfig: {
                            backgroundStyle: stage.canvasConfig?.backgroundStyle || 'dot_grid',
                            defaultStrokeWidth: stage.canvasConfig?.defaultStrokeWidth || 5,
                            defaultColor: e.target.value,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="#0F172A">Ink Slate (#0F172A)</option>
                      <option value="#0B5FFF">Cobalt Blue (#0B5FFF)</option>
                      <option value="#DC2626">Crimson (#DC2626)</option>
                      <option value="#059669">Emerald (#059669)</option>
                      <option value="#D97706">Amber (#D97706)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Default Stroke Width
                    </label>
                    <select
                      disabled={!canEdit}
                      value={stage.canvasConfig?.defaultStrokeWidth || 5}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          canvasConfig: {
                            backgroundStyle: stage.canvasConfig?.backgroundStyle || 'dot_grid',
                            defaultColor: stage.canvasConfig?.defaultColor || '#0F172A',
                            defaultStrokeWidth: Number(e.target.value) || 5,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value={2}>Fine (2px)</option>
                      <option value={5}>Medium (5px)</option>
                      <option value={10}>Bold (10px)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {!['presentation_slide', 'facilitator_slide', 'agenda_break', 'media_slide', 'drawing_canvas', 'consent_vote', 'action_register'].includes(stage.stageType) && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={stage.isAnonymous}
                  onChange={(e) => onChange({ ...stage, isAnonymous: e.target.checked })}
                />
                Anonymous attendee submissions
              </label>
            )}
          </>
        )}

        {viewTab === 'facilitator' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/60 text-xs text-blue-900">
              <strong>Facilitator View</strong> configures what only you (the presenter) see during
              live facilitation — private talking points, speaker notes imported from PowerPoint, and
              pacing cues.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Presenter Layout Hint
                </label>
                <select
                  disabled={!canEdit}
                  value={stage.facilitatorView?.layoutHint || 'activity'}
                  onChange={(e) =>
                    updateFacilitatorView({
                      layoutHint: e.target.value as FacilitatorViewConfig['layoutHint'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="title">Cover / Title Slide</option>
                  <option value="bullets">Key Talking Points / Bullets</option>
                  <option value="two_column">Two-Column Comparison</option>
                  <option value="visual">Visual / Diagram Focus</option>
                  <option value="section">Section Divider</option>
                  <option value="activity">Interactive Exercise Canvas</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Private Pacing / Transition Cue
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={stage.facilitatorView?.privateCue ?? stage.facilitatorNote ?? ''}
                  onChange={(e) => {
                    updateFacilitatorView({ privateCue: e.target.value });
                    onChange({
                      ...stage,
                      facilitatorNote: e.target.value,
                      facilitatorView: {
                        notes: stage.facilitatorView?.notes || '',
                        layoutHint: stage.facilitatorView?.layoutHint || 'activity',
                        bullets: stage.facilitatorView?.bullets || [],
                        privateCue: e.target.value,
                      },
                    });
                  }}
                  placeholder="e.g. Timebox 5 min, ask sponsor before revealing poll..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Structured Slide Bullets (one per line)
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={(stage.facilitatorView?.bullets || []).join('\n')}
                onChange={(e) =>
                  updateFacilitatorView({
                    bullets: e.target.value.split('\n'),
                  })
                }
                placeholder="Key executive bullet points rendered cleanly on the main screen..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Private Speaker Notes (never shown to attendees)
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={stage.facilitatorView?.notes || ''}
                onChange={(e) => updateFacilitatorView({ notes: e.target.value })}
                placeholder="Speaker script, objection handling, or imported PowerPoint notes..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        )}

        {viewTab === 'audience' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs text-slate-600">
                Choose exactly what appears on attendee smartphones and laptops when this page is
                active. You can also override this live during the workshop.
              </p>

              <div className="space-y-2">
                {AUDIENCE_MODES.map((m) => (
                  <label
                    key={m.value}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      audienceMode === m.value
                        ? 'border-[#0B5FFF] bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`aud_${stage.id}`}
                      disabled={!canEdit}
                      checked={audienceMode === m.value}
                      onChange={() =>
                        onChange({
                          ...stage,
                          audienceView: {
                            mode: m.value,
                            focusTitle:
                              stage.audienceView?.focusTitle || 'Eyes on the Main Screen',
                            focusMessage:
                              stage.audienceView?.focusMessage ||
                              'Please follow along on the main presentation screen.',
                          },
                        })
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        {m.value === 'hidden_focus' ? (
                          <EyeOff className="w-3.5 h-3.5 text-[#0B5FFF]" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        {m.label}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{m.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              {(audienceMode === 'hidden_focus' || audienceMode === 'custom_message') && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Attendee Screen Headline
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={stage.audienceView?.focusTitle || ''}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          audienceView: {
                            mode: audienceMode,
                            focusTitle: e.target.value,
                            focusMessage: stage.audienceView?.focusMessage || '',
                          },
                        })
                      }
                      placeholder="Eyes on the Main Presentation Screen"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Directive Message
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={stage.audienceView?.focusMessage || ''}
                      onChange={(e) =>
                        onChange({
                          ...stage,
                          audienceView: {
                            mode: audienceMode,
                            focusTitle: stage.audienceView?.focusTitle || '',
                            focusMessage: e.target.value,
                          },
                        })
                      }
                      placeholder="Follow along with the presenter — interactive voting resumes next."
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Live Attendee Phone Preview */}
            <div className="lg:col-span-5">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Attendee Device Preview
              </span>
              <div
                className="rounded-2xl border-4 border-slate-800 p-3 min-h-[270px] flex flex-col justify-between shadow-sm"
                style={{
                  backgroundColor: activeTheme.backgroundColor,
                  fontFamily: activeTheme.bodyFont,
                }}
              >
                <div
                  className="rounded-xl p-4 border border-black/10 space-y-2 flex-1 flex flex-col justify-center"
                  style={{
                    backgroundColor: activeTheme.surfaceColor,
                    color: activeTheme.textColor,
                  }}
                >
                  {audienceMode === 'hidden_focus' ? (
                    <div className="text-center space-y-2 py-4">
                      <EyeOff
                        className="w-6 h-6 mx-auto"
                        style={{ color: activeTheme.primaryColor }}
                      />
                      <p className="text-xs font-bold">
                        {stage.audienceView?.focusTitle || 'Eyes on the Main Screen'}
                      </p>
                      <p className="text-[11px]" style={{ color: activeTheme.mutedTextColor }}>
                        {stage.audienceView?.focusMessage ||
                          'Please follow along on the main presentation screen.'}
                      </p>
                    </div>
                  ) : audienceMode === 'custom_message' ? (
                    <div className="space-y-1.5">
                      <span
                        className="text-[10px] font-bold uppercase"
                        style={{ color: activeTheme.primaryColor }}
                      >
                        Facilitator Message
                      </span>
                      <p className="text-xs font-bold">
                        {stage.audienceView?.focusTitle || stage.title}
                      </p>
                      <p className="text-[11px]" style={{ color: activeTheme.mutedTextColor }}>
                        {stage.audienceView?.focusMessage || stage.prompt}
                      </p>
                    </div>
                  ) : audienceMode === 'mirror_slide' ? (
                    <div className="space-y-1.5">
                      <span
                        className="text-[10px] font-bold uppercase"
                        style={{ color: activeTheme.primaryColor }}
                      >
                        Slide Mirror (Read-Only)
                      </span>
                      <p className="text-xs font-bold">{stage.title}</p>
                      <p className="text-[11px]" style={{ color: activeTheme.mutedTextColor }}>
                        {stage.prompt || stage.description || 'Presentation content mirrored.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <span
                        className="text-[10px] font-bold uppercase"
                        style={{ color: activeTheme.primaryColor }}
                      >
                        Interactive · {stage.stageType.replace('_', ' ')}
                      </span>
                      <p className="text-xs font-bold">{stage.prompt || stage.title}</p>
                      <div
                        className="h-8 rounded border border-dashed flex items-center justify-center text-[10px]"
                        style={{
                          borderColor: activeTheme.primaryColor,
                          color: activeTheme.primaryColor,
                        }}
                      >
                        Interactive Participant Input Area
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
