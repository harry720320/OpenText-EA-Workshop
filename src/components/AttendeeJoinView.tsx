import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MinusCircle,
  QrCode,
  Send,
  Star,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { lookupJoinCode, submitAttendeeResponse } from '../lib/firestoreService';
import type { LiveSession } from '../types/workshop';
import { LiveResultsViz } from './LiveResultsViz';

interface AttendeeJoinViewProps {
  initialSessionId?: string | null;
  onBackToPortal?: () => void;
}

const STAGE_BACKDROP_IMG = '/src/assets/images/workshop_stage_backdrop_1796511565661.jpg';

export function AttendeeJoinView({ initialSessionId, onBackToPortal }: AttendeeJoinViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [backdropError, setBackdropError] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(initialSessionId || null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [session, setSession] = useState<LiveSession | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);

  // Submission states
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [ratingValue, setRatingValue] = useState<number>(0);
  const [textValue, setTextValue] = useState('');
  const [structuredValues, setStructuredValues] = useState<Record<string, string>>({});
  const [consentVote, setConsentVote] = useState<'' | 'green' | 'amber' | 'red'>('');
  const [participantLabel, setParticipantLabel] = useState('');
  const [reservationOrObjection, setReservationOrObjection] = useState('');
  const [proposedAmendment, setProposedAmendment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedStages, setSubmittedStages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!sessionId) return;
    setLookupError(null);
    const unsub = onSnapshot(
      doc(db, 'liveSessions', sessionId),
      (snap) => {
        if (!snap.exists()) {
          setLookupError('Workshop session not found. Check the link or enter a 6-character Join Code.');
          setSession(null);
          return;
        }
        const data = { id: snap.id, ...(snap.data() as Omit<LiveSession, 'id'>) };
        setLookupError(null);
        setSession(data);
        setSessionEnded(!data.isActive);
      },
      (err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
          setSession(null);
          setSessionEnded(true);
          setLookupError('This live workshop session has ended or is no longer open to guests.');
        } else {
          setSession(null);
          setLookupError(msg || 'Unable to connect to this live workshop session.');
        }
      }
    );
    return unsub;
  }, [sessionId]);

  const handleResetToJoinCode = () => {
    setSessionId(null);
    setSession(null);
    setSessionEnded(false);
    setLookupError(null);
    window.history.replaceState({}, '', '/join');
  };

  // Reset form inputs when host advances to a new stage
  const stageKey = session ? `${session.id}_${session.activeStageId}` : '';
  useEffect(() => {
    setSelectedOptions([]);
    setRatingValue(0);
    setTextValue('');
    setStructuredValues({});
    setConsentVote('');
    setReservationOrObjection('');
    setProposedAmendment('');
    setSubmitError(null);
  }, [stageKey]);

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookingUp(true);
    setLookupError(null);
    try {
      const result = await lookupJoinCode(joinCodeInput);
      if (!result) {
        setLookupError('Invalid join code. Please check the 6-character code on the presentation screen.');
        return;
      }
      if (!result.isActive) {
        setLookupError('This workshop session has ended.');
        return;
      }
      setSessionId(result.sessionId);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to join workshop.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const stage = session.activeStage;
    if (stage.stageType === 'facilitator_slide') return;
    setSubmitError(null);

    if (stage.stageType === 'poll') {
      const hasOptions = (stage.options || []).length > 0;
      if (hasOptions && selectedOptions.length === 0) {
        setSubmitError('Please select at least one option.');
        return;
      }
      if (!hasOptions && !textValue.trim()) {
        setSubmitError('Please enter your response before submitting.');
        return;
      }
    }
    if (stage.stageType === 'rating' && ratingValue < 1) {
      setSubmitError('Please select a rating from 1 to 5.');
      return;
    }
    if ((stage.stageType === 'wordcloud' || stage.stageType === 'opentext') && !textValue.trim()) {
      setSubmitError('Please enter your response before submitting.');
      return;
    }
    if (stage.stageType === 'structured_feedback') {
      const hasAny = Object.values(structuredValues).some((v) => String(v || '').trim().length > 0);
      if (!hasAny) {
        setSubmitError('Please complete at least one feedback field.');
        return;
      }
    }
    if (stage.stageType === 'consent_vote') {
      if (!consentVote) {
        setSubmitError('Please select Green, Amber, or Red.');
        return;
      }
      if (!stage.isAnonymous && !participantLabel.trim()) {
        setSubmitError('Please enter your name or executive role for the consent record.');
        return;
      }
      if (consentVote === 'amber' && !reservationOrObjection.trim()) {
        setSubmitError('Amber vote requires recording your reservation.');
        return;
      }
      if (consentVote === 'red' && (!reservationOrObjection.trim() || !proposedAmendment.trim())) {
        setSubmitError('Red vote requires both the material objection and a proposed amendment.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await submitAttendeeResponse({
        sessionId: session.id,
        instanceId: session.instanceId,
        exerciseId: session.activeExerciseId,
        stageId: session.activeStageId,
        stageType: stage.stageType,
        isAnonymous: stage.isAnonymous,
        participantLabel: stage.isAnonymous ? '' : participantLabel.trim(),
        selectedOptions:
          stage.stageType === 'poll' && (stage.options || []).length === 0 && textValue.trim()
            ? [textValue.trim().slice(0, 200)]
            : selectedOptions,
        ratingValue,
        textValue,
        structuredValues,
        consentVote,
        reservationOrObjection,
        proposedAmendment,
      });
      setSubmittedStages((prev) => ({ ...prev, [stageKey]: true }));
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Submission failed. The host may have moved stages.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Join Code Entry Screen
  if (!sessionId) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-6">
        <header className="max-w-lg w-full mx-auto flex items-center justify-between">
          <span className="font-display text-base font-bold text-slate-900">
            OpenText Workshop Join
          </span>
          {onBackToPortal && (
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Architect Portal
            </button>
          )}
        </header>

        <main className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="w-11 h-11 rounded-lg bg-[#0B5FFF]/10 text-[#0B5FFF] flex items-center justify-center">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Join Live Workshop
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Enter the 6-character Join Code shown on the presentation screen.
            </p>
          </div>

          {lookupError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {lookupError}
            </div>
          )}

          <form onSubmit={handleJoinByCode} className="space-y-4">
            <input
              type="text"
              required
              maxLength={12}
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. 7K3M9Q"
              className="w-full px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.25em] text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
            />
            <button
              type="submit"
              disabled={lookingUp || joinCodeInput.trim().length < 6}
              className="w-full py-3 text-sm font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-50 transition-colors"
            >
              {lookingUp ? 'Connecting...' : 'Join Session'}
            </button>
          </form>
        </main>

        <footer className="max-w-lg w-full mx-auto text-center text-xs text-slate-400">
          OpenText Enterprise Architect Team
        </footer>
      </div>
    );
  }

  if (!session) {
    if (lookupError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
            <h1 className="font-display text-lg font-bold text-slate-900">
              {sessionEnded ? 'Workshop Session Unavailable' : 'Session Not Found'}
            </h1>
            <p className="text-sm text-slate-600">{lookupError}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetToJoinCode}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1]"
              >
                Enter Join Code
              </button>
              {onBackToPortal && (
                <button
                  type="button"
                  onClick={onBackToPortal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Back to Portal
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B5FFF]" />
          <span>Connecting to live workshop...</span>
        </div>
      </div>
    );
  }

  const stage = session.activeStage;
  const hasSubmittedThisStage = Boolean(submittedStages[stageKey]);
  const structuredFields =
    stage.fields && stage.fields.length > 0
      ? stage.fields
      : [{ key: 'feedback', label: 'Your Feedback', prompt: 'Share your input for this stage.' }];

  return (
    <div className="min-h-screen bg-[#0B1221] flex flex-col">
      <header className="relative overflow-hidden bg-[#070D1B] border-b border-white/10 px-5 py-4">
        {!backdropError && (
          <img
            src={STAGE_BACKDROP_IMG}
            alt="Workshop session header backdrop"
            referrerPolicy="no-referrer"
            onError={() => setBackdropError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D1B]/95 via-[#0A152C]/85 to-[#070D1B]/95 pointer-events-none" />

        <div className="relative z-10 max-w-xl mx-auto flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-300 truncate">{session.customerName}</p>
            <p className="font-display text-sm font-semibold text-white truncate">
              {session.workshopTitle}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
              {session.joinCode}
            </span>
            <button
              type="button"
              onClick={handleResetToJoinCode}
              className="text-xs font-medium text-slate-300 hover:text-white"
            >
              Switch
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto p-5 space-y-5">
        {sessionEnded ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-lg">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <h1 className="font-display text-xl font-bold text-slate-900">
              Workshop Session Concluded
            </h1>
            <p className="text-sm text-slate-600">
              Thank you for your participation. The facilitator has closed this live session.
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={stageKey}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5"
            >
              {/* Active Stage Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl">
                <div className="text-xs text-slate-500 flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <span className="truncate font-medium text-slate-700">
                    {session.activeExerciseTitle}
                  </span>
                  <span className="shrink-0 font-medium text-[#0B5FFF]">
                    {stage.isAnonymous ? 'Anonymous' : 'Identified'}
                  </span>
                </div>

                <h1 className="font-display text-xl font-bold text-slate-900 text-balance leading-snug">
                  {stage.prompt || stage.title}
                </h1>

                {stage.description && (
                  <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {stage.description}
                  </p>
                )}

              {stage.stageType === 'facilitator_slide' ? (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Presentation Slide Only — No Input Needed Yet
                  </p>
                  <p>
                    The facilitator is currently briefing this slide. Interactive input controls
                    will appear here automatically as soon as the host advances to the next stage.
                  </p>
                  {session.workingCanvasLive && (
                    <p className="font-mono text-slate-700 whitespace-pre-wrap pt-2 border-t border-slate-200">
                      {session.workingCanvasLive}
                    </p>
                  )}
                </div>
              ) : !session.acceptingResponses ? (
                <div className="p-4 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                  Responses are currently paused by the facilitator.
                </div>
              ) : hasSubmittedThisStage ? (
                <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-semibold">Response recorded</p>
                    <p className="text-emerald-800">
                      Your screen updates automatically when the facilitator advances stages.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitResponse} className="space-y-4 pt-2">
                  {submitError && (
                    <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                      {submitError}
                    </div>
                  )}

                  {/* POLL */}
                  {stage.stageType === 'poll' && (
                    <div className="space-y-2.5">
                      {(stage.options || []).length > 0 ? (
                        (stage.options || []).map((opt) => {
                          const checked = selectedOptions.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                if (stage.allowMultiple) {
                                  setSelectedOptions((prev) =>
                                    prev.includes(opt)
                                      ? prev.filter((o) => o !== opt)
                                      : [...prev, opt]
                                  );
                                } else {
                                  setSelectedOptions([opt]);
                                }
                              }}
                              className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-colors min-h-[48px] ${
                                checked
                                  ? 'border-[#0B5FFF] bg-[#0B5FFF]/5 text-[#0B5FFF]'
                                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })
                      ) : (
                        <textarea
                          rows={3}
                          value={textValue}
                          onChange={(e) => setTextValue(e.target.value)}
                          placeholder="Enter your choice or perspective..."
                          className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0B5FFF]"
                        />
                      )}
                    </div>
                  )}

                  {/* RATING */}
                  {stage.stageType === 'rating' && (
                    <div className="flex items-center justify-between gap-2 py-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRatingValue(n)}
                          className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-colors min-h-[56px] ${
                            ratingValue >= n
                              ? 'border-[#0B5FFF] bg-[#0B5FFF]/5 text-[#0B5FFF]'
                              : 'border-slate-200 bg-white text-slate-400'
                          }`}
                        >
                          <Star className={`w-5 h-5 ${ratingValue >= n ? 'fill-[#0B5FFF]' : ''}`} />
                          <span className="font-mono text-xs font-semibold">{n}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* WORD CLOUD */}
                  {stage.stageType === 'wordcloud' && (
                    <div>
                      <input
                        type="text"
                        value={textValue}
                        onChange={(e) => setTextValue(e.target.value)}
                        placeholder="Enter 1–3 concise keywords (comma separated)..."
                        className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0B5FFF]"
                      />
                    </div>
                  )}

                  {/* OPEN TEXT */}
                  {stage.stageType === 'opentext' && (
                    <div>
                      <textarea
                        rows={4}
                        value={textValue}
                        onChange={(e) => setTextValue(e.target.value)}
                        placeholder="Share your perspective..."
                        className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0B5FFF]"
                      />
                    </div>
                  )}

                  {/* STRUCTURED FEEDBACK (Keep / Change / Remove / Missing / Prioritise) */}
                  {stage.stageType === 'structured_feedback' && (
                    <div className="space-y-3.5">
                      {structuredFields.map((f) => (
                        <div key={f.key} className="space-y-1">
                          <label className="block text-xs font-semibold text-slate-800">
                            {f.label}
                          </label>
                          {f.prompt && <p className="text-xs text-slate-500">{f.prompt}</p>}
                          <textarea
                            rows={2}
                            value={structuredValues[f.key] || ''}
                            onChange={(e) =>
                              setStructuredValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* CONSENT VOTE (Green / Amber / Red) */}
                  {stage.stageType === 'consent_vote' && (
                    <div className="space-y-4">
                      {!stage.isAnonymous && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Your Name / Role (Identified Consent Record) *
                          </label>
                          <input
                            type="text"
                            required
                            value={participantLabel}
                            onChange={(e) => setParticipantLabel(e.target.value)}
                            placeholder="e.g., Jane Smith — VP Operations"
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setConsentVote('green')}
                          className={`py-3 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 min-h-[64px] ${
                            consentVote === 'green'
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          <span>GREEN</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConsentVote('amber')}
                          className={`py-3 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 min-h-[64px] ${
                            consentVote === 'amber'
                              ? 'border-amber-500 bg-amber-50 text-amber-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <MinusCircle className="w-5 h-5 text-amber-600" />
                          <span>AMBER</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConsentVote('red')}
                          className={`py-3 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 min-h-[64px] ${
                            consentVote === 'red'
                              ? 'border-red-500 bg-red-50 text-red-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <AlertCircle className="w-5 h-5 text-red-600" />
                          <span>RED</span>
                        </button>
                      </div>

                      {(consentVote === 'amber' || consentVote === 'red') && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {consentVote === 'amber'
                              ? 'Recorded Reservation *'
                              : 'Specific Material Objection / Risk *'}
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={reservationOrObjection}
                            onChange={(e) => setReservationOrObjection(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      )}

                      {consentVote === 'red' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Proposed Amendment That Resolves Objection *
                          </label>
                          <textarea
                            rows={2}
                            required
                            value={proposedAmendment}
                            onChange={(e) => setProposedAmendment(e.target.value)}
                            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-medium text-white bg-[#0B5FFF] rounded-xl hover:bg-[#094CD1] disabled:opacity-60 min-h-[48px]"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'Submitting...' : 'Submit Response'}
                  </button>
                </form>
              )}
            </div>

            {/* Live Shared Summary (when host enables Display Summary to Attendees) */}
            {session.showResultsToAttendees && stage.stageType !== 'facilitator_slide' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-lg">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">Live Room Summary</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {session.publicSummary.totalResponses} responses
                  </span>
                </div>
                <LiveResultsViz stage={stage} summary={session.publicSummary} compact={true} />
              </div>
            )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}
