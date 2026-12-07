import type {
  AttendeeResponse,
  ExerciseStage,
  PublicSummary,
  TemplateExercise,
  TemplateVariable,
  WorkshopInstance,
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
      .slice(0, 20)
      .map((stage) => resolveStageWithVariables(stage, values, fallbackVars)),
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
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'our', 'are', 'was',
  'were', 'will', 'have', 'has', 'had', 'not', 'but', 'can', 'use', 'more', 'all', 'about',
]);

export function computeStageSummary(
  stage: ExerciseStage | undefined,
  responses: AttendeeResponse[]
): PublicSummary {
  const summary = emptyPublicSummary();
  if (!stage) return summary;

  const stageResponses = responses.filter((r) => r.stageId === stage.id);
  summary.totalResponses = stageResponses.length;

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
  }

  return summary;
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
    if (slide.callout) {
      lines.push('');
      lines.push(`> ${slide.callout}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
