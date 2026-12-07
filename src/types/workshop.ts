export type UserRole = 'admin' | 'editor' | 'read-only';

export type StageType =
  | 'facilitator_slide'
  | 'poll'
  | 'rating'
  | 'wordcloud'
  | 'opentext'
  | 'structured_feedback'
  | 'consent_vote';

export type VariableType = 'text' | 'textarea' | 'list' | 'date';

export interface TemplateVariable {
  key: string;
  label: string;
  type: VariableType;
  defaultValue: string;
  placeholder: string;
  required: boolean;
}

export interface StructuredFieldDef {
  key: string;
  label: string;
  prompt: string;
}

export interface ExerciseStage {
  id: string;
  title: string;
  stageType: StageType;
  durationMinutes: number;
  prompt: string;
  description: string;
  facilitatorNote?: string;
  isAnonymous: boolean;
  options: string[];
  allowMultiple: boolean;
  fields: StructuredFieldDef[];
}

export interface TemplateExercise {
  id: string;
  templateId: string;
  order: number;
  title: string;
  purpose: string;
  durationMinutes: number;
  primaryOutcome: string;
  outOfScopeItems: string[];
  workingCanvasTemplate: string;
  stages: ExerciseStage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkshopTemplate {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  ownerName: string;
  catalogVisible: boolean;
  readUserIds: string[];
  writeUserIds: string[];
  variables: TemplateVariable[];
  exerciseCount: number;
  lastClaimCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ArchitectProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  updatedAt?: unknown;
}

export interface TemplateShareCode {
  code: string;
  templateId: string;
  mode: 'read' | 'write';
  ownerId: string;
  active: boolean;
  createdAt?: unknown;
}

export interface ParkingLotItem {
  id: string;
  text: string;
  category: string;
  addedAt: string;
}

export interface SummarySlideMetric {
  label: string;
  value: string;
  detail: string;
}

export interface SummarySlide {
  id: string;
  slideNumber: number;
  layout:
    | 'title'
    | 'executive_summary'
    | 'metrics'
    | 'exercise_findings'
    | 'themes'
    | 'decision_register'
    | 'next_steps';
  kicker: string;
  title: string;
  summary: string;
  bullets: string[];
  metrics: SummarySlideMetric[];
  callout: string;
}

export interface WorkshopInstance {
  id: string;
  hostId: string;
  hostName: string;
  sourceTemplateId: string;
  sourceTemplateTitle: string;
  title: string;
  customerName: string;
  status: 'draft' | 'live' | 'completed';
  variableValues: Record<string, string>;
  parkingLot: ParkingLotItem[];
  activeSessionId: string;
  summaryDeck: SummarySlide[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstanceExercise {
  id: string;
  instanceId: string;
  hostId: string;
  order: number;
  title: string;
  purpose: string;
  durationMinutes: number;
  primaryOutcome: string;
  outOfScopeItems: string[];
  workingCanvasTemplate: string;
  confirmedCanvasText: string;
  isLocked: boolean;
  stages: ExerciseStage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicSummary {
  totalResponses: number;
  pollCounts: Record<string, number>;
  ratingAverage: number;
  ratingCounts: Record<string, number>;
  wordFrequencies: Array<{ word: string; count: number }>;
  textHighlights: string[];
  structuredBuckets: Record<string, string[]>;
  consentCounts: { green: number; amber: number; red: number };
  consentNotes: Array<{
    vote: 'green' | 'amber' | 'red';
    participantLabel: string;
    reservationOrObjection: string;
    proposedAmendment: string;
  }>;
}

export interface LiveSession {
  id: string;
  instanceId: string;
  hostId: string;
  workshopTitle: string;
  customerName: string;
  joinCode: string;
  isActive: boolean;
  acceptingResponses: boolean;
  showResultsToAttendees: boolean;
  activeExerciseId: string;
  activeExerciseTitle: string;
  activeStageId: string;
  activeStage: ExerciseStage;
  workingCanvasLive: string;
  publicSummary: PublicSummary;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendeeResponse {
  id: string;
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  stageId: string;
  stageType: Exclude<StageType, 'facilitator_slide'>;
  isAnonymous: boolean;
  participantLabel: string;
  selectedOptions: string[];
  ratingValue: number;
  textValue: string;
  structuredValues: Record<string, string>;
  consentVote: '' | 'green' | 'amber' | 'red';
  reservationOrObjection: string;
  proposedAmendment: string;
  createdAt?: unknown;
}
