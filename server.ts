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
3. Support rich multi-stage facilitation inside each exercise:
   - "facilitator_slide": framing, pre-work hypothesis presentation, working canvas builder, stress-test checks, or sponsor confirmation briefing.
   - "poll": single or multi-choice vote with concise options.
   - "rating": 1-5 scale assessment.
   - "wordcloud": short-phrase keyword collection.
   - "opentext": free-form qualitative response.
   - "structured_feedback": multi-field structured input (for example KEEP / CHANGE / REMOVE / MISSING / PRIORITISE). Set "fields" array with key, label, prompt.
   - "consent_vote": Green / Amber / Red consent voting stage (set isAnonymous = false for identified consent).
4. Set isAnonymous = true for anonymous executive challenge/brainstorming stages, and isAnonymous = false for identified consent/sign-off stages.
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
                          description: 'One of: facilitator_slide, poll, rating, wordcloud, opentext, structured_feedback, consent_vote.',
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
    const { workshopTitle, customerName, variableValues, exercisesSummary, parkingLot } = req.body as {
      workshopTitle?: string;
      customerName?: string;
      variableValues?: Record<string, string>;
      exercisesSummary?: unknown[];
      parkingLot?: unknown[];
    };

    if (!workshopTitle || !Array.isArray(exercisesSummary)) {
      return res.status(400).json({ error: 'workshopTitle and exercisesSummary are required.' });
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are a Principal OpenText Enterprise Architect creating an executive closing readout slide deck after a customer workshop.
Synthesize the REAL collected workshop data into 6 to 8 crisp, boardroom-ready slides.
Rules:
1. Ground every metric, vote count, reservation, confirmed statement, and theme strictly in the provided data. Never invent numbers or percentages that are not in the input.
2. Include:
   - Slide 1 ("title"): Workshop Title, Customer Name, Executive Sponsor / Engagement framing.
   - Slide 2 ("executive_summary"): Overall alignment status, key takeaways, and participation overview.
   - Exercise slides ("exercise_findings" / "metrics" / "themes"): Synthesize quantitative polls/ratings/word-cloud themes, structured Keep/Change/Remove/Missing feedback, and confirmed working canvas decisions.
   - Consent & Governance slide ("decision_register"): Summarize Green/Amber/Red votes, recorded reservations, and sponsor confirmation status if applicable.
   - Final Slide ("next_steps"): Parking-lot items carried forward to downstream discovery and concrete next steps.
3. Keep bullets punchy (max 18 words per bullet, max 5 bullets per slide) for clear 16:9 slide legibility.`;

    const promptPayload = JSON.stringify(
      {
        workshopTitle,
        customerName: customerName || 'Customer',
        variableValues: variableValues || {},
        exercisesSummary,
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

/**
 * POST /api/ai/workshop-chat
 * Conversational OpenText EA Workshop Co-Designer & Brainstorming Partner.
 * Asks targeted clarifying questions, suggests experiential/engagement mechanics,
 * and iteratively builds/refines a parameterized WorkshopTemplate draft.
 */
app.post('/api/ai/workshop-chat', async (req, res) => {
  try {
    const { messages, currentDraft } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
      currentDraft?: unknown;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required.' });
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are a Principal OpenText Enterprise Architect & Experiential Workshop Designer acting as a live brainstorming partner.
Your job is to co-design an unforgettable, interactive customer workshop template through conversation — especially when the user starts with only a rough idea.

HOW TO COLLABORATE:
1. Act like an insightful co-designer, NOT a passive form filler:
   - When the idea is rough (first 1-2 turns), acknowledge the core intent, offer 1-2 bold creative suggestions to elevate room energy, and ask 2-3 sharp clarifying questions (e.g., audience seniority & mix, timebox, pre-work tension/skepticism, or the concrete decision/charter needed by the end).
   - Provide 2-4 crisp "quickReplies" (short user answers or design directions the user can click with one tap, e.g., "90-min C-suite session", "Add a myth-buster icebreaker", "Focus on governance & ROI", "Finalize this blueprint").
2. MAKE THE WORKSHOP ATTRACTIVE & ENGAGING (not a dry slide deck):
   - Use a compelling narrative arc:
     (a) Opening Hook / Icebreaker (e.g., 3-minute live QR Word Cloud or Myth-vs-Reality Poll at Minute 0 so every guest scans in immediately);
     (b) Productive Tension (e.g., anonymous "What scares or blocks {{customer_name}}?" or Keep/Change/Remove stress-test before identified alignment);
     (c) Co-Creation Working Canvas (live editable statement with {{variable_key}} placeholders);
     (d) Identified Consent Vote (Green / Amber with reservation / Red with amendment) to lock commitment.
   - Vary stage types across exercises so participants never face two passive slides or two text boxes in a row.
   - Write vivid, specific prompts tailored to the boardroom — avoid generic corporate filler.
   - On EVERY stage, write a crisp "facilitatorNote" (1-2 sentences) giving the host a practical facilitation move (e.g., how to cold-debrief a surprising poll split or draw out silent skeptics).
   - Populate "attractionTips" with 2-3 concrete experience/design recommendations tailored to this workshop.
3. PARAMETERIZED REUSABILITY:
   - Define clean snake_case "variables" (always including "customer_name" and relevant pre-work inputs like "prework_hypothesis" or "target_timeframe") and reference them with {{variable_key}} inside exercise prompts, descriptions, and workingCanvasTemplate.
4. EVOLVING DRAFT:
   - Always return an up-to-date "draft" reflecting everything agreed so far (even from turn 1, sketch a smart initial strawman the user can react to, and refine it in place when they answer or ask for changes).
   - Set "readyToSave" to true once the workshop has concrete exercises, strong engagement flow, and aligns with the user's stated goals; false while key scope questions are still open (though the user can still inspect the live strawman).`;

    const conversationTranscript = messages
      .slice(-16)
      .map((m) => `${m.role === 'user' ? 'ARCHITECT' : 'CO-DESIGNER'}: ${String(m.content || '').slice(0, 4000)}`)
      .join('\n\n');

    const draftContext = currentDraft
      ? `\n\nCURRENT WORKSHOP DRAFT JSON:\n${JSON.stringify(currentDraft, null, 2).slice(0, 20000)}`
      : '\n\nCURRENT WORKSHOP DRAFT JSON: None yet — create an initial strawman based on the architect’s prompt.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `CONVERSATION SO FAR:\n${conversationTranscript}${draftContext}`,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            assistantMessage: {
              type: Type.STRING,
              description: 'Conversational brainstorming response with concrete suggestions and 1-3 focused questions if needed.',
            },
            quickReplies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 short clickable reply/direction chips for the architect.',
            },
            attractionTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 3 specific ideas making this workshop visually/experientially engaging.',
            },
            readyToSave: {
              type: Type.BOOLEAN,
              description: 'True when the draft is well-rounded and ready to save as a template.',
            },
            draft: {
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
                              description: 'facilitator_slide, poll, rating, wordcloud, opentext, structured_feedback, or consent_vote',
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
      return res.status(502).json({ error: 'AI returned an empty response in workshop co-design chat.' });
    }
    const parsed = JSON.parse(rawText);
    return res.json(parsed);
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
