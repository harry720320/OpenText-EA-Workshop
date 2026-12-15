import type {
  AttendeeResponse,
  AudienceViewMode,
  BoardItem,
  CanvasBoardSnapshot,
  ExerciseStage,
  InstanceExercise,
  PublicSummary,
  StageType,
  SummarySlide,
  TemplateExercise,
  TemplateVariable,
  WorkshopInstance,
  WorkshopStyleTheme,
} from '../types/workshop';

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

const JOIN_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += JOIN_CHARS.charAt(Math.floor(Math.random() * JOIN_CHARS.length));
  }
  return code;
}

export function generateShareToken(length = 16): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let token = '';
  for (let i = 0; i < length; i += 1) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

export const ALLOWED_TEST_EMAILS = ['harry720320@hotmail.com'];

export function isValidOpenTextEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return /^[^@\s]+@opentext\.com$/i.test(normalized) || ALLOWED_TEST_EMAILS.includes(normalized);
}

export const DEFAULT_WORKSHOP_THEME: WorkshopStyleTheme = {
  name: 'OpenText Executive Cobalt',
  primaryColor: '#0B5FFF',
  secondaryColor: '#0F172A',
  accentColor: '#2563EB',
  backgroundColor: '#F8FAFC',
  surfaceColor: '#FFFFFF',
  textColor: '#0F172A',
  mutedTextColor: '#475569',
  headingFont: 'Plus Jakarta Sans',
  bodyFont: 'DM Sans',
};

export interface StageTypeMeta {
  value: StageType;
  label: string;
  shortLabel: string;
  category: 'presentation' | 'interactive' | 'collaborative' | 'governance';
  description: string;
  defaultAudienceMode: AudienceViewMode;
}

export const STAGE_TYPE_CATALOG: StageTypeMeta[] = [
  {
    value: 'presentation_slide',
    label: 'Presentation Slide (Bullets & Talking Points)',
    shortLabel: 'Slide',
    category: 'presentation',
    description: 'Keynote or context slide with bullets and private presenter notes.',
    defaultAudienceMode: 'mirror_slide',
  },
  {
    value: 'agenda_break',
    label: 'Agenda, Break & Timer Transition',
    shortLabel: 'Agenda / Break',
    category: 'presentation',
    description: 'Workshop timeline roadmap or synced countdown coffee break screen.',
    defaultAudienceMode: 'mirror_slide',
  },
  {
    value: 'media_slide',
    label: 'Rich Media Slide (Image, Diagram or Video)',
    shortLabel: 'Rich Media',
    category: 'presentation',
    description: 'Visual diagram, executive graphic, or video walkthrough slide.',
    defaultAudienceMode: 'mirror_slide',
  },
  {
    value: 'qa_queue',
    label: 'Moderated Live Q&A Queue with Upvoting',
    shortLabel: 'Live Q&A',
    category: 'collaborative',
    description: 'Attendees submit and upvote questions; host pins and marks answered.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'whiteboard',
    label: 'Interactive Sticky-Note Whiteboard Canvas',
    shortLabel: 'Sticky Whiteboard',
    category: 'collaborative',
    description: 'Multi-user color sticky notes organized by collaborative zones.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'drawing_canvas',
    label: 'Facilitator Drawing & Sketching Canvas',
    shortLabel: 'Drawing Canvas',
    category: 'collaborative',
    description: 'Live freehand pen, highlighter, shapes, text & eraser watched by attendees and saved to PPTX.',
    defaultAudienceMode: 'mirror_slide',
  },
  {
    value: 'matrix_2x2',
    label: '2×2 Prioritization Matrix (Impact vs Effort)',
    shortLabel: '2×2 Matrix',
    category: 'collaborative',
    description: 'Plot initiatives on Impact vs Effort and calibrate priorities live.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'action_register',
    label: 'Action Item & Decision Register',
    shortLabel: 'Action Register',
    category: 'governance',
    description: 'Capture concrete owners, due dates, and agreed next-step commitments.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'poll',
    label: 'Multiple-Choice Poll',
    shortLabel: 'Poll',
    category: 'interactive',
    description: 'Single or multi-select live room vote with real-time bar breakdown.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'rating',
    label: '1–5 Rating Pulse',
    shortLabel: 'Rating 1–5',
    category: 'interactive',
    description: 'Confidence or readiness pulse across the executive room.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'wordcloud',
    label: 'Word Cloud',
    shortLabel: 'Word Cloud',
    category: 'interactive',
    description: 'Collect 1–3 word associations into a proportional live cloud.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'opentext',
    label: 'Open Text Prompt',
    shortLabel: 'Open Prompt',
    category: 'interactive',
    description: 'Free-form qualitative perspectives displayed cleanly for debrief.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'structured_feedback',
    label: 'Structured Feedback (Keep / Change / Remove)',
    shortLabel: 'Feedback Grid',
    category: 'governance',
    description: 'Multi-column red-team challenge matrix for structured critique.',
    defaultAudienceMode: 'interactive',
  },
  {
    value: 'consent_vote',
    label: 'Identified Consent Vote (Green / Amber / Red)',
    shortLabel: 'Consent Vote',
    category: 'governance',
    description: 'Accountable decision alignment with Amber reservations & Red amendments.',
    defaultAudienceMode: 'interactive',
  },
];

export const STAGE_TYPE_LABEL: Record<StageType, string> = {
  presentation_slide: 'Presentation Slide',
  facilitator_slide: 'Briefing Slide',
  agenda_break: 'Agenda / Break',
  media_slide: 'Rich Media Slide',
  qa_queue: 'Moderated Q&A',
  whiteboard: 'Sticky Whiteboard',
  drawing_canvas: 'Drawing Canvas',
  matrix_2x2: '2×2 Matrix',
  action_register: 'Action Register',
  poll: 'Live Poll',
  rating: 'Alignment Pulse',
  wordcloud: 'Word Cloud',
  opentext: 'Open Prompt',
  structured_feedback: 'Red-Team Matrix',
  consent_vote: 'Consent Vote',
};

export function isNonInteractiveSlideType(stageType: StageType): boolean {
  return (
    stageType === 'facilitator_slide' ||
    stageType === 'presentation_slide' ||
    stageType === 'agenda_break' ||
    stageType === 'media_slide' ||
    stageType === 'drawing_canvas'
  );
}

export function createDefaultStage(stageType: StageType, title?: string): ExerciseStage {
  const id = generateId('stg');
  const meta = STAGE_TYPE_CATALOG.find((m) => m.value === stageType);
  const baseTitle = title || meta?.shortLabel || 'Workshop Page';

  const base: ExerciseStage = {
    id,
    title: baseTitle,
    stageType,
    durationMinutes: stageType === 'agenda_break' ? 10 : stageType === 'whiteboard' ? 15 : 8,
    prompt: baseTitle,
    description: '',
    facilitatorNote: '',
    isAnonymous: stageType === 'consent_vote' || stageType === 'action_register' ? false : true,
    options: stageType === 'poll' ? ['Option A', 'Option B', 'Option C'] : [],
    allowMultiple: false,
    fields:
      stageType === 'structured_feedback'
        ? [
            { key: 'keep', label: 'KEEP', prompt: 'What should stay unchanged?' },
            { key: 'change', label: 'CHANGE', prompt: 'What needs adjustment?' },
            { key: 'remove', label: 'REMOVE', prompt: 'What creates friction or scope creep?' },
          ]
        : [],
    facilitatorView: {
      notes: '',
      layoutHint: stageType === 'presentation_slide' ? 'bullets' : 'activity',
      bullets: stageType === 'presentation_slide' ? ['Key framing point 1', 'Key framing point 2'] : [],
      privateCue: '',
    },
    audienceView: {
      mode: meta?.defaultAudienceMode || 'interactive',
      focusTitle: 'Eyes on the Main Screen',
      focusMessage:
        'Please follow along on the main presentation screen. Interactive controls will open on the next activity.',
    },
    styleOverride: null,
  };

  if (stageType === 'agenda_break') {
    base.prompt = 'Workshop Agenda & Session Flow';
    base.agendaConfig = {
      mode: 'agenda',
      resumeAtLabel: '',
      items: [
        { time: '09:00', title: 'Executive Framing & Objectives', durationMinutes: 15 },
        { time: '09:15', title: 'Collaborative Prioritization & Whiteboard', durationMinutes: 30 },
        { time: '09:45', title: 'Action Register & Sign-Off', durationMinutes: 15 },
      ],
    };
  } else if (stageType === 'media_slide') {
    base.prompt = 'Reference Architecture & Visual Context';
    base.mediaConfig = {
      kind: 'diagram_svg',
      url: '',
      caption: 'Visual context for {{customer_name}}',
      altText: 'Architecture visual',
    };
  } else if (stageType === 'qa_queue') {
    base.prompt = 'Open Questions & Live Room Upvoting';
    base.description = 'Submit questions below or upvote topics from colleagues you want answered first.';
    base.boardConfig = {
      allowGuestAdd: true,
      allowGuestUpvote: true,
    };
  } else if (stageType === 'whiteboard') {
    base.prompt = 'Collaborative Sticky-Note Whiteboard';
    base.description = 'Post sticky notes into any zone to surface opportunities, risks, and quick wins.';
    base.boardConfig = {
      columns: ['Opportunities', 'Friction & Risks', 'Quick Wins'],
      stickyColors: ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FED7AA'],
      allowGuestAdd: true,
      allowGuestUpvote: true,
    };
  } else if (stageType === 'matrix_2x2') {
    base.prompt = '2×2 Prioritization Matrix (Impact vs Effort)';
    base.description = 'Score initiatives from 1–10 on Business Impact and Implementation Effort.';
    base.boardConfig = {
      xAxisLabel: 'Implementation Effort (Low -> High)',
      yAxisLabel: 'Business Impact (Low -> High)',
      allowGuestAdd: true,
      allowGuestUpvote: true,
    };
  } else if (stageType === 'action_register') {
    base.prompt = 'Agreed Actions & Decision Register';
    base.description = 'Capture owners, target dates, and status for commitments made in this workshop.';
    base.boardConfig = {
      allowGuestAdd: true,
      allowGuestUpvote: false,
    };
  } else if (stageType === 'drawing_canvas') {
    base.prompt = title || 'Live Facilitator Architecture & Sketch Canvas';
    base.description = 'Watch live as your facilitator sketches diagrams, flows, and notes.';
    base.durationMinutes = 12;
    base.canvasConfig = {
      backgroundStyle: 'dot_grid',
      defaultColor: '#0F172A',
      defaultStrokeWidth: 4,
    };
  }

  return base;
}

export function resolveVariables(
  text: string,
  values: Record<string, string>,
  fallbackVars: TemplateVariable[] = []
): string {
  if (!text) return '';
  const defaultsMap: Record<string, string> = {};
  for (const v of fallbackVars) {
    defaultsMap[v.key] = v.defaultValue || '';
  }

  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, rawKey: string) => {
    const val = values[rawKey];
    if (val !== undefined && val !== '') return val;
    if (defaultsMap[rawKey]) return defaultsMap[rawKey];
    return `{{${rawKey}}}`;
  });
}

export function resolveStageWithVariables(
  stage: ExerciseStage,
  values: Record<string, string>,
  fallbackVars: TemplateVariable[] = []
): ExerciseStage {
  return {
    ...stage,
    title: resolveVariables(stage.title, values, fallbackVars),
    prompt: resolveVariables(stage.prompt, values, fallbackVars),
    description: resolveVariables(stage.description, values, fallbackVars),
    facilitatorNote: stage.facilitatorNote
      ? resolveVariables(stage.facilitatorNote, values, fallbackVars)
      : '',
    options: (stage.options || []).map((opt) => resolveVariables(opt, values, fallbackVars)),
    fields: (stage.fields || []).map((f) => ({
      ...f,
      label: resolveVariables(f.label, values, fallbackVars),
      prompt: resolveVariables(f.prompt, values, fallbackVars),
    })),
    facilitatorView: stage.facilitatorView
      ? {
          ...stage.facilitatorView,
          notes: resolveVariables(stage.facilitatorView.notes || '', values, fallbackVars),
          privateCue: resolveVariables(stage.facilitatorView.privateCue || '', values, fallbackVars),
          bullets: (stage.facilitatorView.bullets || []).map((b) =>
            resolveVariables(b, values, fallbackVars)
          ),
        }
      : undefined,
    audienceView: stage.audienceView
      ? {
          ...stage.audienceView,
          focusTitle: resolveVariables(stage.audienceView.focusTitle || '', values, fallbackVars),
          focusMessage: resolveVariables(stage.audienceView.focusMessage || '', values, fallbackVars),
        }
      : undefined,
    mediaConfig: stage.mediaConfig
      ? {
          ...stage.mediaConfig,
          caption: resolveVariables(stage.mediaConfig.caption || '', values, fallbackVars),
        }
      : undefined,
    boardConfig: stage.boardConfig
      ? {
          ...stage.boardConfig,
          xAxisLabel: stage.boardConfig.xAxisLabel
            ? resolveVariables(stage.boardConfig.xAxisLabel, values, fallbackVars)
            : undefined,
          yAxisLabel: stage.boardConfig.yAxisLabel
            ? resolveVariables(stage.boardConfig.yAxisLabel, values, fallbackVars)
            : undefined,
          columns: (stage.boardConfig.columns || []).map((c) =>
            resolveVariables(c, values, fallbackVars)
          ),
        }
      : undefined,
    agendaConfig: stage.agendaConfig
      ? {
          ...stage.agendaConfig,
          resumeAtLabel: stage.agendaConfig.resumeAtLabel
            ? resolveVariables(stage.agendaConfig.resumeAtLabel, values, fallbackVars)
            : undefined,
          items: (stage.agendaConfig.items || []).map((it) => ({
            ...it,
            title: resolveVariables(it.title, values, fallbackVars),
          })),
        }
      : undefined,
    canvasConfig: stage.canvasConfig ? { ...stage.canvasConfig } : undefined,
  };
}

export function resolveTemplateExerciseForInstance(
  ex: TemplateExercise,
  values: Record<string, string>,
  fallbackVars: TemplateVariable[] = []
) {
  return {
    order: ex.order,
    title: resolveVariables(ex.title, values, fallbackVars).slice(0, 180),
    purpose: resolveVariables(ex.purpose, values, fallbackVars).slice(0, 2500),
    durationMinutes: Math.max(1, Math.min(480, ex.durationMinutes || 30)),
    primaryOutcome: resolveVariables(ex.primaryOutcome, values, fallbackVars).slice(0, 2500),
    outOfScopeItems: (ex.outOfScopeItems || [])
      .slice(0, 20)
      .map((item) => resolveVariables(item, values, fallbackVars).slice(0, 300)),
    workingCanvasTemplate: resolveVariables(ex.workingCanvasTemplate || '', values, fallbackVars).slice(0, 5000),
    confirmedCanvasText: resolveVariables(ex.workingCanvasTemplate || '', values, fallbackVars).slice(0, 5000),
    isLocked: false,
    stages: (ex.stages || [])
      .slice(0, 60)
      .map((stage) => resolveStageWithVariables(stage, values, fallbackVars)),
    styleOverride: ex.styleOverride || null,
  };
}

export function emptyPublicSummary(): PublicSummary {
  return {
    totalResponses: 0,
    pollCounts: {},
    ratingAverage: 0,
    ratingCounts: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    wordFrequencies: [],
    textHighlights: [],
    structuredBuckets: {},
    consentCounts: { green: 0, amber: 0, red: 0 },
    consentNotes: [],
    qaTopQuestions: [],
    boardItemCount: 0,
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'our', 'are', 'was',
  'were', 'will', 'have', 'has', 'had', 'not', 'but', 'can', 'use', 'more', 'all', 'about',
]);

export function computeStageSummary(
  stage: ExerciseStage | undefined,
  responses: AttendeeResponse[],
  boardItems: BoardItem[] = []
): PublicSummary {
  const summary = emptyPublicSummary();
  if (!stage) return summary;

  const stageResponses = responses.filter((r) => r.stageId === stage.id);
  const stageBoardItems = boardItems.filter((b) => b.stageId === stage.id);
  summary.totalResponses = stageResponses.length + stageBoardItems.length;
  summary.boardItemCount = stageBoardItems.length;

  if (stage.stageType === 'poll') {
    for (const opt of stage.options || []) {
      summary.pollCounts[opt] = 0;
    }
    for (const r of stageResponses) {
      for (const opt of r.selectedOptions || []) {
        summary.pollCounts[opt] = (summary.pollCounts[opt] || 0) + 1;
      }
    }
  } else if (stage.stageType === 'rating') {
    let sum = 0;
    let count = 0;
    for (const r of stageResponses) {
      if (r.ratingValue >= 1 && r.ratingValue <= 5) {
        const key = String(Math.round(r.ratingValue));
        summary.ratingCounts[key] = (summary.ratingCounts[key] || 0) + 1;
        sum += r.ratingValue;
        count += 1;
      }
    }
    summary.ratingAverage = count > 0 ? Number((sum / count).toFixed(2)) : 0;
  } else if (stage.stageType === 'wordcloud') {
    const freq: Record<string, number> = {};
    for (const r of stageResponses) {
      const tokens = (r.textValue || '')
        .split(/[,;\n]+|\s+/)
        .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9\-]/g, ''))
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
      for (const tok of tokens) {
        freq[tok] = (freq[tok] || 0) + 1;
      }
    }
    summary.wordFrequencies = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 35)
      .map(([word, count]) => ({ word, count }));
  } else if (stage.stageType === 'opentext') {
    summary.textHighlights = stageResponses
      .map((r) => r.textValue.trim())
      .filter(Boolean)
      .slice(0, 30);
  } else if (stage.stageType === 'structured_feedback') {
    for (const f of stage.fields || []) {
      summary.structuredBuckets[f.key] = [];
    }
    for (const r of stageResponses) {
      for (const [k, v] of Object.entries(r.structuredValues || {})) {
        const trimmed = String(v || '').trim();
        if (trimmed) {
          if (!summary.structuredBuckets[k]) summary.structuredBuckets[k] = [];
          summary.structuredBuckets[k].push(trimmed);
        }
      }
    }
  } else if (stage.stageType === 'consent_vote') {
    for (const r of stageResponses) {
      if (r.consentVote === 'green') summary.consentCounts.green += 1;
      if (r.consentVote === 'amber') summary.consentCounts.amber += 1;
      if (r.consentVote === 'red') summary.consentCounts.red += 1;
      if (r.consentVote) {
        summary.consentNotes.push({
          vote: r.consentVote,
          participantLabel: r.participantLabel || 'Identified Executive',
          reservationOrObjection: r.reservationOrObjection || '',
          proposedAmendment: r.proposedAmendment || '',
        });
      }
    }
  } else if (stage.stageType === 'qa_queue') {
    summary.qaTopQuestions = [...stageBoardItems]
      .sort((a, b) => b.upvotes - a.upvotes)
      .slice(0, 12)
      .map((q) => ({
        text: q.text,
        upvotes: q.upvotes,
        status: q.status,
        authorLabel: q.authorLabel || 'Attendee',
      }));
  } else if (stage.stageType === 'whiteboard' || stage.stageType === 'matrix_2x2' || stage.stageType === 'action_register') {
    summary.textHighlights = stageBoardItems
      .slice(0, 20)
      .map((item) =>
        item.kind === 'action_item' && item.ownerName
          ? `${item.text} (Owner: ${item.ownerName}${item.dueDate ? `, Due ${item.dueDate}` : ''})`
          : item.text
      );
  }

  return summary;
}

export function buildOfflineFallbackSummaryDeck(params: {
  instance: WorkshopInstance;
  exercises: InstanceExercise[];
  responses: AttendeeResponse[];
  boardItems: BoardItem[];
  canvasBoards?: CanvasBoardSnapshot[];
}): SummarySlide[] {
  const { instance, exercises, responses, boardItems, canvasBoards = [] } = params;
  const slides: SummarySlide[] = [];

  const totalBoard = boardItems.length;
  const totalInteractiveInputs = responses.length + totalBoard;
  const lockedCount = exercises.filter((e) => e.isLocked).length;

  slides.push({
    id: 'slide_1',
    slideNumber: 1,
    layout: 'title',
    kicker: `${instance.customerName} · Data-Direct Workshop Readout`,
    title: instance.title,
    summary: `Facilitated by ${instance.hostName} using blueprint "${instance.sourceTemplateTitle}".`,
    bullets: [
      `Engagement Scope: ${exercises.length} workshop section(s) completed`,
      `Total Live Room Inputs Captured: ${totalInteractiveInputs} (${responses.length} poll/feedback submissions, ${totalBoard} collaborative board items)`,
      `Sponsor Confirmations Locked: ${lockedCount} of ${exercises.length}`,
    ].filter(Boolean),
    metrics: [
      { label: 'Sections Run', value: String(exercises.length), detail: `${lockedCount} confirmed` },
      { label: 'Live Inputs', value: String(totalInteractiveInputs), detail: 'Collected in-room' },
      { label: 'Parking Lot', value: String(instance.parkingLot.length), detail: 'Follow-up items' },
    ],
    callout: `Prepared for ${instance.customerName} executive readout.`,
  });

  // Slide 2: Confirmed Outcomes & Key Decisions
  const confirmedBullets = exercises
    .filter((ex) => ex.confirmedCanvasText?.trim())
    .map((ex) => `${ex.title}: ${ex.confirmedCanvasText.trim().slice(0, 140)}`);

  slides.push({
    id: 'slide_2',
    slideNumber: 2,
    layout: 'executive_summary',
    kicker: 'Confirmed Alignment',
    title: 'Key Outcomes & Working Canvas Decisions',
    summary:
      confirmedBullets.length > 0
        ? 'Confirmed working canvas charters and agreed takeaways across workshop sections.'
        : 'Summary of workshop section goals and recorded outcomes.',
    bullets:
      confirmedBullets.length > 0
        ? confirmedBullets.slice(0, 5)
        : exercises.slice(0, 5).map((ex) => `${ex.title}: ${ex.primaryOutcome || ex.purpose || 'Reviewed live'}`),
    metrics: [],
    callout:
      lockedCount > 0
        ? `${lockedCount} exercise outcome(s) formally locked during the workshop.`
        : 'All draft working canvas notes preserved for follow-up refinement.',
  });

  // Section-by-section findings slides (interactive metrics / themes)
  exercises.forEach((ex) => {
    const interactiveStages = (ex.stages || []).filter((st) => !isNonInteractiveSlideType(st.stageType));
    if (interactiveStages.length === 0) return;

    const bullets: string[] = [];
    const metrics: Array<{ label: string; value: string; detail: string }> = [];

    interactiveStages.forEach((st) => {
      const stSum = computeStageSummary(st, responses, boardItems);
      if (stSum.totalResponses === 0) return;

      if (st.stageType === 'poll') {
        const top = Object.entries(stSum.pollCounts).sort((a, b) => b[1] - a[1])[0];
        if (top) {
          metrics.push({ label: st.title.slice(0, 28), value: `${top[1]} votes`, detail: top[0].slice(0, 32) });
          bullets.push(`Poll "${st.title}": Top choice "${top[0]}" (${top[1]} votes)`);
        }
      } else if (st.stageType === 'rating') {
        metrics.push({
          label: st.title.slice(0, 28),
          value: `${stSum.ratingAverage.toFixed(1)} / 5`,
          detail: `${stSum.totalResponses} ratings`,
        });
        bullets.push(`Alignment Pulse "${st.title}": Average ${stSum.ratingAverage.toFixed(1)} / 5.0`);
      } else if (st.stageType === 'wordcloud' && stSum.wordFrequencies.length > 0) {
        const topWords = stSum.wordFrequencies
          .slice(0, 4)
          .map((w) => `${w.word} (${w.count})`)
          .join(', ');
        bullets.push(`Word Cloud Themes: ${topWords}`);
      } else if (st.stageType === 'consent_vote') {
        const { green, amber, red } = stSum.consentCounts;
        metrics.push({
          label: 'Consent Tally',
          value: `${green}G · ${amber}A · ${red}R`,
          detail: `${green + amber + red} votes`,
        });
        bullets.push(`Consent Vote "${st.title}": ${green} Green, ${amber} Amber, ${red} Red`);
      } else if (st.stageType === 'qa_queue' && stSum.qaTopQuestions?.length) {
        const topQ = stSum.qaTopQuestions[0];
        bullets.push(`Top Q&A (${topQ.upvotes} upvotes): ${topQ.text.slice(0, 120)}`);
      } else if (stSum.textHighlights.length > 0) {
        bullets.push(`${st.title}: ${stSum.textHighlights[0].slice(0, 120)}`);
      }
    });

    if (bullets.length > 0 || metrics.length > 0) {
      const nextNum = slides.length + 1;
      slides.push({
        id: `slide_${nextNum}`,
        slideNumber: nextNum,
        layout: 'exercise_findings',
        kicker: `Section Findings · ${ex.title}`,
        title: ex.title,
        summary: ex.purpose || 'Synthesized room responses and collaborative activity highlights.',
        bullets: bullets.slice(0, 5),
        metrics: metrics.slice(0, 3),
        callout: ex.confirmedCanvasText ? ex.confirmedCanvasText.slice(0, 220) : '',
      });
    }
  });

  // Collaborative Q&A, 2x2 Matrix & Action Register slide if present
  const qaItems = boardItems.filter((b) => b.kind === 'qa_question').sort((a, b) => b.upvotes - a.upvotes);
  const matrixWins = boardItems.filter((b) => b.kind === 'matrix_card' && b.y >= 50);
  const actionItems = boardItems.filter((b) => b.kind === 'action_item');

  if (qaItems.length > 0 || matrixWins.length > 0 || actionItems.length > 0) {
    const nextNum = slides.length + 1;
    const bullets: string[] = [];
    qaItems.slice(0, 2).forEach((q) =>
      bullets.push(`Q&A (${q.upvotes} votes · ${q.status}): ${q.text.slice(0, 110)}`)
    );
    matrixWins.slice(0, 2).forEach((m) =>
      bullets.push(`High-Impact Priority (Impact ${Math.round(m.y)}/100, Effort ${Math.round(m.x)}/100): ${m.text.slice(0, 100)}`)
    );
    actionItems.slice(0, 3).forEach((a) =>
      bullets.push(
        `Action [${a.status}]: ${a.text.slice(0, 95)}${a.ownerName ? ` — Owner: ${a.ownerName}` : ''}`
      )
    );

    slides.push({
      id: `slide_${nextNum}`,
      slideNumber: nextNum,
      layout: 'decision_register',
      kicker: 'Collaboration & Commitments',
      title: 'Q&A Highlights, Priorities & Action Register',
      summary: 'Key questions, high-impact matrix candidates, and agreed ownership.',
      bullets: bullets.slice(0, 6),
      metrics: [
        { label: 'Q&A Questions', value: String(qaItems.length), detail: `${qaItems.filter((q) => q.status === 'answered').length} answered` },
        { label: '2×2 Cards', value: String(boardItems.filter((b) => b.kind === 'matrix_card').length), detail: `${matrixWins.length} high-impact` },
        { label: 'Action Items', value: String(actionItems.length), detail: `${actionItems.filter((a) => a.status === 'agreed').length} agreed` },
      ],
      callout: 'Export to PowerPoint (.pptx) for immediate stakeholder circulation.',
    });
  }

  // Facilitator Drawing Canvas Snapshots
  canvasBoards
    .filter((cb) => Boolean(cb.snapshotUrl))
    .slice(0, 6)
    .forEach((cb) => {
      const nextNum = slides.length + 1;
      slides.push({
        id: `slide_${nextNum}`,
        slideNumber: nextNum,
        layout: 'exercise_findings',
        kicker: 'Facilitator Drawing Canvas Capture',
        title: cb.stageTitle || 'Live Architecture & Workshop Sketch',
        summary: 'Captured directly from the live facilitator drawing canvas.',
        bullets: [],
        metrics: [],
        callout: 'Embedded at 16:9 resolution in the PowerPoint (.pptx) export.',
        imageDataUrl: cb.snapshotUrl,
        imageCaption: cb.stageTitle || 'Facilitator Sketch',
      });
    });

  // Final Next Steps & Parking Lot slide
  const finalNum = slides.length + 1;
  slides.push({
    id: `slide_${finalNum}`,
    slideNumber: finalNum,
    layout: 'next_steps',
    kicker: 'Closing & Next Steps',
    title: 'Parking Lot & Downstream Follow-Up',
    summary: 'Out-of-scope discoveries and immediate post-workshop cadence.',
    bullets:
      instance.parkingLot.length > 0
        ? instance.parkingLot.slice(0, 5).map((p) => `[${p.category}] ${p.text}`)
        : [
            'Circulate exported Executive Summary (.pptx) to workshop sponsors',
            'Review locked working canvas decisions and confirm action owners',
            'Schedule technical architecture follow-up on open discovery threads',
          ],
    metrics: [],
    callout: `Thank you for partnering with OpenText Enterprise Architecture — ${instance.customerName}.`,
  });

  return slides;
}

export function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 1;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = hexLuminance(hexA);
  const l2 = hexLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function ensureAccessibleTheme(theme?: Partial<WorkshopStyleTheme> | null): WorkshopStyleTheme {
  const merged: WorkshopStyleTheme = {
    ...DEFAULT_WORKSHOP_THEME,
    ...(theme || {}),
  };
  const bg = merged.surfaceColor || merged.backgroundColor || '#FFFFFF';
  // Guarantee WCAG AA contrast for text & primary button ink
  if (contrastRatio(merged.textColor, bg) < 4.5) {
    merged.textColor = hexLuminance(bg) > 0.45 ? '#0F172A' : '#F8FAFC';
  }
  if (contrastRatio(merged.mutedTextColor, bg) < 3.5) {
    merged.mutedTextColor = hexLuminance(bg) > 0.45 ? '#475569' : '#CBD5E1';
  }
  if (contrastRatio(merged.primaryColor, bg) < 2.2) {
    merged.primaryColor = hexLuminance(bg) > 0.45 ? '#0B5FFF' : '#60A5FA';
  }
  return merged;
}

export function formatSummaryDeckMarkdown(instance: WorkshopInstance): string {
  const lines: string[] = [];
  lines.push(`# ${instance.title} — Executive Summary`);
  lines.push(`**Customer:** ${instance.customerName}`);
  lines.push(`**Facilitator:** ${instance.hostName}`);
  lines.push(`**Template:** ${instance.sourceTemplateTitle}`);
  lines.push('');

  for (const slide of instance.summaryDeck || []) {
    lines.push('---');
    lines.push('');
    if (slide.kicker) lines.push(`*${slide.kicker}*`);
    lines.push(`## ${slide.slideNumber}. ${slide.title}`);
    if (slide.summary) {
      lines.push('');
      lines.push(slide.summary);
    }
    if (slide.metrics?.length) {
      lines.push('');
      lines.push('| Metric | Value | Detail |');
      lines.push('|---|---|---|');
      for (const m of slide.metrics) {
        lines.push(`| ${m.label} | ${m.value} | ${m.detail} |`);
      }
    }
    if (slide.bullets?.length) {
      lines.push('');
      for (const b of slide.bullets) {
        lines.push(`- ${b}`);
      }
    }
    if (slide.imageDataUrl) {
      lines.push('');
      lines.push(`*[Embedded Drawing Canvas: ${slide.imageCaption || slide.title} — exported in PPTX/PDF]*`);
    }
    if (slide.callout) {
      lines.push('');
      lines.push(`> ${slide.callout}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
