import type {
  TemplateExercise,
  TemplateVariable,
  WorkshopStyleTheme,
} from '../types/workshop';

export const EXECUTIVE_AI_SAMPLE_TITLE =
  'Executive Alignment on AI Adoption & Success (v2 — Full Suite)';

export interface SampleWorkshopBlueprint {
  title: string;
  description: string;
  styleTheme: WorkshopStyleTheme;
  variables: TemplateVariable[];
  exercises: Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>>;
}

const AI_FLYWHEEL_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 440" width="960" height="440">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#EFF6FF"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#0B5FFF"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <rect width="960" height="440" rx="18" fill="url(#bg)"/>
  <rect x="28" y="24" width="904" height="54" rx="10" fill="#0F172A"/>
  <text x="50" y="57" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="18" font-weight="700">ENTERPRISE AI VALUE &amp; GOVERNANCE FLYWHEEL</text>
  <text x="910" y="56" text-anchor="end" fill="#93C5FD" font-family="Arial, sans-serif" font-size="13" font-weight="600">Pilot-to-Production Blueprint</text>

  <g transform="translate(36,110)">
    <rect width="205" height="230" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="205" height="8" rx="4" fill="#0B5FFF"/>
    <text x="18" y="38" fill="#0B5FFF" font-family="Arial, sans-serif" font-size="12" font-weight="700">01 · BUSINESS VALUE</text>
    <text x="18" y="64" fill="#0F172A" font-family="Arial, sans-serif" font-size="16" font-weight="700">Measurable KPIs</text>
    <text x="18" y="94" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Cycle-time reduction</text>
    <text x="18" y="118" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Revenue / CSAT uplift</text>
    <text x="18" y="142" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Board-ready ROI gate</text>
    <rect x="18" y="176" width="169" height="34" rx="8" fill="#EFF6FF"/>
    <text x="102" y="198" text-anchor="middle" fill="#1D4ED8" font-family="Arial, sans-serif" font-size="11" font-weight="700">Anchor Sponsor Metric</text>
  </g>

  <path d="M 248 225 L 269 225" stroke="#0B5FFF" stroke-width="3" stroke-linecap="round"/>
  <polygon points="267,219 278,225 267,231" fill="#0B5FFF"/>

  <g transform="translate(279,110)">
    <rect width="205" height="230" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="205" height="8" rx="4" fill="#0284C7"/>
    <text x="18" y="38" fill="#0284C7" font-family="Arial, sans-serif" font-size="12" font-weight="700">02 · TRUSTED DATA</text>
    <text x="18" y="64" fill="#0F172A" font-family="Arial, sans-serif" font-size="16" font-weight="700">Content &amp; Lineage</text>
    <text x="18" y="94" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Curated enterprise sources</text>
    <text x="18" y="118" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Permission-aware RAG</text>
    <text x="18" y="142" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Metadata &amp; retention rules</text>
    <rect x="18" y="176" width="169" height="34" rx="8" fill="#F0F9FF"/>
    <text x="102" y="198" text-anchor="middle" fill="#0369A1" font-family="Arial, sans-serif" font-size="11" font-weight="700">Single Source of Truth</text>
  </g>

  <path d="M 491 225 L 512 225" stroke="#0B5FFF" stroke-width="3" stroke-linecap="round"/>
  <polygon points="510,219 521,225 510,231" fill="#0B5FFF"/>

  <g transform="translate(522,110)">
    <rect width="205" height="230" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="205" height="8" rx="4" fill="#059669"/>
    <text x="18" y="38" fill="#059669" font-family="Arial, sans-serif" font-size="12" font-weight="700">03 · GOVERNANCE</text>
    <text x="18" y="64" fill="#0F172A" font-family="Arial, sans-serif" font-size="16" font-weight="700">Responsible Guardrails</text>
    <text x="18" y="94" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Human-in-the-loop sign-off</text>
    <text x="18" y="118" fill="#475569" font-family="Arial, sans-serif" font-size="12">• Full audit &amp; PII redaction</text>
    <text x="18" y="142" fill="#475569" font-family="Arial, sans-serif" font-size="12">• EU AI / Risk compliance</text>
    <rect x="18" y="176" width="169" height="34" rx="8" fill="#ECFDF5"/>
    <text x="102" y="198" text-anchor="middle" fill="#047857" font-family="Arial, sans-serif" font-size="11" font-weight="700">Zero-Surprise Controls</text>
  </g>

  <path d="M 734 225 L 755 225" stroke="#0B5FFF" stroke-width="3" stroke-linecap="round"/>
  <polygon points="753,219 764,225 753,231" fill="#0B5FFF"/>

  <g transform="translate(765,110)">
    <rect width="160" height="230" rx="14" fill="#0F172A"/>
    <rect width="160" height="8" rx="4" fill="url(#accent)"/>
    <text x="16" y="38" fill="#93C5FD" font-family="Arial, sans-serif" font-size="12" font-weight="700">04 · SCALE</text>
    <text x="16" y="64" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="16" font-weight="700">Adoption</text>
    <text x="16" y="94" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="12">• Role-based</text>
    <text x="24" y="112" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="12">enablement</text>
    <text x="16" y="138" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="12">• 90-day gates</text>
    <text x="16" y="164" fill="#CBD5E1" font-family="Arial, sans-serif" font-size="12">• Exec ownership</text>
    <rect x="16" y="176" width="128" height="34" rx="8" fill="#0B5FFF"/>
    <text x="80" y="198" text-anchor="middle" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="11" font-weight="700">Locked Charter</text>
  </g>

  <rect x="36" y="366" width="889" height="44" rx="10" fill="#FFFFFF" stroke="#E2E8F0"/>
  <text x="56" y="393" fill="#334155" font-family="Arial, sans-serif" font-size="13" font-weight="600">Workshop Goal: Connect Value KPIs, Trusted Data, Risk Guardrails &amp; Sponsor Accountability into one 90-day charter.</text>
</svg>
`.trim();

const AI_FLYWHEEL_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(AI_FLYWHEEL_SVG)}`;

const EXECUTIVE_COBALT_THEME: WorkshopStyleTheme = {
  name: 'OpenText Executive Cobalt (v2)',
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

const BREAK_SLATE_OVERRIDE: WorkshopStyleTheme = {
  name: 'Executive Recharge Slate',
  primaryColor: '#38BDF8',
  secondaryColor: '#0F172A',
  accentColor: '#0EA5E9',
  backgroundColor: '#0F172A',
  surfaceColor: '#1E293B',
  textColor: '#F8FAFC',
  mutedTextColor: '#CBD5E1',
  headingFont: 'Plus Jakarta Sans',
  bodyFont: 'DM Sans',
};

export const EXECUTIVE_AI_ALIGNMENT_BLUEPRINT: SampleWorkshopBlueprint = {
  title: EXECUTIVE_AI_SAMPLE_TITLE,
  description:
    'Complete 17-page, 6-section executive workshop showcase spanning all 14 interactive & presentation page types: Agenda & Break timers, Presentation Slides (with Hidden Focus & Custom Message audience modes), Reference Architecture Diagram, Drawing Canvas, Word Cloud, Pulse Rating, Red-Team Matrix, Sticky Whiteboard, Live Q&A, 2×2 Matrix, Poll, Open Prompt, Action Register, and Consent Vote.',
  styleTheme: EXECUTIVE_COBALT_THEME,
  variables: [
    {
      key: 'customer_name',
      label: 'Customer Organization',
      type: 'text',
      defaultValue: 'Northstar Financial Group',
      placeholder: 'Enter customer organization name',
      required: true,
    },
    {
      key: 'executive_sponsor',
      label: 'Executive Sponsor & Role',
      type: 'text',
      defaultValue: 'Chief Information & AI Officer',
      placeholder: 'e.g. Jane Rivera, CIO',
      required: true,
    },
    {
      key: 'time_horizon',
      label: 'Target Value Horizon',
      type: 'text',
      defaultValue: 'Next 12 Months',
      placeholder: 'e.g. Q1–Q4 2027',
      required: true,
    },
    {
      key: 'priority_domains',
      label: 'Candidate AI Value Domains',
      type: 'text',
      defaultValue: 'Customer Operations, Enterprise Knowledge Search & Risk Compliance',
      placeholder: 'Comma-separated business domains from pre-work',
      required: false,
    },
    {
      key: 'prework_hypothesis',
      label: 'Customer Pre-Work Hypothesis',
      type: 'textarea',
      defaultValue:
        'AI momentum is strong across teams, yet 14 isolated pilots lack shared enterprise governance, baseline ROI KPIs, and clear production graduation criteria.',
      placeholder: 'Summarize pre-workshop interviews or executive survey findings',
      required: false,
    },
  ],
  exercises: [
    {
      order: 0,
      title: 'Section 1: Executive Framing & Opening Pulse',
      purpose:
        'Align leadership on the session roadmap, present why isolated AI pilots stall, and capture an anonymous baseline of room sentiment and confidence.',
      durationMinutes: 25,
      primaryOutcome:
        'Shared baseline of room energy, executive expectations, and leadership alignment gap.',
      outOfScopeItems: ['Vendor LLM pricing negotiation', 'Cloud GPU sizing'],
      workingCanvasTemplate:
        '{{customer_name}} Framing Charter: Align leadership on measurable AI value over {{time_horizon}}.',
      stages: [
        {
          id: 'ex_v2_s1_agenda',
          title: 'Workshop Agenda & Session Arc',
          stageType: 'agenda_break',
          durationMinutes: 4,
          prompt: 'Executive Alignment Agenda for {{customer_name}}',
          description:
            'Today we move from candid signal and pre-work challenge to prioritized AI bets and a sponsor-locked 90-day charter.',
          facilitatorNote:
            'Walk through the 6 blocks in under 3 minutes so executives know exactly when decisions happen.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Confirm timeboxes with {{executive_sponsor}} and highlight that phones stay connected via the QR room code for real-time inputs.',
            layoutHint: 'section',
            bullets: [
              'Block 1–2: Reality Check, Reference Flywheel & Red-Team',
              'Block 3–4: Sticky Whiteboard, Live Q&A & 10m Recharge Break',
              'Block 5–6: 2×2 Prioritization, Action Register & Formal Consent',
            ],
            privateCue: 'Confirm QR join badge is visible to back-row executives.',
          },
          audienceView: {
            mode: 'mirror_slide',
            focusTitle: 'Workshop Roadmap',
            focusMessage: 'Follow our timed agenda for {{customer_name}}.',
          },
          agendaConfig: {
            mode: 'agenda',
            resumeAtLabel: '',
            items: [
              { time: '09:00', title: 'Framing & Opening Sentiment Pulse', durationMinutes: 25 },
              { time: '09:25', title: 'Reference Flywheel & Executive Red-Team', durationMinutes: 25 },
              { time: '09:50', title: 'Sticky Whiteboard & Moderated Live Q&A', durationMinutes: 25 },
              { time: '10:15', title: 'Executive Coffee Break & Refocus', durationMinutes: 10 },
              { time: '10:25', title: '2×2 Portfolio Matrix & Board Value Poll', durationMinutes: 20 },
              { time: '10:45', title: '90-Day Action Register & Consent Vote', durationMinutes: 20 },
            ],
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s2_keynote',
          title: 'Why AI Pilots Stall Before Enterprise Scale',
          stageType: 'presentation_slide',
          durationMinutes: 8,
          prompt: 'From 14 Isolated Experiments to Governed Enterprise Impact',
          description:
            'Key structural tensions observed across {{customer_name}} pre-work interviews.',
          facilitatorNote:
            'Audience view is set to Hidden Focus so executives look up at the room screen while you deliver this briefing.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Deliver these 4 talking points cleanly before unlocking phones. Emphasize that governance enables speed rather than slowing it down.',
            layoutHint: 'bullets',
            bullets: [
              'Pilot proliferation without shared ROI baselines dilutes IT & business bandwidth.',
              'Unstructured data lineage creates compliance risk when moving from PoC to production.',
              'Successful enterprises anchor AI on 2–3 measurable workflows sponsored by business & IT together.',
              'Today we lock criteria that separate lighthouse winners from science experiments.',
            ],
            privateCue: 'Pause 5 seconds after point 4, then advance to the Word Cloud.',
          },
          audienceView: {
            mode: 'hidden_focus',
            focusTitle: 'Eyes on the Main Presentation Screen',
            focusMessage:
              'Your facilitator is walking through the {{customer_name}} AI Scale briefing. Interactive polling opens on the very next page.',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s3_wordcloud',
          title: 'Minute-0 AI Reality Check (Word Cloud)',
          stageType: 'wordcloud',
          durationMinutes: 6,
          prompt:
            'In 1–3 words, what is the honest feeling in the room about {{customer_name}}’s AI journey today?',
          description:
            'Anonymous signal — submit 1–3 words from your device to populate the live room word cloud.',
          facilitatorNote:
            'Call out the contrast between optimism words (speed, growth) and tension words (silos, risk, unclear).',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Wait until at least 70% of attendees submit before reading top clusters aloud.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Highlight top 3 largest words in the cloud.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s4_rating',
          title: 'Leadership Alignment Confidence Pulse',
          stageType: 'rating',
          durationMinutes: 7,
          prompt:
            'How aligned is {{customer_name}}’s leadership team today on what measurable "AI Success" looks like for {{time_horizon}}?',
          description:
            '1 = Every function defines success differently · 5 = Unified enterprise scorecard & priorities',
          facilitatorNote:
            'If the room average is under 3.5, validate it as the exact reason we are building a unified charter today.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Compare the spread (1s vs 5s) as much as the average — wide variance reveals hidden departmental misalignment.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Note average score for the final Executive Readout deck.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
      ],
    },
    {
      order: 1,
      title: 'Section 2: Reference Architecture & Executive Red-Team',
      purpose:
        'Ground the room on the Enterprise AI Value & Governance Flywheel, review the {{customer_name}} strawman hypothesis, and run an anonymous red-team critique.',
      durationMinutes: 25,
      primaryOutcome:
        'Stress-tested ambition hypothesis incorporating cross-functional risk, data, and business realities.',
      outOfScopeItems: ['Detailed model fine-tuning hyperparameters', 'Vendor procurement terms'],
      workingCanvasTemplate:
        'By {{time_horizon}}, {{customer_name}} will graduate governed AI solutions across {{priority_domains}} under {{executive_sponsor}} sponsorship.',
      stages: [
        {
          id: 'ex_v2_s5_media',
          title: 'Enterprise AI Value & Governance Flywheel',
          stageType: 'media_slide',
          durationMinutes: 6,
          prompt: 'Target Operating Model: Value, Data, Governance & Scale',
          description:
            'Connecting {{customer_name}} business KPIs, trusted enterprise content, responsible guardrails, and production enablement.',
          facilitatorNote:
            'Walk left-to-right across the 4 pillars and ask which pillar feels weakest at {{customer_name}} today.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          mediaConfig: {
            kind: 'diagram_svg',
            url: AI_FLYWHEEL_DATA_URI,
            caption: 'Reference Flywheel tailored for {{customer_name}} ({{time_horizon}})',
            altText: 'Enterprise AI Value and Governance Flywheel Diagram',
          },
          facilitatorView: {
            notes:
              'Use this architecture diagram to anchor why Trusted Content & Governance sit directly between Business KPIs and Scale.',
            layoutHint: 'visual',
            bullets: [
              '01 Business Value: Anchor every use case to a board-recognized KPI',
              '02 Trusted Data: Permission-aware enterprise content & lineage',
              '03 Governance: Auditability, PII controls & human sign-off',
              '04 Scale: Role enablement & 90-day graduation gates',
            ],
            privateCue: 'Ask: "Which pillar currently breaks first in our pilots?"',
          },
          audienceView: {
            mode: 'mirror_slide',
            focusTitle: 'Reference Architecture',
            focusMessage: 'Inspect the 4-pillar AI Value & Governance Flywheel.',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s6_strawman',
          title: 'Pre-Work Hypothesis & Scope Framing',
          stageType: 'presentation_slide',
          durationMinutes: 7,
          prompt: 'Pre-Work Reality Check for {{customer_name}}',
          description:
            'Observed Signal: {{prework_hypothesis}} | Priority Domains: {{priority_domains}} | Sponsor: {{executive_sponsor}}',
          facilitatorNote:
            'Audience view displays a Custom Message priming executives to spot flaws before opening the Red-Team Matrix.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Present this strictly as a disposable strawman designed to be challenged in the next interactive matrix.',
            layoutHint: 'two_column',
            bullets: [
              'Pre-Work Signal: {{prework_hypothesis}}',
              'Candidate Domains: {{priority_domains}}',
              'Target Horizon: {{time_horizon}}',
              'Executive Sponsor: {{executive_sponsor}}',
            ],
            privateCue: 'Invite constructive skepticism — nothing here is sacred yet.',
          },
          audienceView: {
            mode: 'custom_message',
            focusTitle: 'Prep Your Red-Team Critique',
            focusMessage:
              'Listen to {{executive_sponsor}}’s strawman hypothesis. On the next screen you will anonymously flag what to Keep, Change, Remove, or Add.',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s7_redteam',
          title: 'Anonymous Executive Red-Team Matrix',
          stageType: 'structured_feedback',
          durationMinutes: 12,
          prompt:
            'Pressure-test {{customer_name}}’s AI Ambition strawman anonymously — what must hold true for production success?',
          description:
            'Fill in any columns that resonate; all cards post anonymously to prevent hierarchy bias.',
          facilitatorNote:
            'Debrief CHANGE and MISSING first, then ask {{executive_sponsor}} which blind spot surprised them most.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [
            {
              key: 'keep',
              label: 'KEEP',
              prompt: 'What part of this ambition direction is non-negotiable?',
            },
            {
              key: 'change',
              label: 'CHANGE',
              prompt: 'What target, scope assumption, or timeline feels unrealistic?',
            },
            {
              key: 'remove',
              label: 'REMOVE',
              prompt: 'What buzzword or low-value distraction should we drop?',
            },
            {
              key: 'missing',
              label: 'MISSING',
              prompt: 'What business capability, risk guardrail, or data foundation is absent?',
            },
            {
              key: 'prioritise',
              label: 'PRIORITISE FIRST',
              prompt: 'Which single outcome must land within the first 90 days?',
            },
          ],
          facilitatorView: {
            notes:
              'Synthesize top themes directly into the section Working Canvas after 8 minutes of silent writing.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Capture any out-of-scope architecture deep dives in the Parking Lot.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
      ],
    },
    {
      order: 2,
      title: 'Section 3: Collaborative Sticky Whiteboard & Moderated Q&A',
      purpose:
        'Brainstorm concrete AI workflows and friction points across zones, then surface and upvote pressing executive questions live.',
      durationMinutes: 31,
      primaryOutcome:
        'Clustered sticky-note landscape of use cases & blockers plus top upvoted Q&A answers.',
      outOfScopeItems: ['Line-item vendor licensing quotes'],
      workingCanvasTemplate:
        'Discovery Synthesis for {{customer_name}}: High-potential lighthouse candidates paired with explicit risk mitigations.',
      stages: [
        {
          id: 'ex_v2_s8_whiteboard',
          title: 'AI Opportunities, Friction & Quick Wins Board',
          stageType: 'whiteboard',
          durationMinutes: 14,
          prompt:
            'Post sticky notes across the 3 zones for {{customer_name}} across {{priority_domains}}',
          description:
            'Add concrete workflow ideas, data/legal blockers, and 90-day quick wins — upvote cards you back.',
          facilitatorNote:
            'Encourage attendees to place at least 1 card in Data & Governance Friction alongside Use Cases.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          boardConfig: {
            columns: [
              'High-Value Use Cases',
              'Data & Governance Friction',
              '90-Day Quick Wins',
            ],
            stickyColors: ['#FEF08A', '#BFDBFE', '#BBF7D0', '#FED7AA'],
            allowGuestAdd: true,
            allowGuestUpvote: true,
          },
          facilitatorView: {
            notes:
              'Scan sticky counts across zones and verbally cluster duplicate workflow ideas so they carry cleanly into the 2×2 Matrix.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Pick top 4–6 Quick Win & Use Case stickies to plot next.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s9_qa',
          title: 'Moderated Executive Q&A with Upvoting',
          stageType: 'qa_queue',
          durationMinutes: 11,
          prompt:
            'What tough questions on AI risk, ROI, security, or operating model do we need answered before committing?',
          description:
            'Submit a question or upvote peer questions — the host will pin and answer the highest-voted topics.',
          facilitatorNote:
            'Pin the top 2–3 upvoted questions one at a time, invite {{executive_sponsor}} to weigh in, and mark each Answered.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          boardConfig: {
            allowGuestAdd: true,
            allowGuestUpvote: true,
          },
          facilitatorView: {
            notes:
              'Use Pin to focus the room on one question at a time and Mark Answered once resolved so the readout deck logs the resolution.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Defer deep technical infrastructure questions to the Parking Lot.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s9b_canvas',
          title: 'Live AI Operating Model Sketch',
          stageType: 'drawing_canvas',
          durationMinutes: 6,
          prompt: 'Live Facilitator Sketch: Target AI Governance & Value Flow for {{customer_name}}',
          description:
            'Facilitator draws and annotates the agreed operating model boundaries live while executives follow along on their devices.',
          facilitatorNote:
            'Use shapes and arrows to sketch the data-to-decision flow discussed during Q&A; strokes sync live to attendee screens and export into the closing PPTX.',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
          canvasConfig: {
            backgroundStyle: 'dot_grid',
            defaultColor: '#0B5FFF',
            defaultStrokeWidth: 5,
          },
          facilitatorView: {
            notes:
              'Sketch the 3 layers agreed in Section 2–3: Business Sponsor -> Governed Data & AI Platform -> Measurable Workflow KPI.',
            layoutHint: 'visual',
            bullets: [],
            privateCue: 'Use Cobalt Blue for target flows and Crimson to circle governance gates.',
          },
          audienceView: {
            mode: 'mirror_slide',
            focusTitle: 'Live Presenter Canvas',
            focusMessage: 'Watch the facilitator sketch the agreed AI operating model live.',
          },
          styleOverride: null,
        },
      ],
    },
    {
      order: 3,
      title: 'Section 4: Executive Recharge & Refocus Break',
      purpose:
        'Give executives a 10-minute breather before shifting into high-stakes prioritization and final commitment.',
      durationMinutes: 10,
      primaryOutcome: 'Refreshed room ready for portfolio trade-offs and action sign-off.',
      outOfScopeItems: [],
      workingCanvasTemplate:
        'Break checkpoint: Re-enter for 2×2 Prioritization Matrix & Charter Lock.',
      stages: [
        {
          id: 'ex_v2_s10_break',
          title: '10-Minute Executive Coffee Break',
          stageType: 'agenda_break',
          durationMinutes: 10,
          prompt: 'Coffee Break — Reconvening for Prioritization & Sign-Off',
          description:
            'Please stretch, grab coffee, and return promptly for our 2×2 Portfolio Matrix.',
          facilitatorNote:
            'Start the 10-minute stage countdown timer on screen; this slide uses the dark Executive Recharge theme override.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          agendaConfig: {
            mode: 'break',
            resumeAtLabel:
              'Resuming in 10 minutes — next up: 2×2 Impact vs. Effort Matrix & Charter Consent',
            items: [],
          },
          facilitatorView: {
            notes:
              'Review top whiteboard stickies and unanswered Q&A items during the break so Section 5 starts briskly.',
            layoutHint: 'section',
            bullets: [],
            privateCue: 'Click Start Timer to display the live break countdown.',
          },
          audienceView: {
            mode: 'mirror_slide',
            focusTitle: 'Coffee Break',
            focusMessage: 'Workshop resumes shortly for prioritization and decision sign-off.',
          },
          styleOverride: BREAK_SLATE_OVERRIDE,
        },
      ],
    },
    {
      order: 4,
      title: 'Section 5: Portfolio Prioritization & Risk Trade-Offs',
      purpose:
        'Plot candidate AI initiatives by Business Impact vs. Effort, lock the primary board KPI poll, and surface the #1 6-month production blocker.',
      durationMinutes: 20,
      primaryOutcome:
        'Prioritized 2×2 AI lighthouse portfolio, agreed board metric anchor, and top blocker to mitigate.',
      outOfScopeItems: ['Detailed vendor RFP scoring'],
      workingCanvasTemplate:
        'Prioritized Bets for {{customer_name}}: Focus Wave 1 on high-impact, low/medium-effort workflows backed by clear governance.',
      stages: [
        {
          id: 'ex_v2_s11_matrix',
          title: '2×2 Prioritization Matrix (Impact vs Effort)',
          stageType: 'matrix_2x2',
          durationMinutes: 9,
          prompt:
            'Plot {{customer_name}}’s top candidate AI initiatives on Business Impact vs. Implementation Effort',
          description:
            'Submit initiative cards with Impact (1–10) and Effort (1–10) scores; drag or adjust placement live with the room.',
          facilitatorNote:
            'Challenge any item clustered in Quick Wins (High Impact, Low Effort) on hidden data readiness dependencies.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          boardConfig: {
            xAxisLabel: 'Implementation Effort & Data Risk (Low -> High)',
            yAxisLabel: 'Measurable Business Impact (Low -> High)',
            allowGuestAdd: true,
            allowGuestUpvote: true,
          },
          facilitatorView: {
            notes:
              'Aim for 2 clear Wave-1 Quick Wins (top-left quadrant) and 1 Strategic Bet (top-right). Drag cards live as executives debate.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Confirm top-left cards become the Wave 1 pilot focus.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s12_poll',
          title: 'Board-Level Anchor Metric Poll',
          stageType: 'poll',
          durationMinutes: 5,
          prompt:
            'To declare AI adoption a clear win for {{customer_name}} in {{time_horizon}}, which proof point matters MOST to the board?',
          description: 'Select the single primary anchor KPI your leadership team will back.',
          facilitatorNote:
            'Probe minority votes — often Legal/Risk backs Compliance while Ops backs Cycle Time.',
          isAnonymous: true,
          options: [
            'Measurable cycle-time & cost reduction in core operations',
            'Trusted enterprise knowledge & employee productivity lift',
            'Zero-breach compliance, auditability & responsible AI governance',
            'Faster customer responsiveness & revenue retention',
          ],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Lock the winning anchor KPI into Section 6’s Working Canvas charter.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Ask top-2 option champions how they work together.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s13_opentext',
          title: 'Single Biggest 6-Month Production Blocker',
          stageType: 'opentext',
          durationMinutes: 6,
          prompt:
            'If {{customer_name}}’s Wave-1 production AI launch stalls 6 months from now, what will be the #1 root cause?',
          description:
            'Share your candid prediction across data quality, legal approval, adoption, or ownership.',
          facilitatorNote:
            'Convert the top 2 blockers directly into mitigated action items on the Action Register next.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Read the sharpest 3–4 responses aloud and assign an owner to each in the Action Register.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Bridge directly into Section 6 commitments.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
      ],
    },
    {
      order: 5,
      title: 'Section 6: Action Register & Executive Consent Sign-Off',
      purpose:
        'Refine the live Working Canvas charter, assign named 90-day owners in the Action Register, and record formal Green/Amber/Red executive consent.',
      durationMinutes: 25,
      primaryOutcome:
        'Named 90-day Action Register and sponsor-locked AI Adoption & Success Charter.',
      outOfScopeItems: ['Multi-year ERP replacement'],
      workingCanvasTemplate:
        'AI ADOPTION CHARTER — {{customer_name}} ({{time_horizon}}):\n1. Wave-1 Focus: Execute top-left 2×2 lighthouse initiatives across {{priority_domains}}.\n2. Board Anchor Metric: Quantified operational & compliance scorecard.\n3. Governance Gate: {{executive_sponsor}} chairs monthly production readiness & risk reviews.',
      stages: [
        {
          id: 'ex_v2_s14_synthesis',
          title: 'Live Charter Co-Creation & Review',
          stageType: 'presentation_slide',
          durationMinutes: 6,
          prompt: 'Refining the {{customer_name}} AI Adoption & Success Charter',
          description:
            'Final wording review before capturing named owners and formal executive consent.',
          facilitatorNote:
            'Edit the Live Working Canvas box on screen as executives sharpen the three charter clauses.',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Read each clause aloud and invite crisp wording edits in the Live Working Canvas before advancing.',
            layoutHint: 'bullets',
            bullets: [
              'Clause 1 — Focus: Graduate Wave-1 AI workflows from pilot to governed production.',
              'Clause 2 — Measure: Track board-backed KPI outcomes at 30 / 60 / 90 days.',
              'Clause 3 — Govern: {{executive_sponsor}} leads monthly value & compliance gates.',
            ],
            privateCue: 'Confirm everyone sees their edit reflected before the Action Register.',
          },
          audienceView: {
            mode: 'mirror_slide',
            focusTitle: 'Charter Review',
            focusMessage: 'Review the final charter clauses with the facilitator.',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s15_actions',
          title: '90-Day Action Item & Decision Register',
          stageType: 'action_register',
          durationMinutes: 10,
          prompt:
            'Log concrete 30/60/90-day actions, named executive owners, and target dates for {{customer_name}}',
          description:
            'Capture every commitment required to clear blockers and launch Wave-1 production gates.',
          facilitatorNote:
            'Ensure every action has a single named owner (not a department) and mark agreed items as Agreed.',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
          boardConfig: {
            allowGuestAdd: true,
            allowGuestUpvote: false,
          },
          facilitatorView: {
            notes:
              'Seed 2–3 core actions live (e.g., Data Lineage Audit, AI Governance Gate Charter, Wave-1 Business Case) and confirm owners aloud.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Verify every action has a named owner & target date.',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
        {
          id: 'ex_v2_s16_consent',
          title: 'Identified Executive Consent Vote',
          stageType: 'consent_vote',
          durationMinutes: 9,
          prompt:
            'Do you consent to locking this AI Adoption & Success Charter and Action Register for {{customer_name}}?',
          description:
            'Green = Full support · Amber = Support with recorded reservation · Red = Material objection with proposed amendment.',
          facilitatorNote:
            'Discuss any Amber reservations or Red amendments live, update the Working Canvas, then click "Confirm & Lock Decision".',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
          facilitatorView: {
            notes:
              'Because this vote is identified, thank each sponsor for candid Amber/Red inputs and resolve amendments before locking.',
            layoutHint: 'activity',
            bullets: [],
            privateCue: 'Click "Confirm & Lock Decision", then "End Workshop & Summary"!',
          },
          audienceView: {
            mode: 'interactive',
            focusTitle: '',
            focusMessage: '',
          },
          styleOverride: null,
        },
      ],
    },
  ],
};
