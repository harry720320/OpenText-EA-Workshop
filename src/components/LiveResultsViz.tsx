import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, MinusCircle, Star } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { ExerciseStage, PublicSummary } from '../types/workshop';

interface LiveResultsVizProps {
  stage: ExerciseStage;
  summary: PublicSummary;
  compact?: boolean;
}

const COVER_ACCENT_IMG = '/src/assets/images/workshop_executive_cover_1796511566255.jpg';

export function LiveResultsViz({ stage, summary, compact = false }: LiveResultsVizProps) {
  const prefersReducedMotion = useReducedMotion();
  const [imgFailed, setImgFailed] = useState(false);

  if (stage.stageType === 'facilitator_slide' || stage.stageType === 'presentation_slide') {
    const bullets = stage.facilitatorView?.bullets?.filter(Boolean) || [];
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-8 p-6 space-y-2.5 flex flex-col justify-center">
          <p className="text-xs font-semibold text-[#0B5FFF]">Presentation Briefing</p>
          {bullets.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-slate-800 list-disc pl-4">
              {bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          ) : (
            <p className="text-base text-slate-800 leading-relaxed whitespace-pre-wrap">
              {stage.description || stage.prompt}
            </p>
          )}
        </div>
        <div className="md:col-span-4 relative min-h-[140px] bg-gradient-to-br from-slate-100 to-blue-50 border-t md:border-t-0 md:border-l border-slate-200">
          {!imgFailed && (
            <img
              src={COVER_ACCENT_IMG}
              alt="Executive boardroom framing visual"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      </div>
    );
  }

  if (stage.stageType === 'agenda_break') {
    return (
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
        <p className="font-semibold text-[#0B5FFF]">
          {stage.agendaConfig?.mode === 'break' ? 'Break Transition' : 'Workshop Agenda'}
        </p>
        {(stage.agendaConfig?.items || []).map((it, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3 py-1 border-b border-slate-200/60 last:border-0">
            <span className="font-medium text-slate-800">
              {it.time ? `${it.time} · ` : ''}{it.title}
            </span>
            <span className="font-mono text-slate-500">{it.durationMinutes}m</span>
          </div>
        ))}
      </div>
    );
  }

  if (stage.stageType === 'media_slide') {
    return (
      <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
        {stage.mediaConfig?.url && stage.mediaConfig.kind !== 'video' && (
          <img
            src={stage.mediaConfig.url}
            alt={stage.mediaConfig.altText || stage.title}
            className="max-h-56 rounded-lg border border-slate-200 object-contain bg-white"
          />
        )}
        <p className="text-slate-700">{stage.mediaConfig?.caption || stage.description || stage.prompt}</p>
      </div>
    );
  }

  if (stage.stageType === 'qa_queue' && (summary.qaTopQuestions || []).length > 0) {
    return (
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {(summary.qaTopQuestions || []).map((q, idx) => (
          <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{q.text}</p>
              <p className="text-[11px] text-slate-500">{q.authorLabel} · {q.status}</p>
            </div>
            <span className="font-mono font-semibold text-[#0B5FFF] shrink-0">{q.upvotes} votes</span>
          </div>
        ))}
      </div>
    );
  }

  if (
    (stage.stageType === 'whiteboard' ||
      stage.stageType === 'matrix_2x2' ||
      stage.stageType === 'action_register') &&
    summary.textHighlights.length > 0
  ) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
        {summary.textHighlights.map((txt, idx) => (
          <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800">
            {txt}
          </div>
        ))}
      </div>
    );
  }

  if (summary.totalResponses === 0) {
    return (
      <div className="p-10 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center space-y-1.5">
        <p className="text-sm font-semibold text-slate-800">Waiting for live room input</p>
        <p className="text-xs text-slate-500">
          Responses submitted via the QR code or 6-character join code appear here in real time.
        </p>
      </div>
    );
  }

  if (stage.stageType === 'poll') {
    const entries = Object.entries(summary.pollCounts).sort((a, b) => b[1] - a[1]);
    const totalVotes = entries.reduce((acc, [, count]) => acc + count, 0) || 1;
    const topCount = entries[0]?.[1] || 0;
    return (
      <div className="space-y-4">
        {entries.map(([option, count], idx) => {
          const pct = Math.round((count / totalVotes) * 100);
          const isLeader = count > 0 && count === topCount;
          return (
            <div
              key={option}
              className={`p-3.5 rounded-xl border transition-colors ${
                isLeader
                  ? 'border-[#0B5FFF]/35 bg-[#0B5FFF]/4'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-4 text-sm mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-xs tabular-nums shrink-0 ${
                      isLeader ? 'text-[#0B5FFF] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span
                    className={`truncate ${
                      isLeader ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                    }`}
                  >
                    {option}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-800 tabular-nums shrink-0 font-semibold">
                  {count} · {pct}%
                </span>
              </div>
              <div className="h-3 w-full bg-slate-100 rounded-md overflow-hidden">
                <motion.div
                  initial={prefersReducedMotion ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  style={{ width: `${pct}%`, transformOrigin: 'left' }}
                  className={`h-full rounded-md ${
                    isLeader ? 'bg-[#0B5FFF]' : 'bg-[#0B5FFF]/50'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (stage.stageType === 'rating') {
    const maxCount = Math.max(
      1,
      ...Object.values(summary.ratingCounts).map((c) => Number(c) || 0)
    );
    return (
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-4 p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
          <p className="text-xs font-medium text-slate-500">Room Alignment Index</p>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-5xl font-bold text-slate-900 tabular-nums">
              {summary.ratingAverage.toFixed(1)}
            </span>
            <span className="text-sm text-slate-500 font-mono">/ 5.0</span>
          </div>
          <div className="flex items-center gap-1 pt-1 text-[#0B5FFF]">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 ${
                  n <= Math.round(summary.ratingAverage) ? 'fill-[#0B5FFF]' : 'text-slate-300'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="md:col-span-8 space-y-2.5">
          {['5', '4', '3', '2', '1'].map((starKey) => {
            const count = summary.ratingCounts[starKey] || 0;
            const width = Math.round((count / maxCount) * 100);
            return (
              <div key={starKey} className="flex items-center gap-3 text-xs">
                <span className="w-8 font-mono text-slate-600 tabular-nums">{starKey} ★</span>
                <div className="flex-1 h-3 bg-slate-100 rounded-md overflow-hidden">
                  <div
                    className="h-full bg-[#0B5FFF] rounded-md transition-all duration-300"
                    style={{ width: `${width}%` }}
                  />
                </div>
                <span className="w-8 text-right font-mono text-slate-700 font-medium tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (stage.stageType === 'wordcloud') {
    const maxFreq = Math.max(1, ...(summary.wordFrequencies || []).map((w) => w.count));
    return (
      <div className="p-8 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
        {summary.wordFrequencies.map((item) => {
          const ratio = item.count / maxFreq;
          const sizeClass =
            ratio > 0.75
              ? 'text-3xl font-bold text-[#0B5FFF]'
              : ratio > 0.45
              ? 'text-xl font-semibold text-slate-900'
              : 'text-sm font-medium text-slate-600';
          return (
            <span key={item.word} className={`${sizeClass} leading-none`}>
              {item.word}
              <span className="ml-1 text-[11px] font-mono text-slate-400 tabular-nums">
                ({item.count})
              </span>
            </span>
          );
        })}
      </div>
    );
  }

  if (stage.stageType === 'opentext') {
    return (
      <div
        className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3 max-h-80 overflow-y-auto pr-1`}
      >
        {summary.textHighlights.map((txt, idx) => (
          <div
            key={idx}
            className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 leading-relaxed"
          >
            {txt}
          </div>
        ))}
      </div>
    );
  }

  if (stage.stageType === 'structured_feedback') {
    const fields = stage.fields?.length
      ? stage.fields
      : Object.keys(summary.structuredBuckets).map((k) => ({
          key: k,
          label: k.toUpperCase(),
          prompt: '',
        }));

    return (
      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2 lg:grid-cols-3'} gap-3.5`}>
        {fields.map((f) => {
          const items = summary.structuredBuckets[f.key] || [];
          return (
            <div
              key={f.key}
              className="border border-slate-200 rounded-xl bg-slate-50/60 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900 border-b border-slate-200/80 pb-2">
                <span>{f.label}</span>
                <span className="font-mono text-[#0B5FFF] tabular-nums">{items.length}</span>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-slate-400">No entries yet</p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-800 leading-relaxed max-h-48 overflow-y-auto">
                  {items.map((entry, idx) => (
                    <li key={idx} className="pb-2 border-b border-slate-200/60 last:border-0">
                      {entry}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (stage.stageType === 'consent_vote') {
    const { green, amber, red } = summary.consentCounts;
    const totalConsent = green + amber + red;
    const greenPct = totalConsent ? Math.round((green / totalConsent) * 100) : 0;
    const amberPct = totalConsent ? Math.round((amber / totalConsent) * 100) : 0;
    const redPct = totalConsent ? Math.max(0, 100 - greenPct - amberPct) : 0;
    const notesWithDetails = summary.consentNotes.filter(
      (n) => n.reservationOrObjection || n.proposedAmendment
    );

    return (
      <div className="space-y-4">
        {totalConsent > 0 && (
          <div className="h-3 w-full rounded-md overflow-hidden bg-slate-100 flex">
            {greenPct > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${greenPct}%` }} />}
            {amberPct > 0 && <div className="bg-amber-500 h-full" style={{ width: `${amberPct}%` }} />}
            {redPct > 0 && <div className="bg-red-500 h-full" style={{ width: `${redPct}%` }} />}
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70">
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>GREEN (Support)</span>
            </div>
            <p className="font-display text-3xl font-bold text-emerald-900 mt-2 tabular-nums">
              {green}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70">
            <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
              <MinusCircle className="w-4 h-4" />
              <span>AMBER (Reservation)</span>
            </div>
            <p className="font-display text-3xl font-bold text-amber-900 mt-2 tabular-nums">
              {amber}
            </p>
          </div>
          <div className="p-4 rounded-xl border border-red-200 bg-red-50/70">
            <div className="flex items-center gap-2 text-red-800 text-xs font-semibold">
              <AlertCircle className="w-4 h-4" />
              <span>RED (Objection)</span>
            </div>
            <p className="font-display text-3xl font-bold text-red-900 mt-2 tabular-nums">
              {red}
            </p>
          </div>
        </div>

        {notesWithDetails.length > 0 && (
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white max-h-56 overflow-y-auto">
            {notesWithDetails.map((n, idx) => (
              <div key={idx} className="p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{n.participantLabel}</span>
                  <span
                    className={`font-medium ${
                      n.vote === 'red' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {n.vote.toUpperCase()}
                  </span>
                </div>
                {n.reservationOrObjection && (
                  <p className="text-slate-700">{n.reservationOrObjection}</p>
                )}
                {n.proposedAmendment && (
                  <p className="text-slate-500">Proposed amendment: {n.proposedAmendment}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
}
