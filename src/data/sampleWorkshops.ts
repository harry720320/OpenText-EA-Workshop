import type { TemplateExercise, TemplateVariable } from '../types/workshop';

export const EXECUTIVE_AI_SAMPLE_TITLE = 'Executive Alignment on AI Adoption & Success';

export interface SampleWorkshopBlueprint {
  title: string;
  description: string;
  variables: TemplateVariable[];
  exercises: Array<Omit<TemplateExercise, 'id' | 'templateId' | 'createdAt' | 'updatedAt'>>;
}

export const EXECUTIVE_AI_ALIGNMENT_BLUEPRINT: SampleWorkshopBlueprint = {
  title: EXECUTIVE_AI_SAMPLE_TITLE,
  description:
    'A high-energy 85-minute executive alignment workshop transforming fragmented AI experiments into a sponsor-backed adoption charter with clear value metrics, governance guardrails, and formal consent.',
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
      title: 'Exercise 1: Opening Pulse & AI Reality Check',
      purpose:
        'Warm up the room immediately via QR code, surface unspoken executive sentiment, and benchmark perceived leadership alignment before debating strategy.',
      durationMinutes: 15,
      primaryOutcome: 'Shared baseline of room energy and leadership alignment gap.',
      outOfScopeItems: ['Vendor model selection', 'Detailed cloud infrastructure sizing'],
      workingCanvasTemplate:
        '{{customer_name}} Leadership Pulse: Establish shared clarity on AI success criteria over {{time_horizon}}.',
      stages: [
        {
          id: 'ex_ai_s1',
          title: 'Minute-0 Icebreaker Word Cloud',
          stageType: 'wordcloud',
          durationMinutes: 5,
          prompt:
            'In 1–3 words, what is the dominant feeling in the room about {{customer_name}}’s AI journey today?',
          description:
            'Scan the QR code to put your honest signal on screen — anonymous, candid, and unedited.',
          facilitatorNote:
            'Call out the contrast between optimistic words (e.g., speed, opportunity) and tension words (e.g., fragmented, risk) before showing any slides.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
        },
        {
          id: 'ex_ai_s2',
          title: 'Alignment Confidence Pulse',
          stageType: 'rating',
          durationMinutes: 5,
          prompt:
            'How aligned is {{customer_name}}’s leadership team today on what measurable "AI Success" looks like for {{time_horizon}}?',
          description: '1 = Every function defines success differently · 5 = Unified scorecard & priorities',
          facilitatorNote:
            'If average score is below 3.5, validate it: "This gap is exactly why we are locking one shared charter today."',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
        },
      ],
    },
    {
      order: 1,
      title: 'Exercise 2: Stress-Test the AI Ambition Hypothesis',
      purpose:
        'Present the pre-work synthesis for {{customer_name}} and invite anonymous executive red-teaming to sharpen ambition without hierarchy bias.',
      durationMinutes: 25,
      primaryOutcome: 'Stress-tested ambition statement reflecting cross-functional executive reality.',
      outOfScopeItems: ['Budget sign-off for individual point tools', 'HR headcount restructuring'],
      workingCanvasTemplate:
        'By {{time_horizon}}, {{customer_name}} will move from isolated pilots to governed production AI across {{priority_domains}}, sponsored by {{executive_sponsor}}.',
      stages: [
        {
          id: 'ex_ai_s3',
          title: 'Pre-Work Synthesis & Strawman',
          stageType: 'facilitator_slide',
          durationMinutes: 8,
          prompt: 'Pre-Work Reality Check for {{customer_name}}',
          description:
            'Observed Signal: {{prework_hypothesis}}\n\nFocus Domains Under Review: {{priority_domains}}\nExecutive Sponsor: {{executive_sponsor}}',
          facilitatorNote:
            'Spend under 5 minutes framing this slide — treat it explicitly as a strawman built to be challenged in the next stage.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
        },
        {
          id: 'ex_ai_s4',
          title: 'Anonymous Executive Red-Team',
          stageType: 'structured_feedback',
          durationMinutes: 12,
          prompt:
            'Pressure-test {{customer_name}}’s AI Ambition strawman anonymously — what must change for this to succeed?',
          description:
            'Submit candid feedback across any dimension below; identities are completely hidden.',
          facilitatorNote:
            'Read aloud the sharpest items under CHANGE and MISSING first, then ask {{executive_sponsor}} which tension resonates most.',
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
              prompt: 'What phrasing, target, or assumption feels unrealistic?',
            },
            {
              key: 'remove',
              label: 'REMOVE',
              prompt: 'What buzzword or low-value distraction should we cut?',
            },
            {
              key: 'missing',
              label: 'MISSING',
              prompt: 'What business capability, risk guardrail, or metric is absent?',
            },
            {
              key: 'prioritise',
              label: 'PRIORITISE FIRST',
              prompt: 'Which single outcome must land in the first 90 days?',
            },
          ],
        },
      ],
    },
    {
      order: 2,
      title: 'Exercise 3: Value Bets & Friction Trade-Offs',
      purpose:
        'Force concrete prioritization among competing AI initiatives and expose the single biggest organizational or data blocker early.',
      durationMinutes: 20,
      primaryOutcome: 'Ranked flagship AI lighthouse bet plus top enterprise risk to mitigate.',
      outOfScopeItems: ['Detailed API integration architecture', 'RFP vendor scoring'],
      workingCanvasTemplate:
        'Flagship AI Bet for {{customer_name}}: Prioritize the highest-confidence measurable workflow with built-in compliance guardrails.',
      stages: [
        {
          id: 'ex_ai_s5',
          title: 'Flagship Value Criterion Poll',
          stageType: 'poll',
          durationMinutes: 10,
          prompt:
            'To declare AI adoption a clear win for {{customer_name}} in {{time_horizon}}, which proof point matters MOST to the board?',
          description: 'Select the single primary anchor metric your team will back.',
          facilitatorNote:
            'If votes split between Cost Savings and Compliance/Trust, highlight how governed automation can deliver both — then probe the minority voters.',
          isAnonymous: true,
          options: [
            'Measurable cycle-time & cost reduction in core operations',
            'Trusted enterprise knowledge & employee productivity lift',
            'Zero-breach compliance, auditability & responsible AI governance',
            'Faster customer responsiveness & revenue retention',
          ],
          allowMultiple: false,
          fields: [],
        },
        {
          id: 'ex_ai_s6',
          title: 'Single Biggest Production Blocker',
          stageType: 'opentext',
          durationMinutes: 10,
          prompt:
            'If {{customer_name}}’s first production AI launch stalls 6 months from now, what will be the #1 root cause?',
          description: 'Think across data quality, legal approval, change adoption, or ownership.',
          facilitatorNote:
            'Cluster recurring blockers aloud and move any deep technical architecture dependencies straight into the Parking Lot.',
          isAnonymous: true,
          options: [],
          allowMultiple: false,
          fields: [],
        },
      ],
    },
    {
      order: 3,
      title: 'Exercise 4: Adoption Charter & Executive Consent',
      purpose:
        'Refine the live Working Canvas statement together, capture identified Green/Amber/Red executive consent, and lock the final workshop decision.',
      durationMinutes: 25,
      primaryOutcome:
        'Sponsor-locked AI Adoption & Success Charter with recorded reservations and next-step owners.',
      outOfScopeItems: ['Multi-year enterprise ERP modernization'],
      workingCanvasTemplate:
        'CHARTER FOR {{customer_name}} ({{time_horizon}}):\n1. North Star: Graduate high-impact AI use cases across {{priority_domains}} from pilot to governed production.\n2. Success Measure: Quantified operational cycle-time / quality improvement under unified auditability.\n3. Governance & Sponsor: {{executive_sponsor}} chairs monthly value & risk gate reviews.',
      stages: [
        {
          id: 'ex_ai_s7',
          title: 'Live Charter Co-Creation',
          stageType: 'facilitator_slide',
          durationMinutes: 10,
          prompt: 'Refining the {{customer_name}} AI Adoption & Success Charter',
          description:
            'Edit the Live Working Canvas below together based on the Red-Team and Blocker findings before calling for formal executive consent.',
          facilitatorNote:
            'Edit the Live Working Canvas box directly on screen while reading each clause aloud; ask for crisp wording tweaks before moving to Consent Vote.',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
        },
        {
          id: 'ex_ai_s8',
          title: 'Identified Executive Consent Vote',
          stageType: 'consent_vote',
          durationMinutes: 15,
          prompt:
            'Do you consent to locking this AI Adoption & Success Charter for {{customer_name}}?',
          description:
            'Green = Full support · Amber = Support with recorded reservation · Red = Material objection with proposed amendment.',
          facilitatorNote:
            'Resolve any Red vote amendment live in the Working Canvas before clicking "Confirm & Lock Decision" with {{executive_sponsor}}.',
          isAnonymous: false,
          options: [],
          allowMultiple: false,
          fields: [],
        },
      ],
    },
  ],
};
