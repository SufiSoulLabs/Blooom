import type {
  BounceBackResponse,
  CadenceType,
  DayPulseResponse,
  DayZeroBlueprint,
  Goal,
  GoalRevisionResponse,
  IntakeChecklistStep,
  IntakeHistoryEntry,
  MemoryInsight,
  PlanAdaptationResponse,
  SuggestedBranch,
  WeeklyTuneUpResponse,
} from '../types.ts';

type DomainKind =
  | 'fitness'
  | 'writing'
  | 'learning'
  | 'mindfulness'
  | 'creative'
  | 'finance'
  | 'general';

function detectDomain(text: string): { kind: DomainKind; category: string } {
  const lower = text.toLowerCase();
  if (/(run|walk|gym|workout|lift|yoga|stretch|swim|bike|exercise|fitness|strength|cardio|pushup|steps|health)/.test(lower)) {
    return { kind: 'fitness', category: 'Health & Movement' };
  }
  if (/(write|writing|journal|blog|essay|book|novel|newsletter|draft|words)/.test(lower)) {
    return { kind: 'writing', category: 'Writing & Reflection' };
  }
  if (/(spanish|french|japanese|german|korean|chinese|language|study|learn|code|coding|program|read|reading|book|guitar|piano|music|math|course)/.test(lower)) {
    return { kind: 'learning', category: 'Learning & Craft' };
  }
  if (/(meditat|sleep|breath|mindful|calm|stress|bedtime|wake|morning routine|screen|phone|rest)/.test(lower)) {
    return { kind: 'mindfulness', category: 'Calm & Energy' };
  }
  if (/(draw|sketch|paint|design|photo|art|cook|bake|garden|craft|build|make)/.test(lower)) {
    return { kind: 'creative', category: 'Creative Practice' };
  }
  if (/(save|budget|money|spend|invest|finance|debt|clean|tidy|declutter|organize|inbox)/.test(lower)) {
    return { kind: 'finance', category: 'Life & Focus' };
  }
  return { kind: 'general', category: 'Personal Growth' };
}

function cleanWishTitle(wish: string): string {
  const trimmed = wish
    .trim()
    .replace(/^(i want to|i'd like to|i would like to|i need to|help me|start|try to|trying to|want to|goal:?)\s+/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!trimmed) return 'Steady Personal Practice';
  const words = trimmed.split(/\s+/).slice(0, 7).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function inferCadence(text: string): CadenceType {
  const lower = text.toLowerCase();
  if (/(once a week|weekly|every sunday|every saturday|weekends|1x|1 time)/.test(lower)) {
    return 'weekly';
  }
  if (/(3x|three times|few times|alternate|every other|weekdays|3 days|twice|2-3|light|gentle|busy|sustainable)/.test(lower)) {
    return 'three_per_week';
  }
  return 'daily';
}

function inferCue(text: string, fallbackHour?: number): { when: string; where: string; cue: string } {
  const lower = text.toLowerCase();
  if (/(morning|wake|coffee|breakfast|before work|am\b)/.test(lower)) {
    return {
      when: 'Morning (around 8:00 AM)',
      where: 'Your usual morning spot',
      cue: 'Right after making your first drink of the day',
    };
  }
  if (/(lunch|midday|noon|afternoon)/.test(lower)) {
    return {
      when: 'Midday (around 12:30 PM)',
      where: 'Quiet desk or nearby break spot',
      cue: 'Right after finishing lunch or stepping away from screens',
    };
  }
  if (/(evening|night|dinner|after work|bed|pm\b|wind down)/.test(lower)) {
    return {
      when: 'Evening (around 7:30 PM)',
      where: 'Calm corner at home',
      cue: 'Right after wrapping up dinner or closing your laptop',
    };
  }
  if (typeof fallbackHour === 'number' && fallbackHour >= 17) {
    return {
      when: 'Evening (around 7:30 PM)',
      where: 'A quiet spot at home',
      cue: 'Right after dinner or closing work for the day',
    };
  }
  return {
    when: 'Morning (around 8:30 AM)',
    where: 'Your preferred focus spot',
    cue: 'Right after your morning coffee or tea',
  };
}

function flattenHistory(history: IntakeHistoryEntry[]): string {
  return history
    .map((h) => [...h.selectedItems, h.customNote ?? ''].join(' '))
    .join(' ');
}

export function localDayPulse(params: {
  message: string;
  goals: Array<Goal & { doneToday?: boolean }>;
  personalMemory?: MemoryInsight[];
  currentHour?: number;
}): DayPulseResponse {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();
  const openGoals = params.goals.filter((g) => g.status === 'active' && !g.doneToday);

  const isLight =
    /(tired|exhaust|drain|sick|busy|swamp|overwhelm|rough|low energy|bad sleep|headache|travel|pack|no time|short on time|stressed|heavy|burnt)/.test(
      lower
    );
  const isStretch =
    /(great|energiz|strong|pumped|motivated|extra time|free day|focused|ready|fresh|excited|good mood)/.test(
      lower
    );
  const isRecurring =
    /(always|every day|every week|never works|keeps happening|constantly|permanently|change my schedule)/.test(
      lower
    );

  // Pick a relevant open goal if mentioned, otherwise shortest/first open goal
  const matchedGoal =
    openGoals.find((g) => lower.includes(g.title.toLowerCase().split(' ')[0] ?? '')) ??
    openGoals[0];

  if (isLight) {
    const response: DayPulseResponse = {
      mode: 'light',
      keepTemporary: !isRecurring,
      reply: matchedGoal
        ? `Got it — keeping today gentle in Light Day Mode. Protect your rhythm with just the 2-minute version of "${matchedGoal.title}" and leave your long-term plan untouched.`
        : 'Got it — switching to Light Day Mode for today only. Tiny 2-minute steps count fully today, and tomorrow resets naturally.',
      ...(matchedGoal
        ? {
            focusGoalId: matchedGoal.id,
            focusReason: `Its 2-minute step ("${matchedGoal.twoMinuteStep}") keeps momentum alive with minimal energy.`,
          }
        : {}),
    };

    if (isRecurring && matchedGoal) {
      response.proposedGoalChange = {
        goalId: matchedGoal.id,
        adaptation: {
          inferredReaction: 'heavy',
          reply: `Since this timing keeps feeling cramped, we can add a built-in backup plan for "${matchedGoal.title}".`,
          adjustmentType: 'add_obstacle',
          newObstacle: {
            trigger: `When energy or time runs short (${msg.slice(0, 60)})`,
            fallback: matchedGoal.twoMinuteStep,
          },
          learnedInsight: {
            fact: `Prefers a 2-minute fallback when days get compressed: "${msg.slice(0, 70)}"`,
            category: 'friction',
          },
        },
      };
    }

    return response;
  }

  if (isStretch) {
    return {
      mode: 'stretch',
      keepTemporary: true,
      reply: matchedGoal
        ? `Love the momentum today. Start with "${matchedGoal.title}" while your energy is high — and enjoy a deeper session without raising tomorrow’s baseline.`
        : 'Great energy today — ride the wave while it feels effortless, with no pressure to force the same pace tomorrow.',
      ...(matchedGoal
        ? {
            focusGoalId: matchedGoal.id,
            focusReason: 'Best use of today’s extra energy while it feels natural.',
          }
        : {}),
    };
  }

  return {
    mode: 'normal',
    keepTemporary: true,
    reply: matchedGoal
      ? `Heard you. Keep a calm, steady pace today — starting with "${matchedGoal.title}" gives you an easy win first.`
      : 'Heard you. Keeping today’s pace steady and flexible — check off whatever fits naturally.',
    ...(matchedGoal
      ? {
          focusGoalId: matchedGoal.id,
          focusReason: 'Clear, approachable step to build early rhythm today.',
        }
      : {}),
  };
}

export function localIntakeChecklistStep(params: {
  goalWish: string;
  history: IntakeHistoryEntry[];
}): IntakeChecklistStep {
  const title = cleanWishTitle(params.goalWish);
  const { kind } = detectDomain(params.goalWish);
  const stepNumber = params.history.length + 1;

  if (stepNumber === 1) {
    const itemsByDomain: Record<DomainKind, IntakeChecklistStep['items']> = {
      fitness: [
        { id: 'consistency', label: 'Build a steady baseline first', detail: 'Short, repeatable sessions that feel easy to start' },
        { id: 'energy', label: 'Feel better and boost daily energy', detail: 'Focus on mood and movement over intensity' },
        { id: 'milestone', label: 'Work toward a measurable target', detail: 'Gradually progress distance, strength, or duration' },
        { id: 'busy_fit', label: 'Fit around an unpredictable schedule', detail: 'Flexible 3x/week rhythm with a 2-minute floor' },
      ],
      writing: [
        { id: 'daily_flow', label: 'Show up regularly without perfectionism', detail: 'Low-pressure drafts before editing' },
        { id: 'finish_piece', label: 'Finish and share real pieces', detail: 'Move from rough notes to completed work' },
        { id: 'clarity', label: 'Think more clearly through reflection', detail: 'Short, grounded sessions that clear your head' },
        { id: 'micro_start', label: 'Beat blank-page resistance', detail: 'Start with 2 minutes or 3 messy sentences' },
      ],
      learning: [
        { id: 'hands_on', label: 'Learn by doing small real exercises', detail: 'Active practice instead of passive watching' },
        { id: 'bite_sized', label: 'Keep sessions short and daily', detail: '10–15 minutes so it stays fun and sticky' },
        { id: 'deep_sessions', label: 'Fewer, deeper focused sessions (3x/week)', detail: 'Room to get into flow without daily pressure' },
        { id: 'curiosity', label: 'Follow curiosity and keep it playful', detail: 'Explore topics that genuinely pull you in' },
      ],
      mindfulness: [
        { id: 'unwind', label: 'Decompress and quiet mental noise', detail: 'Gentle transitions out of busy parts of the day' },
        { id: 'sleep_rhythm', label: 'Protect evening rest and sleep quality', detail: 'Consistent wind-down cue before bed' },
        { id: 'micro_reset', label: 'Tiny 2-minute resets that stick', detail: 'Easy to keep even on hectic days' },
        { id: 'anchored', label: 'Anchor it to a habit I already have', detail: 'Pair with morning coffee, lunch, or brushing teeth' },
      ],
      creative: [
        { id: 'playful', label: 'Keep it playful with zero judgment', detail: 'Small creative experiments over polished results' },
        { id: 'visible_progress', label: 'Build a small body of work', detail: 'Steady steps that add up week by week' },
        { id: 'unplug', label: 'Make space away from daily chores', detail: 'Protected creative pocket a few times a week' },
        { id: 'tiny_setup', label: 'Lower setup friction so starting is effortless', detail: 'Keep tools ready for a 2-minute start' },
      ],
      finance: [
        { id: 'calm_visibility', label: 'Stay calmly aware without stress', detail: 'Quick, predictable check-ins instead of big cleanups' },
        { id: 'small_wins', label: 'Build momentum with 5–10 minute resets', detail: 'Light upkeep so clutter or tasks never pile up' },
        { id: 'weekly_ritual', label: 'Make it a crisp weekly ritual', detail: 'One reliable slot each week keeps everything smooth' },
        { id: 'simple_rules', label: 'Keep rules dead simple', detail: 'Clear next step so there is zero decision fatigue' },
      ],
      general: [
        { id: 'steady_rhythm', label: 'Start light and make consistency automatic', detail: 'Prioritize showing up over doing a lot at once' },
        { id: 'tangible_steps', label: 'Break it into concrete next actions', detail: 'Know the exact next step every time you begin' },
        { id: 'flexible_pace', label: 'Keep a 3x/week sustainable rhythm', detail: 'Steady progress with natural breathing room' },
        { id: 'joy_first', label: 'Keep it energizing, not like a chore', detail: 'Adapt quickly if a step starts feeling heavy' },
      ],
    };

    return {
      stepNumber: 1,
      totalStepsHint: 2,
      understanding: `Got it — you want to build real traction with "${title}".`,
      question: `What matters most as you start "${title}"?`,
      selectionMode: 'multi',
      items: itemsByDomain[kind],
      readyToDraft: false,
    };
  }

  const firstChoice = params.history[0]?.selectedItems[0] ?? 'keeping it sustainable';
  return {
    stepNumber: 2,
    totalStepsHint: 2,
    understanding: `Makes sense — leaning toward "${firstChoice.toLowerCase()}".`,
    question: `When and how does "${title}" realistically fit your week?`,
    selectionMode: 'single',
    items: [
      { id: 'morning_daily', label: 'Short morning daily rhythm (10–15 min)', detail: 'Right after coffee or waking up, before the day gets noisy' },
      { id: 'evening_daily', label: 'Calm evening daily pocket (10–15 min)', detail: 'After dinner or wrapping up work to wind down' },
      { id: 'three_week', label: '3 times a week with breathing room', detail: 'Steady momentum without daily streak pressure' },
      { id: 'weekly_anchor', label: 'One dedicated weekly session', detail: 'A protected block once a week that feels unhurried' },
    ],
    readyToDraft: true,
  };
}

export function localGoalBlueprint(params: {
  goalWish: string;
  history: IntakeHistoryEntry[];
}): DayZeroBlueprint {
  const title = cleanWishTitle(params.goalWish);
  const combined = `${params.goalWish} ${flattenHistory(params.history)}`;
  const { kind, category } = detectDomain(combined);
  const cadence = inferCadence(combined);
  const cue = inferCue(combined);

  const templates: Record<
    DomainKind,
    {
      purpose: string;
      rootPractice: string;
      twoMinuteStep: string;
      branchTitle: string;
      theme: string;
      rationale: string;
      steps: Array<{ title: string; detail: string }>;
    }
  > = {
    fitness: {
      purpose: `Feel stronger and more energized through steady "${title}".`,
      rootPractice: `15-minute focused session for ${title}`,
      twoMinuteStep: 'Put on your gear and do 2 minutes of easy warm-up movement',
      branchTitle: 'Easy-Start Rhythm',
      theme: 'Consistency',
      rationale: 'Make starting automatic first so energy and endurance build naturally.',
      steps: [
        { title: `Lay out gear and do a light 10-min ${title} session`, detail: 'Finish feeling like you could have done a little more.' },
        { title: `Complete a steady 15-min ${title} session at comfortable pace`, detail: 'Notice what time of day feels smoothest.' },
        { title: `Enjoy a 20-min ${title} session and note one thing that felt good`, detail: 'Reinforce the version of this habit that energizes you.' },
      ],
    },
    writing: {
      purpose: `Build a calm, reliable voice through "${title}".`,
      rootPractice: `15 minutes of uninterrupted drafting for ${title}`,
      twoMinuteStep: 'Open your document and write 3 messy sentences with zero editing',
      branchTitle: 'Zero-Friction Drafting',
      theme: 'Momentum',
      rationale: 'Separate showing up from editing so blank-page resistance fades fast.',
      steps: [
        { title: 'Set a 10-minute timer and draft without backspacing', detail: 'Capture rough ideas freely — quality comes later.' },
        { title: 'Expand one promising paragraph or outline 3 key points', detail: 'Stop while you still know what the next sentence could be.' },
        { title: 'Polish one short piece and save your favorite line', detail: 'Feel the satisfaction of completing a clean loop.' },
      ],
    },
    learning: {
      purpose: `Grow real skill and curiosity in "${title}" one steady session at a time.`,
      rootPractice: `15 minutes of hands-on practice with ${title}`,
      twoMinuteStep: 'Open your notes or practice material and review or try one tiny example',
      branchTitle: 'Active Practice Loop',
      theme: 'Craft',
      rationale: 'Short, active reps build far more confidence than long passive sessions.',
      steps: [
        { title: `Pick one small concept in ${title} and try a 10-min hands-on rep`, detail: 'Keep scope tiny so you finish with clarity.' },
        { title: 'Repeat what felt tricky and jot down one takeaway in your own words', detail: 'Active recall locks in progress quickly.' },
        { title: `Apply what you practiced in a mini 15-min ${title} exercise`, detail: 'Turn passive knowledge into real fluency.' },
      ],
    },
    mindfulness: {
      purpose: `Create steadier calm and recharge through "${title}".`,
      rootPractice: `10 minutes of unhurried ${title}`,
      twoMinuteStep: 'Sit quietly, drop your shoulders, and take 5 slow breaths',
      branchTitle: 'Gentle Daily Anchor',
      theme: 'Calm',
      rationale: 'Pairing a tiny reset with an existing daily cue makes calm effortless to return to.',
      steps: [
        { title: `Try a quiet 5-minute ${title} reset right after your cue`, detail: 'No striving — simply notice how you feel before and after.' },
        { title: `Extend to a comfortable 10-minute ${title} session`, detail: 'Keep your phone out of reach so the space stays yours.' },
        { title: `Check which cue time makes ${title} feel most restoring`, detail: 'Adjust the timing anytime if another window feels gentler.' },
      ],
    },
    creative: {
      purpose: `Keep creative joy alive through steady "${title}".`,
      rootPractice: `15 minutes of playful work on ${title}`,
      twoMinuteStep: 'Set out your tools and make one tiny 2-minute mark or sketch',
      branchTitle: 'Playful First Reps',
      theme: 'Exploration',
      rationale: 'Small, low-stakes sessions invite curiosity and keep perfectionism out of the way.',
      steps: [
        { title: `Prep a tiny workspace and spend 10 minutes experimenting with ${title}`, detail: 'Aim for curiosity, not a finished masterpiece.' },
        { title: 'Follow one detail from your last session that sparked interest', detail: 'Let momentum pull you forward naturally.' },
        { title: `Finish one small piece or study for ${title}`, detail: 'Celebrate completing a real creative cycle.' },
      ],
    },
    finance: {
      purpose: `Keep life feeling lighter and clearer with steady "${title}".`,
      rootPractice: `10-minute focused check-in on ${title}`,
      twoMinuteStep: 'Open your tracker or spot and handle one single tiny item for 2 minutes',
      branchTitle: 'Calm Upkeep',
      theme: 'Clarity',
      rationale: 'Light, predictable check-ins prevent overwhelm and keep everything effortless.',
      steps: [
        { title: `Do a quick 10-minute baseline sweep for ${title}`, detail: 'Just look clearly and pick the single easiest win.' },
        { title: 'Tidy one small recurring snag that slows you down', detail: 'Remove friction for future sessions.' },
        { title: `Run a crisp 10-minute ${title} review and note what feels lighter`, detail: 'Lock in a simple routine you actually want to keep.' },
      ],
    },
    general: {
      purpose: `Make steady, meaningful progress on "${title}" without burnout.`,
      rootPractice: `15 minutes of focused progress on ${title}`,
      twoMinuteStep: `Open what you need for ${title} and complete the first 2-minute action`,
      branchTitle: 'Steady First Steps',
      theme: 'Foundation',
      rationale: 'Start with small, clear actions so momentum compounds naturally.',
      steps: [
        { title: `Spend 10 focused minutes on the simplest first piece of ${title}`, detail: 'Keep the bar inviting so starting feels light.' },
        { title: `Build on your first session with a 15-minute ${title} rep`, detail: 'Notice what felt smooth and what got in the way.' },
        { title: `Complete a clear mini-milestone in ${title}`, detail: 'Pause and reflect on what direction feels energizing next.' },
      ],
    },
  };

  const t = templates[kind];
  const learnedFact = params.history.length > 0
    ? `Started "${title}" aiming for ${cadence === 'daily' ? 'a light daily rhythm' : cadence === 'three_per_week' ? 'a sustainable 3x/week pace' : 'a dedicated weekly anchor'}`
    : undefined;

  return {
    title,
    purpose: t.purpose,
    category,
    cadence,
    rootPractice: t.rootPractice,
    twoMinuteStep: t.twoMinuteStep,
    implementationIntention: cue,
    starterBranch: {
      branchTitle: t.branchTitle,
      theme: t.theme,
      rationale: t.rationale,
      steps: t.steps,
    },
    ...(learnedFact ? { learnedInsight: { fact: learnedFact, category: 'rhythm' } } : {}),
  };
}

export function localPlanAdaptation(params: {
  goal: Goal;
  currentStepTitle: string;
  feedbackText: string;
  contextHint?: 'general_daily_feedback' | 'obstacle_playbook';
}): PlanAdaptationResponse {
  const text = params.feedbackText.trim();
  const lower = text.toLowerCase();

  if (
    params.contextHint === 'obstacle_playbook' ||
    /(interrupt|distract|forget|late|stuck|rain|travel|meetings|kids|blocker|hurdle|skip)/.test(lower)
  ) {
    return {
      inferredReaction: 'obstacle',
      reply: `Added a simple If → Then backup plan for "${params.goal.title}" so that hurdle won’t derail your rhythm.`,
      adjustmentType: 'add_obstacle',
      newObstacle: {
        trigger: text.length > 90 ? `${text.slice(0, 87)}...` : text,
        fallback: `Drop to the 2-minute floor: ${params.goal.twoMinuteStep}`,
      },
      learnedInsight: {
        fact: `Watches out for "${text.slice(0, 75)}" on ${params.goal.title}`,
        category: 'friction',
      },
    };
  }

  if (/(morning|evening|night|afternoon|lunch|after work|weekend|commute|desk|home|time|schedule|when|where)/.test(lower)) {
    const updatedCue = inferCue(text);
    return {
      inferredReaction: 'no_fit',
      reply: `Shifted your cue for "${params.goal.title}" to match the window that actually fits your day.`,
      adjustmentType: 'shift_cue',
      updatedCue,
      learnedInsight: {
        fact: `Fits "${params.goal.title}" better around ${updatedCue.when.toLowerCase()}`,
        category: 'rhythm',
      },
    };
  }

  if (/(heavy|hard|too much|long|overwhelm|smaller|lighter|easier|tired|drain|boring|dread|friction)/.test(lower)) {
    return {
      inferredReaction: 'heavy',
      reply: `Trimmed the current step on "${params.goal.title}" down to a lighter, half-sized rep so it feels inviting again.`,
      adjustmentType: 'replace_step',
      newStep: {
        title: `Lighter 5–8 min version: ${params.goal.twoMinuteStep}`,
        detail: `Adjusted from your note ("${text.slice(0, 80)}") — focus on ease and showing up.`,
      },
      learnedInsight: {
        fact: `Prefers lighter steps on "${params.goal.title}" when resistance builds`,
        category: 'preference',
      },
    };
  }

  if (/(easy|more|next level|ready|stretch|love|energiz|fun|grow|deeper|challenge)/.test(lower)) {
    return {
      inferredReaction: 'enjoyed',
      reply: `You’re ready to build on that momentum — here’s a fresh growth branch for "${params.goal.title}".`,
      adjustmentType: 'sprout_branch',
      newBranch: {
        branchTitle: 'Next-Level Momentum',
        theme: 'Growth',
        rationale: `Built from your note ("${text.slice(0, 80)}") to channel your current energy into a clear next step.`,
        steps: [
          { title: `Add 5 extra focused minutes to ${params.goal.title}`, detail: 'Stretch gently while it still feels energizing.' },
          { title: `Try one slightly bolder variation of ${params.goal.rootPractice}`, detail: 'Keep curiosity high and notice what clicks.' },
          { title: `Complete a mini highlight session for ${params.goal.title}`, detail: 'Capture what you enjoyed so future steps build on it.' },
        ],
      },
      learnedInsight: {
        fact: `Gets energized pushing "${params.goal.title}" a bit further when momentum is high`,
        category: 'motivation',
      },
    };
  }

  return {
    inferredReaction: 'steady',
    reply: `Noted — keeping "${params.goal.title}" steady for now without over-reacting to a single day. You can always adjust again if a pattern repeats.`,
    adjustmentType: 'keep_going',
  };
}

export function localGoalRevision(params: {
  goal: Goal;
  changeRequest: string;
}): GoalRevisionResponse {
  const text = params.changeRequest.trim();
  const lower = text.toLowerCase();
  const revision: GoalRevisionResponse = {
    reply: `Prepared a clean update for "${params.goal.title}" based on what you shared.`,
  };

  if (/(weekly|once a week|1x)/.test(lower)) {
    revision.cadence = 'weekly';
  } else if (/(3x|three times|few times|less often|lighter schedule|slower)/.test(lower)) {
    revision.cadence = 'three_per_week';
  } else if (/(daily|every day)/.test(lower)) {
    revision.cadence = 'daily';
  }

  if (/(morning|evening|night|afternoon|lunch|after work|before bed|commute|home|desk)/.test(lower)) {
    revision.implementationIntention = inferCue(text);
  }

  if (/(shorter|smaller|lighter|easier|5 min|10 min|gentle|less)/.test(lower)) {
    revision.rootPractice = `Light 10-minute session: ${params.goal.title}`;
    revision.twoMinuteStep = `2-minute easy start for ${params.goal.title}`;
  }

  if (/(backup|obstacle|if|busy|travel|tired|forget)/.test(lower)) {
    revision.newObstacle = {
      trigger: text.length > 85 ? `${text.slice(0, 82)}...` : text,
      fallback: params.goal.twoMinuteStep,
    };
  }

  const hasConcreteChange = Boolean(
    revision.cadence ||
      revision.implementationIntention ||
      revision.rootPractice ||
      revision.newObstacle
  );

  if (!hasConcreteChange) {
    revision.rootPractice = `${params.goal.title} — ${text.slice(0, 72)}`;
    revision.purpose = `${params.goal.purpose} (Refined: ${text.slice(0, 80)})`;
  }

  return revision;
}

export function localBounceBack(params: {
  goal: Goal;
  missedDays: number;
  whatGotInTheWay: string;
}): BounceBackResponse {
  const text = params.whatGotInTheWay.trim();
  const lower = text.toLowerCase();

  if (/(sick|ill|recover|injury|burnout|overwhelm|break|vacation|away for weeks|season)/.test(lower)) {
    return {
      reply: `Welcome back — zero guilt at all. Pausing "${params.goal.title}" for a season protects your streak until life opens back up.`,
      reentryAction: 'pause_season',
    };
  }

  if (/(travel|busy week|hectic|one-off|deadline|visitors|crazy week|just busy)/.test(lower)) {
    return {
      reply: `Temporary busy stretches happen to everyone. Your main plan for "${params.goal.title}" stays intact — just take the easy 2-minute restart today.`,
      reentryAction: 'two_min_restart',
      newObstacle: {
        trigger: `During busy stretches (${text.slice(0, 60)})`,
        fallback: params.goal.twoMinuteStep,
      },
    };
  }

  if (/(morning|evening|night|time|schedule|work|late|clash|forget)/.test(lower)) {
    const updatedCue = inferCue(text);
    return {
      reply: `Welcome back. Moving "${params.goal.title}" to a gentler window so it stops clashing with your day.`,
      reentryAction: 'shift_cue',
      updatedCue,
      newObstacle: {
        trigger: `When timing gets tight (${text.slice(0, 60)})`,
        fallback: params.goal.twoMinuteStep,
      },
    };
  }

  if (params.goal.cadence === 'daily' && (params.missedDays >= 4 || /(too often|every day|too much|frequency)/.test(lower))) {
    return {
      reply: `Welcome back — shifting "${params.goal.title}" to 3x per week gives you steady progress with real breathing room.`,
      reentryAction: 'lower_cadence',
      newCadence: 'three_per_week',
      newObstacle: {
        trigger: `When a week gets crowded (${text.slice(0, 60)})`,
        fallback: params.goal.twoMinuteStep,
      },
    };
  }

  return {
    reply: `Glad you’re back — let’s make reentry effortless with a lighter first step for "${params.goal.title}".`,
    reentryAction: 'lighten_step',
    newStep: {
      title: `Gentle reentry: ${params.goal.twoMinuteStep}`,
      detail: 'Count showing up as a full win today so momentum restarts cleanly.',
    },
    newObstacle: {
      trigger: text.length > 85 ? `${text.slice(0, 82)}...` : text,
      fallback: params.goal.twoMinuteStep,
    },
  };
}

export function localDeepenChecklistStep(params: {
  goal: Goal;
  history: IntakeHistoryEntry[];
}): IntakeChecklistStep {
  const stepNumber = params.history.length + 1;
  if (stepNumber === 1) {
    return {
      stepNumber: 1,
      totalStepsHint: 2,
      understanding: `Checking in on how "${params.goal.title}" has actually been feeling lately.`,
      question: `What feels most true about "${params.goal.title}" right now?`,
      selectionMode: 'multi',
      items: [
        { id: 'clicking', label: 'It’s clicking — ready to deepen the craft', detail: 'Build on what already feels good' },
        { id: 'smooth', label: 'Good, but I want smoother setup and less friction', detail: 'Make showing up even lighter' },
        { id: 'repetitive', label: 'Starting to feel a little repetitive', detail: 'Introduce a fresh angle to keep curiosity alive' },
        { id: 'pivot', label: 'My interest is shifting slightly', detail: 'Evolve the goal toward what excites me now' },
      ],
      readyToDraft: false,
    };
  }

  const picked = params.history[0]?.selectedItems[0] ?? 'evolving your rhythm';
  return {
    stepNumber: 2,
    totalStepsHint: 2,
    understanding: `Noted — shaping your next paths around "${picked.toLowerCase()}".`,
    question: `Which direction sounds most inviting for "${params.goal.title}" next?`,
    selectionMode: 'single',
    items: [
      { id: 'deepen', label: 'Deepen what’s already working', detail: 'Slightly richer reps with clear milestones' },
      { id: 'lighter', label: 'Protect sustainability and ease', detail: 'Keep it effortless even on busy weeks' },
      { id: 'playful', label: 'Try a fresh, playful experiment', detail: 'Shake up the routine with a new twist' },
      { id: 'project', label: 'Work toward one small shareable outcome', detail: 'Give the next few sessions a concrete finish line' },
    ],
    readyToDraft: true,
  };
}

export function localEvolvingBranches(params: {
  goal: Goal;
  discoveryHistory?: IntakeHistoryEntry[];
  directionText?: string;
}): SuggestedBranch[] {
  const title = params.goal.title;
  const dir = params.directionText?.trim();
  const focusHint = dir ? ` (${dir.slice(0, 45)})` : '';

  return [
    {
      branchTitle: 'Deepen What Works',
      theme: 'Mastery',
      rationale: `Builds steadily on the rhythm you’ve already proven with "${title}"${focusHint}.`,
      steps: [
        { title: `Add one focused quality detail to your next ${title} session`, detail: 'Stay relaxed — upgrade depth rather than pure effort.' },
        { title: `Complete two back-to-back steady sessions of ${title}`, detail: 'Notice what makes flow arrive fastest.' },
        { title: `Capture one concrete win from your week of ${title}`, detail: 'Anchor your progress in visible improvement.' },
      ],
    },
    {
      branchTitle: 'Smoother & Lighter Flow',
      theme: 'Ease',
      rationale: `Removes small pockets of friction so "${title}" stays enjoyable even during packed weeks.`,
      steps: [
        { title: `Pre-stage everything needed for ${title} the night before`, detail: 'Make starting take under 20 seconds.' },
        { title: `Pair ${title} with a small enjoyment ritual`, detail: 'Favorite playlist, drink, or calm spot makes it pull you in.' },
        { title: `Test a crisp 10-minute high-focus version of ${title}`, detail: 'Prove that shorter sessions still deliver real progress.' },
      ],
    },
    {
      branchTitle: 'Fresh Exploration Angle',
      theme: 'Curiosity',
      rationale: `Keeps "${title}" from going stale by opening a playful new angle you haven’t tried yet.`,
      steps: [
        { title: `Try ${title} in a completely different setting or format once`, detail: 'Novelty refreshes motivation without breaking your streak.' },
        { title: `Pick one playful mini-experiment inside ${title}`, detail: 'Treat it like an experiment with zero pressure to get it right.' },
        { title: `Decide whether to keep this twist or blend it into your main routine`, detail: 'Let real experience guide your next chapter.' },
      ],
    },
  ];
}

export function localWeeklyTuneUp(params: {
  weeklyStats: {
    activeCount: number;
    targetSessions: number;
    completedSessions: number;
    enjoyedCount: number;
    twoMinSessions: number;
    obstacleOrNoFitCount: number;
  };
  goalsSnapshot: Array<{
    id: string;
    title: string;
    cadence: string;
    currentStreak: number;
    recentCheckIns: number;
    recentTwoMinCount: number;
    recentReactions: string[];
    recentNotes: string[];
    obstacleCount: number;
    branchCount: number;
  }>;
}): WeeklyTuneUpResponse {
  const { weeklyStats, goalsSnapshot } = params;

  // 1. Repeated heavy/obstacle friction on a goal without enough backups
  const frictionGoal = goalsSnapshot.find((g) => {
    const heavyOrObstacle = g.recentReactions.filter(
      (r) => r === 'heavy' || r === 'obstacle' || r === 'no_fit'
    ).length;
    return heavyOrObstacle >= 2 && g.obstacleCount < 2;
  });

  if (frictionGoal) {
    return {
      summary: `Your rhythm is active, and "${frictionGoal.title}" hit a couple of friction points this week.`,
      observation: `You logged ${weeklyStats.completedSessions} sessions overall, while "${frictionGoal.title}" felt heavy or interrupted more than once.`,
      actionType: 'add_obstacle',
      actionLabel: `Add a backup plan to "${frictionGoal.title}"`,
      actionRationale: 'A clear If → Then fallback lowers resistance on tough days without shrinking your main goal.',
      targetGoalId: frictionGoal.id,
      targetGoalTitle: frictionGoal.title,
      suggestedObstacle: {
        trigger: 'When energy dips or the day runs late',
        fallback: 'Switch cleanly to the 2-minute step and count it as a full win',
      },
    };
  }

  // 2. Daily goal repeatedly struggling across the week
  const strainedDaily = goalsSnapshot.find(
    (g) => g.cadence === 'daily' && g.recentCheckIns <= 2 && weeklyStats.completedSessions >= 3
  );
  if (strainedDaily) {
    return {
      summary: `Solid effort this week — easing "${strainedDaily.title}" to 3x/week could make it stick effortlessly.`,
      observation: `"${strainedDaily.title}" only found space ${strainedDaily.recentCheckIns} time(s) over the past 7 days despite daily scheduling.`,
      actionType: 'lower_cadence',
      actionLabel: `Shift "${strainedDaily.title}" to 3x / week`,
      actionRationale: 'Matching your schedule to real life builds steadier streaks than forcing a daily target.',
      targetGoalId: strainedDaily.id,
      targetGoalTitle: strainedDaily.title,
      newCadence: 'three_per_week',
    };
  }

  // 3. Goal with strong energizing/steady momentum ready to evolve
  const thrivingGoal = goalsSnapshot.find(
    (g) =>
      g.recentCheckIns >= 3 &&
      g.recentReactions.filter((r) => r === 'enjoyed' || r === 'steady').length >= 3
  );
  if (thrivingGoal) {
    return {
      summary: `Great momentum this week — "${thrivingGoal.title}" is ready for a fresh next path.`,
      observation: `You logged ${weeklyStats.completedSessions} sessions across ${weeklyStats.activeCount} active goal(s), with "${thrivingGoal.title}" feeling steady and energizing.`,
      actionType: 'evolve_branch',
      actionLabel: `Grow next path for "${thrivingGoal.title}"`,
      actionRationale: 'When a habit feels comfortable, introducing one fresh branch keeps curiosity high.',
      targetGoalId: thrivingGoal.id,
      targetGoalTitle: thrivingGoal.title,
    };
  }

  return {
    summary: 'Your pace looks balanced — stay steady this week and let your rhythm settle.',
    observation:
      weeklyStats.completedSessions > 0
        ? `You completed ${weeklyStats.completedSessions} session(s) over the past 7 days${weeklyStats.twoMinSessions > 0 ? `, including ${weeklyStats.twoMinSessions} smart 2-minute wins` : ''}. No major changes needed right now.`
        : 'You’re still building early signal — log a few light check-ins this week before tuning your plans.',
    actionType: 'stay_steady',
    actionLabel: 'Keep Current Rhythm',
    actionRationale: 'Protecting a calm, predictable baseline avoids over-tuning before clear patterns appear.',
  };
}
