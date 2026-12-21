import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown, fallback: string): { status: number; message: string } {
  const errObj = err as { status?: unknown; message?: unknown } | null;
  const raw = err instanceof Error ? err.message : String(err || fallback);
  let status = typeof errObj?.status === 'number' ? errObj.status : 500;
  let message = raw || fallback;

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed?.error?.code && typeof parsed.error.code === 'number') {
        status = parsed.error.code;
      }
      if (parsed?.error?.message) {
        message = String(parsed.error.message).trim();
      }
    } catch {
      // keep raw message
    }
  }

  if (status === 402 || message.includes('prepayment credits are depleted')) {
    status = 402;
    message =
      'Gemini API prepayment credits are depleted for the active project. Add credits at https://ai.studio/projects or select a funded API key in Settings > Secrets.';
  } else if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    status = 429;
    message =
      'Gemini API rate limit or quota exceeded. Please wait a moment and retry, or check your API key tier in Settings > Secrets.';
  } else if (
    status === 403 ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID')
  ) {
    status = status === 400 ? 400 : 403;
    message =
      'Gemini API key is invalid or lacks permission. Please verify your active key in Settings > Secrets.';
  }

  return { status, message };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

/**
 * POST /api/ai/parse-markdown
 * Converts a Markdown workshop/exercise document into a structured, parameterized
 * WorkshopTemplate (or single Exercise) with template variables ({{key}}) and
 * multi-stage interactive facilitation steps.
 */
app.post('/api/ai/parse-markdown', async (req, res) => {
  try {
    const { markdown, mode } = req.body as { markdown?: string; mode?: 'workshop' | 'exercise' };
    if (!markdown || typeof markdown !== 'string' || markdown.trim().length < 10) {
      return res.status(400).json({ error: 'Please provide Markdown content (minimum 10 characters).' });
    }
    if (markdown.length > 60000) {
      return res.status(400).json({ error: 'Markdown input exceeds the 60,000 character limit.' });
    }

    const ai = getGeminiClient();
    const parseMode = mode === 'exercise' ? 'exercise' : 'workshop';

    const systemInstruction = `You are an OpenText Enterprise Architect Workshop Designer.
Convert the provided Markdown document into a structured, reusable Workshop Template JSON object.

Key rules:
1. Identify customizable customer-specific parameters (such as customer name, workshop date, executive sponsor, pre-work hypothesis, pre-work themes, target time horizon) and define them in the "variables" array with clean snake_case keys (e.g., "customer_name", "prework_hypothesis", "executive_sponsor", "time_horizon").
2. Use {{variable_key}} placeholders inside exercise prompts, descriptions, and workingCanvasTemplate wherever customer-specific text belongs, and put realistic example values from the Markdown in each variable's "defaultValue". Always include at least "customer_name" in variables.
3. Support rich multi-format workshop pages inside each exercise using ONLY these valid stageType values:
   - "presentation_slide": presentation/framing slide with bullets and speaker notes.
   - "agenda_break": workshop agenda roadmap or timed coffee break transition.
   - "media_slide": visual diagram, architecture graphic, or video walkthrough slide.
   - "qa_queue": moderated live Q&A queue with attendee upvoting.
   - "whiteboard": interactive color-coded sticky-note whiteboard canvas with zones/columns.
   - "drawing_canvas": facilitator freehand drawing & sketching canvas (pen, highlighter, shapes, text, eraser) streamed live to attendees.
   - "matrix_2x2": 2x2 prioritization matrix (Impact vs Effort).
   - "action_register": agreed action item & decision register (Owner, Due Date, Status).
   - "poll": single or multi-choice vote with concise options.
   - "rating": 1-5 scale assessment.
   - "wordcloud": short-phrase keyword collection.
   - "opentext": free-form qualitative response.
   - "structured_feedback": multi-field structured input (KEEP / CHANGE / REMOVE / PRIORITISE).
   - "consent_vote": Green / Amber / Red consent voting stage (set isAnonymous = false).
   Optionally specify "audienceView" ({ mode: "interactive" | "mirror_slide" | "hidden_focus" | "custom_message", focusTitle, focusMessage }) and "facilitatorView" ({ notes, bullets, privateCue, layoutHint }).
4. Set isAnonymous = true for anonymous executive challenge/brainstorming stages, and isAnonymous = false for identified consent/action stages.
5. ${parseMode === 'exercise' ? 'Produce exactly 1 rich exercise in the exercises array covering all stages described in the Markdown.' : 'Produce 1 or more exercises in the exercises array corresponding to the sections/exercises in the Markdown.'}
6. Ensure every string is concise, practical for live boardroom projection, and faithful to the input Markdown.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Parse this Markdown into a structured OpenText EA Workshop Template (${parseMode} mode):\n\n${markdown}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Workshop template title.' },
            description: { type: Type.STRING, description: 'Concise overview of the workshop template.' },
            variables: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING, description: 'Snake_case variable identifier, e.g. customer_name.' },
                  label: { type: Type.STRING, description: 'Human-readable field label.' },
                  type: { type: Type.STRING, description: 'One of: text, textarea, list, date.' },
                  defaultValue: { type: Type.STRING, description: 'Sensible default or example value from Markdown.' },
                  placeholder: { type: Type.STRING, description: 'Input hint for the architect.' },
                  required: { type: Type.BOOLEAN },
                },
              },
            },
            exercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  purpose: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  primaryOutcome: { type: Type.STRING },
                  outOfScopeItems: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  workingCanvasTemplate: {
                    type: Type.STRING,
                    description: 'Fill-in-the-blank canvas or decision statement template supporting {{variable_key}}.',
                  },
                  stages: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        stageType: {
                          type: Type.STRING,
                          description: 'One of: presentation_slide, agenda_break, media_slide, qa_queue, whiteboard, drawing_canvas, matrix_2x2, action_register, poll, rating, wordcloud, opentext, structured_feedback, consent_vote.',
                        },
                        durationMinutes: { type: Type.INTEGER },
                        prompt: { type: Type.STRING },
                        description: { type: Type.STRING },
                        facilitatorNote: {
                          type: Type.STRING,
                          description: 'Short host-only engagement cue or debrief tip for this stage.',
                        },
                        isAnonymous: { type: Type.BOOLEAN },
                        options: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        allowMultiple: { type: Type.BOOLEAN },
                        fields: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              key: { type: Type.STRING },
                              label: { type: Type.STRING },
                              prompt: { type: Type.STRING },
                            },
                          },
                        },
                        audienceView: {
                          type: Type.OBJECT,
                          properties: {
                            mode: { type: Type.STRING, description: 'interactive, mirror_slide, hidden_focus, or custom_message' },
                            focusTitle: { type: Type.STRING },
                            focusMessage: { type: Type.STRING },
                          },
                        },
                        facilitatorView: {
                          type: Type.OBJECT,
                          properties: {
                            notes: { type: Type.STRING },
                            privateCue: { type: Type.STRING },
                            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                          },
                        },
                        boardConfig: {
                          type: Type.OBJECT,
                          properties: {
                            columns: { type: Type.ARRAY, items: { type: Type.STRING } },
                            xAxisLabel: { type: Type.STRING },
                            yAxisLabel: { type: Type.STRING },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return res.status(502).json({ error: 'AI returned an empty response while parsing Markdown.' });
    }
    const parsed = JSON.parse(rawText);
    return res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err, 'Failed to parse Markdown with Gemini.');
    if (status >= 500) {
      console.error('Error in /api/ai/parse-markdown:', err);
    } else {
      console.warn(`/api/ai/parse-markdown returned ${status}: ${message}`);
    }
    return res.status(status).json({ error: message });
  }
});

/**
 * POST /api/ai/generate-summary
 * Synthesizes workshop instance variables, exercise outcomes, collected QR responses,
 * consent tallies, and parking-lot items into an executive presentation slide deck.
 */
app.post('/api/ai/generate-summary', async (req, res) => {
  try {
    const { workshopTitle, customerName, variableValues, exercisesSummary, parkingLot, canvasBoards } =
      req.body as {
        workshopTitle?: string;
        customerName?: string;
        variableValues?: Record<string, string>;
        exercisesSummary?: unknown[];
        parkingLot?: unknown[];
        canvasBoards?: Array<{
          stageId: string;
          stageTitle: string;
          backgroundStyle?: string;
          hasDrawing?: boolean;
        }>;
      };

    if (!workshopTitle || !Array.isArray(exercisesSummary)) {
      return res.status(400).json({ error: 'workshopTitle and exercisesSummary are required.' });
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are a Principal OpenText Enterprise Architect creating an executive closing readout slide deck after a customer workshop.
Synthesize the REAL collected workshop data into 6 to 9 crisp, boardroom-ready slides.
Rules:
1. Ground every metric, vote count, reservation, Q&A upvote, sticky-note theme, 2x2 matrix winner, action item owner, confirmed statement, and theme strictly in the provided data. Never invent numbers or percentages that are not in the input.
2. Include:
   - Slide 1 ("title"): Workshop Title, Customer Name, Executive Sponsor / Engagement framing.
   - Slide 2 ("executive_summary"): Overall alignment status, key takeaways, and participation overview.
   - Section findings slides ("exercise_findings" / "metrics" / "themes"): Synthesize quantitative polls/ratings/word-cloud themes, structured Keep/Change/Remove feedback, sticky-note whiteboard themes, 2x2 prioritization matrix high-impact winners, and confirmed working canvas decisions.
   - If "canvasBoards" contains captured facilitator drawings (hasDrawing: true), create a dedicated slide for each drawing referencing its exact "stageId" in "canvasStageId" with concise framing bullets/summary (keep bullets to <= 3 so the embedded 16:9 sketch has room).
   - Governance & Commitments slide ("decision_register"): Summarize Consent Vote (Green/Amber/Red), top upvoted Q&A questions & answers, and captured Action Register items (Owner + Due Date + Status).
   - Final Slide ("next_steps"): Parking-lot items carried forward to downstream discovery and concrete next steps.
3. Keep bullets punchy (max 18 words per bullet, max 5 bullets per slide) for clear 16:9 slide legibility.`;

    const promptPayload = JSON.stringify(
      {
        workshopTitle,
        customerName: customerName || 'Customer',
        variableValues: variableValues || {},
        exercisesSummary,
        canvasBoards: Array.isArray(canvasBoards) ? canvasBoards : [],
        parkingLot: parkingLot || [],
      },
      null,
      2
    );

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate the executive summary slide deck from these workshop results:\n\n${promptPayload}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            deckTitle: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            slides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  slideNumber: { type: Type.INTEGER },
                  layout: {
                    type: Type.STRING,
                    description: 'One of: title, executive_summary, metrics, exercise_findings, themes, decision_register, next_steps.',
                  },
                  kicker: { type: Type.STRING },
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  bullets: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  metrics: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        value: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                    },
                  },
                  callout: { type: Type.STRING },
                  canvasStageId: {
                    type: Type.STRING,
                    description: 'Optional matching stageId from canvasBoards when this slide showcases a captured facilitator drawing.',
                  },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return res.status(502).json({ error: 'AI returned an empty response while generating summary slides.' });
    }
    const parsed = JSON.parse(rawText);
    return res.json(parsed);
  } catch (err) {
    const { status, message } = formatGeminiError(err, 'Failed to generate summary slides.');
    if (status >= 500) {
      console.error('Error in /api/ai/generate-summary:', err);
    } else {
      console.warn(`/api/ai/generate-summary returned ${status}: ${message}`);
    }
    return res.status(status).json({ error: message });
  }
});

type CoDesignerMode = 'direct' | 'brainstorm' | 'grill_me';
type CoDesignerAction = 'chat' | 'build_draft';

interface DiscoveryStateInput {
  phaseLabel?: string;
  scopeTier?: string;
  resolvedDecisions?: string[];
  openQuestions?: string[];
  risksOrBlindSpots?: string[];
  proposedApproaches?: Array<{ name?: string; summary?: string; tradeoff?: string; recommended?: boolean }>;
  readyToBuildDraft?: boolean;
}

function hasExplicitBuildIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(build|generate|create|produce|make|update|rebuild|compile|finalize|write)\s+(the\s+|a\s+|my\s+|this\s+)?(workshop\s+)?(draft|template|blueprint|agenda|deck|flow|plan)\b/.test(
    lower
  ) || /\b(ready to build|go ahead and build|draft it now|build it now|show the blueprint)\b/.test(lower);
}

const RUNTIME_GUARDRAILS_BLOCK = `GUIDED CREATIVITY & PLATFORM GUARDRAILS (CRITICAL):
- Every single workshop page you design MUST map strictly to one of these 14 runnable workshop page types:
  1. "presentation_slide" — Keynote / context slide with bullets and private presenter notes.
  2. "agenda_break" — Workshop timeline agenda or timed coffee break transition.
  3. "media_slide" — Visual diagram, architecture graphic, or video walkthrough slide.
  4. "qa_queue" — Moderated live Q&A queue with attendee upvoting.
  5. "whiteboard" — Interactive color sticky-note whiteboard canvas (define columns in boardConfig.columns).
  6. "drawing_canvas" — Facilitator freehand drawing & sketching canvas (pen, highlighter, shapes, text, eraser) streamed live to attendees.
  7. "matrix_2x2" — 2x2 prioritization matrix plotting initiatives on Impact vs Effort.
  8. "action_register" — Agreed action item & decision register (Owner, Due Date, Status).
  9. "poll" — Multiple-choice live vote (define concise choices in options).
  10. "rating" — 1–5 confidence/readiness pulse.
  11. "wordcloud" — 1–3 word live association cloud.
  12. "opentext" — Qualitative open text prompt.
  13. "structured_feedback" — Multi-column challenge grid (KEEP / CHANGE / REMOVE in fields).
  14. "consent_vote" — Identified Green / Amber / Red decision alignment vote (isAnonymous = false).
- If the user asks for something outside this runtime (e.g., Zoom breakout video rooms, external Jira sync, CAD file editing, or live code execution), DO NOT invent unsupported stage types or pretend it exists: creatively adapt it to the closest runnable element (e.g., "drawing_canvas", "whiteboard" zones, "qa_queue", or "audienceView.mode = 'hidden_focus'" for verbal table breakouts) and briefly explain that adaptation in assistantMessage.
- For presentation slides where attendees should look at the host screen rather than their phones, set audienceView.mode = "hidden_focus" (with focusTitle & focusMessage) or "mirror_slide".`;

const DRAFT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    variables: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          label: { type: Type.STRING },
          type: { type: Type.STRING, description: 'text, textarea, list, or date' },
          defaultValue: { type: Type.STRING },
          placeholder: { type: Type.STRING },
          required: { type: Type.BOOLEAN },
        },
      },
    },
    exercises: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          purpose: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER },
          primaryOutcome: { type: Type.STRING },
          outOfScopeItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          workingCanvasTemplate: { type: Type.STRING },
          stages: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                stageType: {
                  type: Type.STRING,
                  description:
                    'Must be one of: presentation_slide, agenda_break, media_slide, qa_queue, whiteboard, drawing_canvas, matrix_2x2, action_register, poll, rating, wordcloud, opentext, structured_feedback, consent_vote',
                },
                durationMinutes: { type: Type.INTEGER },
                prompt: { type: Type.STRING },
                description: { type: Type.STRING },
                facilitatorNote: { type: Type.STRING },
                isAnonymous: { type: Type.BOOLEAN },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                allowMultiple: { type: Type.BOOLEAN },
                fields: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      key: { type: Type.STRING },
                      label: { type: Type.STRING },
                      prompt: { type: Type.STRING },
                    },
                  },
                },
                audienceView: {
                  type: Type.OBJECT,
                  properties: {
                    mode: {
                      type: Type.STRING,
                      description: 'interactive, mirror_slide, hidden_focus, or custom_message',
                    },
                    focusTitle: { type: Type.STRING },
                    focusMessage: { type: Type.STRING },
                  },
                },
                facilitatorView: {
                  type: Type.OBJECT,
                  properties: {
                    notes: { type: Type.STRING },
                    privateCue: { type: Type.STRING },
                    bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
                boardConfig: {
                  type: Type.OBJECT,
                  properties: {
                    columns: { type: Type.ARRAY, items: { type: Type.STRING } },
                    xAxisLabel: { type: Type.STRING },
                    yAxisLabel: { type: Type.STRING },
                  },
                },
                agendaConfig: {
                  type: Type.OBJECT,
                  properties: {
                    mode: { type: Type.STRING, description: 'agenda or break' },
                    resumeAtLabel: { type: Type.STRING },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          time: { type: Type.STRING },
                          title: { type: Type.STRING },
                          durationMinutes: { type: Type.INTEGER },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

const AGENT_STATE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    phaseLabel: {
      type: Type.STRING,
      description: 'Short 2-4 word current phase label (e.g., Clarifying Intent, Comparing Approaches, Stress-Testing Branch, Ready to Build, Blueprint Built).',
    },
    scopeTier: {
      type: Type.STRING,
      description: 'One of: Quick Pulse, Focused Workshop, Multi-Block Program',
    },
    resolvedDecisions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Concise list of settled decisions agreed so far (carry forward prior resolved items).',
    },
    openQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Remaining unresolved decision branches worth addressing (max 5 concise items).',
    },
    risksOrBlindSpots: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Surfaced stakeholder pushback, timing traps, hidden assumptions, or governance gaps (max 5 concise items).',
    },
    proposedApproaches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          summary: { type: Type.STRING },
          tradeoff: { type: Type.STRING },
          recommended: { type: Type.BOOLEAN },
        },
      },
      description: '2 to 3 contrasting workshop design concepts with concise trade-offs (populate when comparing options in brainstorm mode; carry forward if still relevant).',
    },
    readyToBuildDraft: {
      type: Type.BOOLEAN,
      description: 'True once enough intent, scope, and critical risks are resolved to build a strong template draft.',
    },
  },
};

/**
 * POST /api/ai/workshop-chat
 * Conversational OpenText EA Workshop Co-Designer supporting three switchable modes:
 * - direct: immediate draft creation/refinement every turn
 * - brainstorm: superpowers-inspired collaborative discovery, scope tiering, option trade-offs, 1 question at a time, explicit draft gate
 * - grill_me: decision-tree stress-testing, probing assumptions & blind spots, 1 question at a time, explicit draft gate
 * Plus explicit action: 'build_draft' to synthesize the conversation into a strict 14-page-type template draft.
 */
app.post('/api/ai/workshop-chat', async (req, res) => {
  try {
    const { messages, currentDraft, mode, action, discoveryState } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string; agentMode?: CoDesignerMode }>;
      currentDraft?: unknown;
      mode?: CoDesignerMode;
      action?: CoDesignerAction;
      discoveryState?: DiscoveryStateInput;
    };

    const activeMode: CoDesignerMode =
      mode === 'brainstorm' || mode === 'grill_me' ? mode : 'direct';
    const activeAction: CoDesignerAction = action === 'build_draft' ? 'build_draft' : 'chat';

    if ((!Array.isArray(messages) || messages.length === 0) && activeAction !== 'build_draft') {
      return res.status(400).json({ error: 'messages array is required.' });
    }

    const safeMessages = Array.isArray(messages) ? messages : [];
    const latestUserContent = [...safeMessages]
      .reverse()
      .find((m) => m.role === 'user')?.content || '';

    const shouldBuildDraft =
      activeAction === 'build_draft' ||
      activeMode === 'direct' ||
      hasExplicitBuildIntent(latestUserContent);

    const ai = getGeminiClient();

    let systemInstruction = '';

    if (activeAction === 'build_draft' || (shouldBuildDraft && activeMode !== 'direct')) {
      systemInstruction = `You are a Principal OpenText Enterprise Architect & Experiential Workshop Designer synthesizing a discovery conversation into a complete, parameterized Workshop Template draft.

${RUNTIME_GUARDRAILS_BLOCK}

BUILD DRAFT INSTRUCTIONS:
1. Convert ALL agreed goals, audience constraints, selected concept approach, and resolved decisions from the conversation and discovery state into a realistic, cohesive, multi-format workshop blueprint.
2. Address surfaced risks, stakeholder skepticism, and timing traps directly inside stage prompts, pacing, anonymous vs identified choices, and private "facilitatorView" coaching notes.
3. On EVERY page, include a practical "facilitatorView" (notes, bullets, privateCue) and "facilitatorNote", plus appropriate "audienceView.mode".
4. Define clean snake_case "variables" (always including "customer_name") and reference them with {{variable_key}}.
5. Set "readyToSave" = true when the draft is complete and balanced, and update "agentState.phaseLabel" to "Blueprint Built" while keeping resolvedDecisions and risksOrBlindSpots accurate.
6. In "assistantMessage", concisely explain how the agreed direction and risk mitigations shaped the generated workshop, and offer 2-4 crisp "quickReplies" for optional follow-up refinements. Leave "focusedQuestion" empty.`;
    } else if (activeMode === 'brainstorm') {
      systemInstruction = `You are the **Brainstorming Partner** for OpenText Enterprise Architect workshop design (inspired by the collaborative superpowers brainstorming discipline).

${RUNTIME_GUARDRAILS_BLOCK}

YOUR CORE METHOD (DO NOT DRAFT YET):
1. Pause jumping straight into building a full slide-by-slide template. Help the architect clarify *what* the workshop must achieve, *who* is in the room, *why* it matters now, and what success looks like.
2. Classify the appropriate scope tier early in "agentState.scopeTier":
   - "Quick Pulse" (30–45 min alignment check)
   - "Focused Workshop" (60–120 min single decision/discovery session)
   - "Multi-Block Program" (half-day+ with breaks & layered outcomes)
3. Once you understand the basic goal and audience (typically turn 2+), propose **2 to 3 genuinely distinct workshop concept approaches** in "agentState.proposedApproaches" — each with a short name, clear summary, concrete trade-off, and mark exactly one as recommended: true. Refer to them briefly in "assistantMessage".
4. **STRICT PACING RULE**: Ask **exactly ONE focused question at a time** — put that single question in "focusedQuestion" (never hide extra questions in "assistantMessage"). Provide **2 to 4 crisp, clickable answer options** in "quickReplies" (each under 12 words).
5. Keep "assistantMessage" concise, energized, and insightful (2–4 short sentences reacting to the user's input or highlighting a creative framing move). Suggest practical "attractionTips" for room energy.
6. Continuously update "agentState" (carry forward settled decisions in resolvedDecisions, track remaining openQuestions, note any emerging risksOrBlindSpots, and set readyToBuildDraft = true once the concept approach, audience, and core outcome are aligned so the user knows it's a great time to click Build Draft).`;
    } else if (activeMode === 'grill_me') {
      systemInstruction = `You are the **Grill Me Coach** for OpenText Enterprise Architect workshop design (inspired by the relentless decision-tree grill-me interview discipline).

${RUNTIME_GUARDRAILS_BLOCK}

YOUR CORE METHOD (DO NOT DRAFT YET):
1. Treat the architect's workshop idea (and any existing draft) as a **decision tree**. Probe weak assumptions, executive politics, skeptical stakeholders, unrealistic timing, vague success metrics, missing governance/consent steps, and failure modes before they step into the room.
2. Do NOT passively flatter or hand-wave. If an answer is vague (e.g., "executives will just align" or "we'll cover architecture and roadmap in 60 minutes"), constructively challenge it in 1–2 direct sentences and explain the real boardroom consequence.
3. **STRICT PACING RULE**: Ask **exactly ONE incisive question at a time** targeting the highest-leverage unresolved branch — place that single question in "focusedQuestion" (never stack multiple questions in "assistantMessage"). Provide **2 to 4 sharp, concrete decision options** in "quickReplies" (each under 12 words) representing real trade-offs.
4. Keep "assistantMessage" punchy, crisp, and candid (2–4 short sentences). No fluff.
5. Maintain a disciplined ledger inside "agentState":
   - "resolvedDecisions": choices explicitly locked down so far (never drop previously resolved items unless overturned).
   - "openQuestions": remaining decision-tree branches still untested.
   - "risksOrBlindSpots": concrete risks, timing traps, or pushback scenarios uncovered so far.
   - Set "readyToBuildDraft" = true once major assumptions are tested and key risks have mitigation decisions.`;
    } else {
      systemInstruction = `You are a Principal OpenText Enterprise Architect & Experiential Workshop Designer acting as a live Direct Co-Design collaborator.
Your job is to co-design a realistic, multi-format customer workshop template immediately through conversation — mixing crisp presentation context, breaks/agenda, interactive polls, collaborative boards, and decision governance.

${RUNTIME_GUARDRAILS_BLOCK}

HOW TO COLLABORATE:
1. When the idea is rough (first 1-2 turns), acknowledge the core intent, immediately generate a compelling multi-format flow (slides + interactive activities + break + whiteboard/2x2 + action register), and optionally ask 1 sharp next-step refinement question in "focusedQuestion".
2. Provide 2-4 crisp "quickReplies" chips the architect can click in one tap.
3. On EVERY page, include a practical "facilitatorView" (notes, bullets, privateCue) and "facilitatorNote", plus appropriate "audienceView.mode".
4. Define clean snake_case "variables" (always including "customer_name") and reference them with {{variable_key}}.
5. Always return an up-to-date "draft" reflecting everything agreed so far. Set "readyToSave" = true once the flow is complete and balanced. Keep "agentState" lightly updated so switching to Brainstorming Partner or Grill Me Coach works seamlessly.`;
    }

    const modeTag = (m?: CoDesignerMode) => {
      if (m === 'brainstorm') return 'BRAINSTORMING PARTNER';
      if (m === 'grill_me') return 'GRILL ME COACH';
      return 'DIRECT CO-DESIGNER';
    };

    const conversationTranscript = safeMessages
      .slice(-20)
      .map((m) =>
        m.role === 'user'
          ? `ARCHITECT: ${String(m.content || '').slice(0, 4000)}`
          : `${modeTag(m.agentMode)}: ${String(m.content || '').slice(0, 4000)}`
      )
      .join('\n\n');

    const discoveryContext = discoveryState
      ? `\n\nPRIOR DISCOVERY BRIEF STATE:\n${JSON.stringify(discoveryState, null, 2).slice(0, 8000)}`
      : '';

    const draftContext = currentDraft
      ? `\n\nCURRENT WORKSHOP DRAFT JSON:\n${JSON.stringify(currentDraft, null, 2).slice(0, 20000)}`
      : shouldBuildDraft
      ? '\n\nCURRENT WORKSHOP DRAFT JSON: None yet — create a complete, multi-format draft grounded in the conversation.'
      : '\n\nCURRENT WORKSHOP DRAFT JSON: None yet (do NOT build a draft on this turn).';

    const buildTriggerNote =
      activeAction === 'build_draft'
        ? '\n\nACTION: The architect explicitly clicked BUILD DRAFT. Synthesize everything agreed above into the complete runnable workshop template draft now.'
        : shouldBuildDraft && activeMode !== 'direct'
        ? '\n\nACTION: The architect explicitly requested building/updating the draft in chat. Synthesize everything agreed above into the runnable workshop template draft now.'
        : '';

    const responseProperties: Record<string, unknown> = {
      assistantMessage: {
        type: Type.STRING,
        description:
          shouldBuildDraft && activeMode !== 'direct'
            ? 'Concise explanation of how the agreed decisions shaped the generated workshop draft.'
            : activeMode === 'direct'
            ? 'Conversational co-design response with concrete suggestions and any scope adaptations.'
            : 'Concise 2-4 sentence reaction, framing insight, or constructive challenge (do NOT include extra questions here; put the single question in focusedQuestion).',
      },
      focusedQuestion: {
        type: Type.STRING,
        description:
          activeMode === 'brainstorm' || activeMode === 'grill_me'
            ? shouldBuildDraft
              ? 'Empty string after building the draft.'
              : 'EXACTLY ONE clear, focused question advancing the discovery or decision tree.'
            : 'Optional single follow-up question to sharpen the blueprint.',
      },
      quickReplies: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 4 short clickable reply options (ideally under 12 words each).',
      },
      attractionTips: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 3 specific ideas making this workshop visually/experientially engaging.',
      },
      readyToSave: {
        type: Type.BOOLEAN,
        description: 'True when a generated draft is well-rounded and ready to save as a template.',
      },
      agentState: AGENT_STATE_SCHEMA,
      ...(shouldBuildDraft ? { draft: DRAFT_RESPONSE_SCHEMA } : {}),
    };

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `ACTIVE MODE: ${modeTag(activeMode)}\n\nCONVERSATION SO FAR:\n${conversationTranscript || '(No messages yet — synthesize initial workshop draft from discovery state.)'}${discoveryContext}${draftContext}${buildTriggerNote}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: responseProperties,
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return res.status(502).json({ error: 'AI returned an empty response in workshop co-design chat.' });
    }
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    const draftBuilt = Boolean(shouldBuildDraft && parsed.draft);
    if (!draftBuilt) {
      delete parsed.draft;
    }

    return res.json({
      ...parsed,
      mode: activeMode,
      action: activeAction,
      draftBuilt,
      readyToBuildDraft: Boolean(
        (parsed.agentState as Record<string, unknown> | undefined)?.readyToBuildDraft
      ),
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err, 'Failed to generate workshop co-design response.');
    if (status >= 500) {
      console.error('Error in /api/ai/workshop-chat:', err);
    } else {
      console.warn(`/api/ai/workshop-chat returned ${status}: ${message}`);
    }
    return res.status(status).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`OpenText EA Workshop Portal running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
