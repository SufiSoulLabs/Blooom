export type CadenceType = 'daily' | 'three_per_week' | 'weekly';
export type GoalStatus = 'active' | 'paused' | 'completed';
export type CheckInReaction = 'enjoyed' | 'steady' | 'heavy' | 'two_min' | 'no_fit' | 'obstacle';
export type MemoryCategory = 'rhythm' | 'preference' | 'friction' | 'motivation';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening';
export type AdaptationStyle = 'curious' | 'balanced' | 'close_fit';
export type MemoryMaturity = 'tentative' | 'emerging' | 'steady' | 'fading';

export interface MemoryInsight {
  id: string;
  fact: string;
  category: MemoryCategory;
  learnedAt: string;
  lastConfirmedAt?: string;
  evidenceCount?: number;
}

export interface LearnedInsightDraft {
  fact: string;
  category: MemoryCategory;
  supersedesMemoryId?: string;
}

export interface TodayPulse {
  date: string; // YYYY-MM-DD in local time (resets automatically next day)
  userNote: string;
  reply: string;
  mode: 'light' | 'normal' | 'stretch';
  focusGoalId?: string;
  focusReason?: string;
}

export interface DayPulseResponse {
  reply: string;
  mode: 'light' | 'normal' | 'stretch';
  focusGoalId?: string;
  focusReason?: string;
  keepTemporary: boolean;
  proposedGoalChange?: {
    goalId: string;
    adaptation: PlanAdaptationResponse;
  };
  learnedInsight?: LearnedInsightDraft;
}

export interface ImplementationIntention {
  when: string;
  where: string;
  cue: string;
}

export interface ObstaclePlan {
  id: string;
  trigger: string;
  fallback: string;
}

export interface BranchStep {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
  completedAt?: string;
}

export interface Branch {
  id: string;
  title: string;
  theme: string;
  rationale: string;
  origin: 'starter' | 'ai' | 'custom';
  createdAt: string;
  steps: BranchStep[];
}

export interface CheckIn {
  id: string;
  date: string; // YYYY-MM-DD in local time
  reaction: CheckInReaction;
  timeOfDay?: TimeOfDay;
  stepId?: string;
  stepTitle?: string;
  note?: string;
  createdAt: string;
}

export interface PlanAdaptation {
  id: string;
  date: string;
  trigger: string;
  summary: string;
}

export interface Goal {
  id: string;
  title: string;
  purpose: string;
  category: string;
  cadence: CadenceType;
  status: GoalStatus;
  pausedAt?: string;
  bounceBackDismissedDate?: string;
  rootPractice: string;
  twoMinuteStep: string;
  implementationIntention: ImplementationIntention;
  obstacles: ObstaclePlan[];
  lastDeepenedAtCheckIns?: number;
  createdAt: string;
  checkIns: CheckIn[];
  branches: Branch[];
  adaptations: PlanAdaptation[];
}

export interface ChecklistOption {
  id: string;
  label: string;
  detail?: string;
}

export interface IntakeChecklistStep {
  stepNumber: number;
  totalStepsHint: number;
  understanding: string;
  question: string;
  selectionMode: 'multi' | 'single';
  items: ChecklistOption[];
  readyToDraft: boolean;
}

export interface IntakeHistoryEntry {
  question: string;
  selectedItems: string[];
  customNote?: string;
}

export interface DayZeroBlueprint {
  title: string;
  purpose: string;
  category: string;
  cadence: CadenceType;
  rootPractice: string;
  twoMinuteStep: string;
  implementationIntention: ImplementationIntention;
  starterBranch: {
    branchTitle: string;
    theme: string;
    rationale: string;
    steps: Array<{ title: string; detail: string }>;
  };
  learnedInsight?: LearnedInsightDraft;
}

export interface SuggestedBranch {
  branchTitle: string;
  theme: string;
  rationale: string;
  steps: Array<{
    title: string;
    detail: string;
  }>;
}

export interface PlanAdaptationResponse {
  inferredReaction: CheckInReaction;
  reply: string;
  adjustmentType: 'replace_step' | 'sprout_branch' | 'shift_cue' | 'add_obstacle' | 'keep_going';
  newStep?: {
    title: string;
    detail: string;
  };
  updatedCue?: ImplementationIntention;
  newBranch?: SuggestedBranch;
  newObstacle?: {
    trigger: string;
    fallback: string;
  };
  learnedInsight?: LearnedInsightDraft;
}

export interface GoalRevisionResponse {
  reply: string;
  title?: string;
  purpose?: string;
  category?: string;
  cadence?: CadenceType;
  rootPractice?: string;
  twoMinuteStep?: string;
  implementationIntention?: ImplementationIntention;
  newBranch?: SuggestedBranch;
  newObstacle?: {
    trigger: string;
    fallback: string;
  };
  learnedInsight?: LearnedInsightDraft;
}

export interface BounceBackResponse {
  reply: string;
  reentryAction: 'lighten_step' | 'shift_cue' | 'lower_cadence' | 'pause_season' | 'two_min_restart';
  newStep?: {
    title: string;
    detail: string;
  };
  updatedCue?: ImplementationIntention;
  newCadence?: CadenceType;
  newObstacle?: {
    trigger: string;
    fallback: string;
  };
  learnedInsight?: LearnedInsightDraft;
}

export interface PlanDiffItem {
  fieldLabel: string;
  before?: string;
  after: string;
  kind: 'update' | 'add';
}

export interface WeeklyTuneUpResponse {
  summary: string;
  observation: string;
  actionType: 'lower_cadence' | 'add_obstacle' | 'evolve_branch' | 'stay_steady';
  actionLabel: string;
  actionRationale: string;
  targetGoalId?: string;
  targetGoalTitle?: string;
  newCadence?: CadenceType;
  suggestedObstacle?: {
    trigger: string;
    fallback: string;
  };
}

export interface WorkspaceData {
  goals: Goal[];
  personalMemory?: MemoryInsight[];
  adaptationStyle?: AdaptationStyle;
  todayPulse?: TodayPulse | null;
  updatedAt: string;
}
