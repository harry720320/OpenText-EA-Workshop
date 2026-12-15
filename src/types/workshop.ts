export type UserRole = 'admin' | 'editor' | 'read-only';

export type StageType =
  | 'presentation_slide'
  | 'facilitator_slide'
  | 'agenda_break'
  | 'media_slide'
  | 'qa_queue'
  | 'whiteboard'
  | 'matrix_2x2'
  | 'action_register'
  | 'poll'
  | 'rating'
  | 'wordcloud'
  | 'opentext'
  | 'structured_feedback'
  | 'consent_vote'
  | 'drawing_canvas';

export type InteractiveStageType = Exclude<
  StageType,
  'presentation_slide' | 'facilitator_slide' | 'agenda_break' | 'media_slide' | 'drawing_canvas'
>;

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

export interface WorkshopStyleTheme {
  name: string;
  sourceFileName?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  headingFont: string;
  bodyFont: string;
}

export type AudienceViewMode =
  | 'interactive'
  | 'mirror_slide'
  | 'hidden_focus'
  | 'custom_message';

export interface FacilitatorViewConfig {
  notes: string;
  layoutHint?: 'title' | 'bullets' | 'two_column' | 'section' | 'activity' | 'visual';
  bullets?: string[];
  privateCue?: string;
}

export interface AudienceViewConfig {
  mode: AudienceViewMode;
  focusTitle?: string;
  focusMessage?: string;
}

export interface MediaConfig {
  kind: 'image' | 'diagram_svg' | 'video';
  url: string;
  caption?: string;
  altText?: string;
}

export interface BoardConfig {
  columns?: string[];
  stickyColors?: string[];
  xAxisLabel?: string;
  yAxisLabel?: string;
  allowGuestAdd?: boolean;
  allowGuestUpvote?: boolean;
}

export interface AgendaItem {
  time: string;
  title: string;
  durationMinutes: number;
}

export interface AgendaConfig {
  mode: 'agenda' | 'break';
  items: AgendaItem[];
  resumeAtLabel?: string;
}

export type CanvasBackgroundStyle = 'blank' | 'dot_grid' | 'lined' | 'quadrant';

export type CanvasToolType =
  | 'pen'
  | 'highlighter'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'text'
  | 'eraser';

export interface CanvasElement {
  id: string;
  kind: 'pen' | 'highlighter' | 'rect' | 'ellipse' | 'arrow' | 'text';
  color: string;
  strokeWidth: number;
  points?: number[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  fontSize?: number;
}

export interface CanvasConfig {
  backgroundStyle: CanvasBackgroundStyle;
  defaultColor?: string;
  defaultStrokeWidth?: number;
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
  facilitatorView?: FacilitatorViewConfig;
  audienceView?: AudienceViewConfig;
  mediaConfig?: MediaConfig;
  boardConfig?: BoardConfig;
  agendaConfig?: AgendaConfig;
  canvasConfig?: CanvasConfig;
  styleOverride?: WorkshopStyleTheme | null;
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
  styleOverride?: WorkshopStyleTheme | null;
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
  styleTheme?: WorkshopStyleTheme | null;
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
  imageDataUrl?: string;
  imageCaption?: string;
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
  styleTheme?: WorkshopStyleTheme | null;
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
  styleOverride?: WorkshopStyleTheme | null;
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
  qaTopQuestions?: Array<{ text: string; upvotes: number; status: string; authorLabel: string }>;
  boardItemCount?: number;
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
  activeAudienceMode?: AudienceViewMode;
  activeTheme?: WorkshopStyleTheme | null;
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
  stageType: StageType;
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

export type BoardItemKind = 'qa_question' | 'sticky_note' | 'matrix_card' | 'action_item';

export type BoardItemStatus =
  | 'open'
  | 'pinned'
  | 'answered'
  | 'agreed'
  | 'in_progress'
  | 'deferred';

export interface BoardItem {
  id: string;
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  stageId: string;
  kind: BoardItemKind;
  text: string;
  authorLabel: string;
  color: string;
  columnKey: string;
  x: number;
  y: number;
  upvotes: number;
  upvoterTokens: string[];
  status: BoardItemStatus;
  ownerName: string;
  dueDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CanvasBoardSnapshot {
  id: string;
  sessionId: string;
  instanceId: string;
  exerciseId: string;
  stageId: string;
  hostId: string;
  stageTitle: string;
  backgroundStyle: CanvasBackgroundStyle;
  elementsJson: string;
  snapshotUrl: string;
  updatedAt?: unknown;
}
