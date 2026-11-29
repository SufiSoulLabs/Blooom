import type {
  BounceBackResponse,
  Goal,
  GoalRevisionResponse,
  PlanAdaptationResponse,
  PlanDiffItem,
} from '../types.ts';
import { formatCadenceLabel, getActiveStepForGoal } from './streaks.ts';

function formatCue(cue: { cue: string; when: string; where: string }): string {
  return `${cue.cue} · ${cue.when} · ${cue.where}`;
}

export function buildAdaptationDiff(
  goal: Goal,
  adaptation: PlanAdaptationResponse
): PlanDiffItem[] {
  const diffs: PlanDiffItem[] = [];
  const activeStep = getActiveStepForGoal(goal);

  if (adaptation.newStep) {
    diffs.push({
      fieldLabel: activeStep.isBranchStep ? 'Active Step' : 'Root Practice',
      before: activeStep.title,
      after: adaptation.newStep.title,
      kind: 'update',
    });
  }

  if (adaptation.updatedCue) {
    const beforeCue = formatCue(goal.implementationIntention);
    const afterCue = formatCue(adaptation.updatedCue);
    if (beforeCue !== afterCue) {
      diffs.push({
        fieldLabel: 'When · Where · Cue',
        before: beforeCue,
        after: afterCue,
        kind: 'update',
      });
    }
  }

  if (adaptation.newBranch) {
    diffs.push({
      fieldLabel: 'New Branch',
      after: `${adaptation.newBranch.branchTitle} (${adaptation.newBranch.steps.length} steps)`,
      kind: 'add',
    });
  }

  if (adaptation.newObstacle) {
    diffs.push({
      fieldLabel: 'If-Then Fallback',
      after: `If ${adaptation.newObstacle.trigger} -> Then ${adaptation.newObstacle.fallback}`,
      kind: 'add',
    });
  }

  return diffs;
}

export function buildRevisionDiff(goal: Goal, revision: GoalRevisionResponse): PlanDiffItem[] {
  const diffs: PlanDiffItem[] = [];

  if (revision.title && revision.title.trim() && revision.title.trim() !== goal.title) {
    diffs.push({
      fieldLabel: 'Goal Title',
      before: goal.title,
      after: revision.title.trim(),
      kind: 'update',
    });
  }

  if (revision.purpose !== undefined && revision.purpose.trim() !== goal.purpose.trim()) {
    diffs.push({
      fieldLabel: 'Purpose',
      before: goal.purpose || 'None set',
      after: revision.purpose.trim(),
      kind: 'update',
    });
  }

  if (revision.category && revision.category.trim() && revision.category.trim() !== goal.category) {
    diffs.push({
      fieldLabel: 'Life Area',
      before: goal.category,
      after: revision.category.trim(),
      kind: 'update',
    });
  }

  if (revision.cadence && revision.cadence !== goal.cadence) {
    diffs.push({
      fieldLabel: 'Cadence',
      before: formatCadenceLabel(goal.cadence),
      after: formatCadenceLabel(revision.cadence),
      kind: 'update',
    });
  }

  if (
    revision.rootPractice &&
    revision.rootPractice.trim() &&
    revision.rootPractice.trim() !== goal.rootPractice
  ) {
    diffs.push({
      fieldLabel: 'Root Practice',
      before: goal.rootPractice,
      after: revision.rootPractice.trim(),
      kind: 'update',
    });
  }

  if (
    revision.twoMinuteStep &&
    revision.twoMinuteStep.trim() &&
    revision.twoMinuteStep.trim() !== goal.twoMinuteStep
  ) {
    diffs.push({
      fieldLabel: '2-Minute Floor',
      before: goal.twoMinuteStep,
      after: revision.twoMinuteStep.trim(),
      kind: 'update',
    });
  }

  if (revision.implementationIntention) {
    const beforeCue = formatCue(goal.implementationIntention);
    const afterCue = formatCue(revision.implementationIntention);
    if (beforeCue !== afterCue) {
      diffs.push({
        fieldLabel: 'When · Where · Cue',
        before: beforeCue,
        after: afterCue,
        kind: 'update',
      });
    }
  }

  if (revision.newBranch) {
    diffs.push({
      fieldLabel: 'New Branch',
      after: `${revision.newBranch.branchTitle} (${revision.newBranch.steps.length} steps)`,
      kind: 'add',
    });
  }

  if (revision.newObstacle) {
    diffs.push({
      fieldLabel: 'If-Then Fallback',
      after: `If ${revision.newObstacle.trigger} -> Then ${revision.newObstacle.fallback}`,
      kind: 'add',
    });
  }

  return diffs;
}

export function buildBounceBackDiff(goal: Goal, bounceBack: BounceBackResponse): PlanDiffItem[] {
  const diffs: PlanDiffItem[] = [];
  const activeStep = getActiveStepForGoal(goal);

  if (bounceBack.reentryAction === 'pause_season') {
    diffs.push({
      fieldLabel: 'Status',
      before: 'Active',
      after: 'Paused Season (streak history preserved)',
      kind: 'update',
    });
  }

  if (bounceBack.newCadence && bounceBack.newCadence !== goal.cadence) {
    diffs.push({
      fieldLabel: 'Cadence',
      before: formatCadenceLabel(goal.cadence),
      after: formatCadenceLabel(bounceBack.newCadence),
      kind: 'update',
    });
  }

  if (bounceBack.newStep) {
    diffs.push({
      fieldLabel: activeStep.isBranchStep ? 'Lighter Reentry Step' : 'Root Practice',
      before: activeStep.title,
      after: bounceBack.newStep.title,
      kind: 'update',
    });
  }

  if (bounceBack.updatedCue) {
    const beforeCue = formatCue(goal.implementationIntention);
    const afterCue = formatCue(bounceBack.updatedCue);
    if (beforeCue !== afterCue) {
      diffs.push({
        fieldLabel: 'When · Where · Cue',
        before: beforeCue,
        after: afterCue,
        kind: 'update',
      });
    }
  }

  if (bounceBack.newObstacle) {
    diffs.push({
      fieldLabel: 'If-Then Fallback',
      after: `If ${bounceBack.newObstacle.trigger} -> Then ${bounceBack.newObstacle.fallback}`,
      kind: 'add',
    });
  }

  return diffs;
}
