import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const WORKSPACE_FILE = path.resolve(DATA_DIR, 'workspace.json');

const app = express();
app.use(express.json({ limit: '2mb' }));

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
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

const GUIDANCE_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

async function withGeminiRetry<T>(fn: (model: string) => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (const model of GUIDANCE_MODELS) {
    for (let attempt = 0; attempt <= 1; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        lastError = err;
        const raw = err instanceof Error ? err.message : String(err);
        const isQuotaOrRateLimit = raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429');
        const isTransient = raw.includes('UNAVAILABLE') || raw.includes('503');

        if (isQuotaOrRateLimit) {
          break;
        }
        if (isTransient && attempt < 1) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        if (isTransient) {
          break;
        }
        throw err;
      }
    }
  }

  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 400, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Your Gemini API key could not be verified. Please check or select a valid key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Your Free Tier Gemini API quota has been reached. To increase your quota, open Settings > Secrets and select a billing-enabled API key, or try again later.',
    };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503')) {
    return {
      status: 503,
      message: 'The guidance model is temporarily busy. Please try again in a few seconds.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to generate guidance right now. Please try again.',
  };
}

interface IntakeHistoryPayload {
  question?: string;
  selectedItems?: string[];
  customNote?: string;
}

interface MemoryInsightPayload {
  id?: string;
  fact?: string;
  category?: string;
  learnedAt?: string;
  lastConfirmedAt?: string;
  evidenceCount?: number;
}

function formatIntakeHistory(history: unknown): string {
  if (!Array.isArray(history) || history.length === 0) {
    return 'None yet (this is Step 1).';
  }
  return history
    .map((entry: IntakeHistoryPayload, idx: number) => {
      const checked =
        Array.isArray(entry.selectedItems) && entry.selectedItems.length > 0
          ? entry.selectedItems.map((item) => `[x] ${item}`).join(', ')
          : '(none checked)';
      const note =
        typeof entry.customNote === 'string' && entry.customNote.trim()
          ? `\n  Their own note: "${entry.customNote.trim()}"`
          : '';
      return `Step ${idx + 1} — "${entry.question ?? ''}"\n  Selected: ${checked}${note}`;
    })
    .join('\n');
}

function describeMemoryWeight(m: MemoryInsightPayload): string {
  const ref = m.lastConfirmedAt || m.learnedAt;
  let ageDays = 0;
  if (ref) {
    const parsed = new Date(ref.length === 10 ? `${ref}T12:00:00` : ref).getTime();
    if (!Number.isNaN(parsed)) {
      ageDays = Math.max(0, Math.round((Date.now() - parsed) / (1000 * 60 * 60 * 24)));
    }
  }
  const count = typeof m.evidenceCount === 'number' && m.evidenceCount > 0 ? m.evidenceCount : 1;
  if (ageDays >= 21) return `Older note (${ageDays}d old) — verify before assuming`;
  if (count >= 3) return `Steady pattern (seen ${count}x)`;
  if (count === 2) return `Showing up (seen 2x)`;
  return `Noticed once — hold lightly, do NOT treat as a fixed trait`;
}

function formatPersonalMemory(personalMemory: unknown): string {
  if (!Array.isArray(personalMemory) || personalMemory.length === 0) {
    return 'None learned yet — stay curious and avoid assumptions.';
  }
  const lines = personalMemory
    .slice(0, 12)
    .filter((m: MemoryInsightPayload) => typeof m?.fact === 'string' && m.fact.trim().length > 0)
    .map((m: MemoryInsightPayload) => {
      const idPart = m.id ? `[id=${m.id}] ` : '';
      return `- ${idPart}(${m.category || 'preference'} | ${describeMemoryWeight(m)}) ${m.fact!.trim()}`;
    });
  return lines.length > 0 ? lines.join('\n') : 'None learned yet — stay curious and avoid assumptions.';
}

function formatBehavioralBrief(brief: unknown): string {
  if (typeof brief === 'string' && brief.trim()) {
    return brief.trim();
  }
  return 'EARLY EXPLORATION: Still learning this person. Hold hunches lightly and leave room for variety.';
}

const ANTI_OVERFIT_PRINCIPLES = `DYNAMIC HUMAN & ANTI-OVERFITTING PRINCIPLES:
- Humans are dynamic, not static profiles. Energy, taste, and life circumstances shift.
- Treat "Noticed once" memories as soft, tentative hunches—never rigid rules.
- Treat "Older note" memories as potentially outdated—stay open if the user behaves differently now.
- Only treat "Steady pattern (seen 3x+)" memories as strong signals, and even then leave room for the user to surprise you or try something new.
- Never extrapolate a single tired/busy day into a permanent trait or over-shrink someone's ambitions from one rough session.
- If the user's current words clearly contradict an older memory (e.g., they used to prefer evenings and now love mornings), include "supersedesMemoryId" with that memory's exact id in "learnedInsight" so Canopy gracefully updates its understanding.`;

const LEARNED_INSIGHT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    fact: { type: Type.STRING },
    category: {
      type: Type.STRING,
      enum: ['rhythm', 'preference', 'friction', 'motivation'],
    },
    supersedesMemoryId: { type: Type.STRING },
  },
  required: ['fact', 'category'],
};

const ADAPTATION_PROPERTIES = {
  inferredReaction: {
    type: Type.STRING,
    enum: ['enjoyed', 'steady', 'heavy', 'two_min', 'no_fit', 'obstacle'],
  },
  reply: { type: Type.STRING },
  adjustmentType: {
    type: Type.STRING,
    enum: ['replace_step', 'sprout_branch', 'shift_cue', 'add_obstacle', 'keep_going'],
  },
  newStep: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      detail: { type: Type.STRING },
    },
    required: ['title', 'detail'],
  },
  updatedCue: {
    type: Type.OBJECT,
    properties: {
      when: { type: Type.STRING },
      where: { type: Type.STRING },
      cue: { type: Type.STRING },
    },
    required: ['when', 'where', 'cue'],
  },
  newBranch: {
    type: Type.OBJECT,
    properties: {
      branchTitle: { type: Type.STRING },
      theme: { type: Type.STRING },
      rationale: { type: Type.STRING },
      steps: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            detail: { type: Type.STRING },
          },
          required: ['title', 'detail'],
        },
      },
    },
    required: ['branchTitle', 'theme', 'rationale', 'steps'],
  },
  newObstacle: {
    type: Type.OBJECT,
    properties: {
      trigger: { type: Type.STRING },
      fallback: { type: Type.STRING },
    },
    required: ['trigger', 'fallback'],
  },
  learnedInsight: LEARNED_INSIGHT_SCHEMA,
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/workspace', (_req, res) => {
  try {
    if (!fs.existsSync(WORKSPACE_FILE)) {
      res.json({ workspace: null });
      return;
    }
    const raw = fs.readFileSync(WORKSPACE_FILE, 'utf-8');
    res.json({ workspace: JSON.parse(raw) });
  } catch (err) {
    console.error('Failed to read workspace:', err);
    res.status(500).json({ error: 'Failed to load workspace data.' });
  }
});

app.put('/api/workspace', (req, res) => {
  try {
    const workspace = req.body?.workspace;
    if (!workspace || !Array.isArray(workspace.goals)) {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(WORKSPACE_FILE, JSON.stringify(workspace, null, 2), 'utf-8');
    res.json({ ok: true });
  } catch (err) {
    console.error('Failed to save workspace:', err);
    res.status(500).json({ error: 'Failed to persist workspace data.' });
  }
});

// 0. Ephemeral Whole-Day Pulse (adapts TODAY immediately without overfitting long-term plans)
app.post('/api/guidance/day-pulse', async (req, res) => {
  try {
    const { message, goals, personalMemory, behavioralBrief, currentHour } = req.body ?? {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Tell Canopy how today feels first.' });
      return;
    }

    const activeGoals = Array.isArray(goals)
      ? goals.filter(
          (g: { status?: string }) => g.status !== 'paused' && g.status !== 'completed'
        )
      : [];

    const goalsList =
      activeGoals.length > 0
        ? activeGoals
            .map(
              (g: {
                id: string;
                title: string;
                cadence: string;
                rootPractice: string;
                twoMinuteStep: string;
                implementationIntention?: { cue?: string; when?: string };
                doneToday?: boolean;
              }) =>
                `- [id=${g.id}] "${g.title}" (${g.cadence}, doneToday=${Boolean(g.doneToday)}): step="${g.rootPractice}", 2min="${g.twoMinuteStep}", cue="${g.implementationIntention?.cue ?? ''} @ ${g.implementationIntention?.when ?? ''}"`
            )
            .join('\n')
        : 'No active goals yet.';

    const ai = getAiClient();
    const prompt = `A person opened Canopy (local hour: ${typeof currentHour === 'number' ? currentHour : 12}:00) and wrote freely about how today feels:
"${message.trim()}"

Their active goals:
${goalsList}

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

${ANTI_OVERFIT_PRINCIPLES}

Your job for TODAY'S PULSE:
1. Classify "mode" for TODAY ONLY:
   - "light": tired, overwhelmed, sick, traveling, back-to-back day, low mood -> keep today ultra-gentle (emphasize 2-minute steps or rest).
   - "stretch": energized, curious, inspired, extra time today -> invite momentum and curiosity.
   - "normal": balanced or neutral update.
2. Pick optional "focusGoalId" (an exact id from their active goals that is NOT doneToday) and 1 short sentence "focusReason" explaining why it's the easiest or best next step right now (based on time of day + their note). Omit if all done or rest is best.
3. Set "keepTemporary": true in almost all cases! Only include "proposedGoalChange" if the user EXPLICITLY asked to permanently change a specific goal's plan/timing/step (never mutate permanent plans just because they're having one tired day!).
4. Only include "learnedInsight" if they shared a genuinely durable cross-day preference or life change (NOT a one-day mood or temporary busy afternoon!).
5. Keep "reply" to 1-2 warm, human, grounded sentences acknowledging today and clarifying that their long-term plan stays intact unless they want it changed.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a calm, perceptive companion who adapts instantly to someone’s energy today without overreacting or locking them into permanent changes from a single day.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              mode: { type: Type.STRING, enum: ['light', 'normal', 'stretch'] },
              focusGoalId: { type: Type.STRING },
              focusReason: { type: Type.STRING },
              keepTemporary: { type: Type.BOOLEAN },
              proposedGoalChange: {
                type: Type.OBJECT,
                properties: {
                  goalId: { type: Type.STRING },
                  adaptation: {
                    type: Type.OBJECT,
                    properties: ADAPTATION_PROPERTIES,
                    required: ['inferredReaction', 'reply', 'adjustmentType'],
                  },
                },
                required: ['goalId', 'adaptation'],
              },
              learnedInsight: LEARNED_INSIGHT_SCHEMA,
            },
            required: ['reply', 'mode', 'keepTemporary'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ pulse: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/day-pulse:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 1. Sequential Evolving Checklist Intake (Step 1 -> Step 2 -> Step 3, anchored to exact goal + history + calibrated memory)
app.post('/api/guidance/intake-step', async (req, res) => {
  try {
    const { goalWish, history, personalMemory, behavioralBrief } = req.body ?? {};
    if (!goalWish || typeof goalWish !== 'string' || !goalWish.trim()) {
      res.status(400).json({ error: 'Write what you want to work toward first.' });
      return;
    }

    const safeHistory: IntakeHistoryPayload[] = Array.isArray(history) ? history.slice(0, 4) : [];
    const stepNumber = safeHistory.length + 1;
    const totalStepsHint = 2;
    const historySummary = formatIntakeHistory(safeHistory);
    const memorySummary = formatPersonalMemory(personalMemory);

    const stepFocusGuidance =
      stepNumber === 1
        ? `STEP 1 FOCUS: Understand the user's exact starting reality and what their specific goal ("${goalWish.trim()}") actually looks like in their real life right now. Every checklist item must be unmistakably about "${goalWish.trim()}" — concrete, domain-specific situations, motivations, or starting points for THIS exact goal.`
        : `STEP 2 FOCUS (Final calibration): Directly branch off and zoom into what they just picked/wrote in Step 1! Reference their Step 1 choice in "understanding" and craft one sharp checklist pinning down the practical rhythm, comfort zone, or first concrete angle that will make their starting plan click immediately. Do NOT repeat anything already asked. Set "readyToDraft" to true.`;

    const ai = getAiClient();
    const prompt = `A person wrote in their own words what they want:
"${goalWish.trim()}"

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence — do not treat tentative notes as hard rules):
${memorySummary}

Previous checklist answers for THIS goal so far:
${historySummary}

${ANTI_OVERFIT_PRINCIPLES}

You are generating Step ${stepNumber} of ${totalStepsHint} in a crisp, 2-step evolving diagnostic checklist so Canopy understands them quickly before drafting a custom plan.

${stepFocusGuidance}

STRICT QUALITY RULES:
1. LASER RELEVANCE: Every single word of "question" and every single option in "items" MUST directly relate to "${goalWish.trim()}" AND what they previously checked/wrote. NEVER ask generic productivity/habit clichés.
2. EVOLUTION: If Step > 1, "understanding" MUST explicitly reflect what you just learned from their previous selection(s)/note in 1 crisp sentence (max 22 words), and the new checklist MUST logically narrow down from that specific answer.
3. ROOM TO SURPRISE YOU: Even when you have steady memory patterns, include at least 1 checklist item that explores a fresh angle or contrast so the user never feels boxed into their past habits.
4. CHECKLIST ITEMS: Provide 4 or 5 concrete, relatable checklist items with { id, label (4-11 words), detail (6-14 words) }.
5. "selectionMode": Use "multi" when multiple realities/preferences can apply together, or "single" when choosing one clear direction/starting point.
6. "readyToDraft": true if stepNumber >= 2, else false.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a remarkably perceptive personal coach who understands people through tight, evolving, domain-specific checklists while respecting that humans change and never boxing them in.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              understanding: { type: Type.STRING },
              question: { type: Type.STRING },
              selectionMode: { type: Type.STRING, enum: ['multi', 'single'] },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['id', 'label', 'detail'],
                },
              },
              readyToDraft: { type: Type.BOOLEAN },
            },
            required: ['understanding', 'question', 'selectionMode', 'items', 'readyToDraft'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const items = Array.isArray(parsed.items) ? parsed.items.slice(0, 5) : [];
    res.json({
      step: {
        stepNumber,
        totalStepsHint,
        understanding: parsed.understanding || '',
        question: parsed.question || '',
        selectionMode: parsed.selectionMode === 'single' ? 'single' : 'multi',
        items,
        readyToDraft: stepNumber >= totalStepsHint ? true : Boolean(parsed.readyToDraft),
      },
    });
  } catch (err) {
    console.error('Error in /api/guidance/intake-step:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 2. Draft Personalized Plan from Free-Text Wish + Evolving Checklist History + Calibrated Memory
app.post('/api/guidance/architect', async (req, res) => {
  try {
    const { goalWish, history, answers, personalMemory, behavioralBrief } = req.body ?? {};
    if (!goalWish || typeof goalWish !== 'string' || !goalWish.trim()) {
      res.status(400).json({ error: 'Please write what you want to work toward.' });
      return;
    }

    const ai = getAiClient();
    const answersText =
      Array.isArray(history) && history.length > 0
        ? formatIntakeHistory(history)
        : Array.isArray(answers)
          ? answers
              .map(
                (a: { question?: string; answer?: string }) =>
                  `- Q: ${a.question ?? ''}\n  A: ${a.answer ?? ''}`
              )
              .join('\n')
          : 'None provided';

    const prompt = `Draft a tailored, flexible starting plan from this person's exact words and evolving checklist selections.

What they wrote: "${goalWish.trim()}"
Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

What they checked & shared across the diagnostic checklist:
${answersText}

${ANTI_OVERFIT_PRINCIPLES}

Every part of this plan MUST reflect their specific goal AND their checked items/notes—never output generic filler. Keep the starting plan inviting and easy to bend as they discover what actually clicks.

Return JSON:
1. "title": Clear, grounded goal title (3-6 words) reflecting their actual aim.
2. "purpose": 1 authentic sentence capturing why this matters to them based on what they checked.
3. "category": 1-3 word life area.
4. "cadence": "daily" | "three_per_week" | "weekly" (fit realistically to their life and checklist answers).
5. "rootPractice": Smallest repeatable action that feels natural and directly tied to their checked context.
6. "twoMinuteStep": Ultra-tiny 2-minute version for low-energy days.
7. "implementationIntention": { "when", "where", "cue" } anchored to a real moment matching their answers.
8. "starterBranch": {
     "branchTitle": 2-4 word starting path name,
     "theme": 1-2 word focus,
     "rationale": 1 sentence connecting this starting branch directly to their checklist selections,
     "steps": 2 or 3 small sequential { "title", "detail" } steps to begin with.
   }
9. Optional "learnedInsight": Only if they revealed a genuinely durable personal preference/rhythm/friction useful across future goals (under 18 words). Include "supersedesMemoryId" if it clearly updates an older memory.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a behavioral design mentor. Turn any unscripted human goal—conventional or wildly unique—into a warm, concrete, flexible starting plan that evolves with the person.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              purpose: { type: Type.STRING },
              category: { type: Type.STRING },
              cadence: { type: Type.STRING, enum: ['daily', 'three_per_week', 'weekly'] },
              rootPractice: { type: Type.STRING },
              twoMinuteStep: { type: Type.STRING },
              implementationIntention: {
                type: Type.OBJECT,
                properties: {
                  when: { type: Type.STRING },
                  where: { type: Type.STRING },
                  cue: { type: Type.STRING },
                },
                required: ['when', 'where', 'cue'],
              },
              starterBranch: {
                type: Type.OBJECT,
                properties: {
                  branchTitle: { type: Type.STRING },
                  theme: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['title', 'detail'],
                    },
                  },
                },
                required: ['branchTitle', 'theme', 'rationale', 'steps'],
              },
              learnedInsight: LEARNED_INSIGHT_SCHEMA,
            },
            required: [
              'title',
              'purpose',
              'category',
              'cadence',
              'rootPractice',
              'twoMinuteStep',
              'implementationIntention',
              'starterBranch',
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ blueprint: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/architect:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 3. Real-Time Plan Evolution from Pure Free-Text (calibrated anti-overfitting + Before/After preview)
app.post('/api/guidance/adapt', async (req, res) => {
  try {
    const { goal, currentStepTitle, feedbackText, contextHint, personalMemory, behavioralBrief } =
      req.body ?? {};
    if (!goal || !goal.title || !feedbackText || typeof feedbackText !== 'string' || !feedbackText.trim()) {
      res.status(400).json({ error: 'Write what happened or what you want adjusted.' });
      return;
    }

    const recentGoalHistory = (goal.checkIns ?? [])
      .slice(-6)
      .map(
        (c: { date: string; reaction: string; timeOfDay?: string; note?: string }) =>
          `${c.date}${c.timeOfDay ? ` (${c.timeOfDay})` : ''}: ${c.reaction}${c.note ? ` ("${c.note}")` : ''}`
      )
      .join('\n');

    const ai = getAiClient();
    const prompt = `A person working on their goal just wrote this free-text message to Canopy:
"${feedbackText.trim()}"

Context Hint: ${contextHint || 'general_daily_feedback'}
Goal: "${goal.title}" (${goal.category}, ${goal.cadence})
Root Practice: ${goal.rootPractice}
Current Cue: ${goal.implementationIntention?.cue} · ${goal.implementationIntention?.when} · ${goal.implementationIntention?.where}
Current Active Step: "${currentStepTitle || goal.rootPractice}"

Recent sessions for this goal:
${recentGoalHistory || 'Just getting started.'}

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

Existing Backup Plans:
${(goal.obstacles ?? []).map((o: { trigger: string; fallback: string }) => `- If ${o.trigger} -> Then ${o.fallback}`).join('\n') || 'None yet'}

${ANTI_OVERFIT_PRINCIPLES}

Your job:
1. Infer "inferredReaction" from their message:
   - "no_fit": if they said no, disliked the step, found it awkward/boring/wrong fit, or rejected the timing/approach.
   - "heavy": if they did it or tried it but it felt draining or heavy today (distinguish a one-off rough day from a repeated pattern in recent sessions!).
   - "obstacle": if they ran into a real-life blocker, interruption, anxiety, or asked for a backup plan (or if Context Hint is "obstacle_playbook").
   - "enjoyed": if they loved it, felt momentum, or want more/deeper challenge along what worked.
   - "steady": neutral update or minor tweak.
2. Propose one crisp, proportional plan evolution (the user will review a Before -> After preview before applying):
   - PROPORTIONALITY RULE: If this looks like a one-off tired day and recent sessions were mostly steady/enjoyed, prefer a light backup plan ("add_obstacle") or "keep_going" rather than tearing up their whole routine! If friction is recurring OR they explicitly asked to change the step/cue, make the clean swap ("replace_step", "shift_cue", or "sprout_branch").
   - For "obstacle" (or "obstacle_playbook"): Always craft a sharp, realistic "newObstacle" { trigger, fallback } tailored to their words.
   - For "enjoyed": Acknowledge warmly in 1 sentence and either "sprout_branch" with a fresh 2-step "newBranch", or "replace_step" with a richer next step, or "keep_going".
3. Optional "learnedInsight": ONLY if their message reveals a durable cross-goal pattern (not a one-day mood). Include "supersedesMemoryId" if their new preference replaces an outdated memory.

Keep "reply" to 1-2 warm, direct, human sentences explaining what this proposed change does (and why it's light or bold).`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You adapt personal plans proportionally from unscripted user messages. Adapt smoothly as patterns repeat, never overreact to a single off day, and never scold.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: ADAPTATION_PROPERTIES,
            required: ['inferredReaction', 'reply', 'adjustmentType'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ adaptation: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/adapt:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 4. Plain-Word Goal Revision (previewed Before/After + calibrated memory)
app.post('/api/guidance/revise', async (req, res) => {
  try {
    const { goal, changeRequest, personalMemory, behavioralBrief } = req.body ?? {};
    if (!goal || !goal.title || !changeRequest || typeof changeRequest !== 'string' || !changeRequest.trim()) {
      res.status(400).json({ error: 'Tell Canopy what you want to change about this goal.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `A person wants to revise their existing goal/plan using plain words instead of editing form fields.

Current Goal:
- Title: ${goal.title}
- Purpose: ${goal.purpose}
- Category: ${goal.category}
- Cadence: ${goal.cadence}
- Root Practice: ${goal.rootPractice}
- 2-Minute Step: ${goal.twoMinuteStep}
- Cue: ${goal.implementationIntention?.cue} · ${goal.implementationIntention?.when} · ${goal.implementationIntention?.where}
- Branches: ${(goal.branches ?? []).map((b: { title: string }) => b.title).join(', ') || 'None'}

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

${ANTI_OVERFIT_PRINCIPLES}

What they asked to change:
"${changeRequest.trim()}"

Return JSON containing ONLY the fields that genuinely need to change (plus a required "reply" of 1-2 concise sentences summarizing the proposed revision):
- "reply": 1-2 calm sentences explaining what will change.
- Optional: "title", "purpose", "category", "cadence" ("daily" | "three_per_week" | "weekly"), "rootPractice", "twoMinuteStep", "implementationIntention" ({ when, where, cue }), "newBranch", "newObstacle", and optional "learnedInsight" ({ fact, category, supersedesMemoryId? }) only if they expressed a durable shift.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a thoughtful goal architect updating an existing plan from natural human instructions. Only alter the aspects implied by the user’s words and keep everything coherent.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              title: { type: Type.STRING },
              purpose: { type: Type.STRING },
              category: { type: Type.STRING },
              cadence: { type: Type.STRING, enum: ['daily', 'three_per_week', 'weekly'] },
              rootPractice: { type: Type.STRING },
              twoMinuteStep: { type: Type.STRING },
              implementationIntention: {
                type: Type.OBJECT,
                properties: {
                  when: { type: Type.STRING },
                  where: { type: Type.STRING },
                  cue: { type: Type.STRING },
                },
                required: ['when', 'where', 'cue'],
              },
              newBranch: {
                type: Type.OBJECT,
                properties: {
                  branchTitle: { type: Type.STRING },
                  theme: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ['title', 'detail'],
                    },
                  },
                },
                required: ['branchTitle', 'theme', 'rationale', 'steps'],
              },
              newObstacle: {
                type: Type.OBJECT,
                properties: {
                  trigger: { type: Type.STRING },
                  fallback: { type: Type.STRING },
                },
                required: ['trigger', 'fallback'],
              },
              learnedInsight: LEARNED_INSIGHT_SCHEMA,
            },
            required: ['reply'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ revision: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/revise:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 4b. Gentle Bounce-Back Recovery after Missed Days
app.post('/api/guidance/bounce-back', async (req, res) => {
  try {
    const { goal, missedDays, whatGotInTheWay, personalMemory, behavioralBrief } = req.body ?? {};
    if (!goal || !goal.title || !whatGotInTheWay || typeof whatGotInTheWay !== 'string' || !whatGotInTheWay.trim()) {
      res.status(400).json({ error: 'Share a quick note about what got in the way.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `A person hasn't checked in on "${goal.title}" (${goal.cadence}) for ${missedDays || 'a few'} days. They are returning now and wrote:
"${whatGotInTheWay.trim()}"

Goal details:
- Root Practice: ${goal.rootPractice}
- 2-Minute Step: ${goal.twoMinuteStep}
- Current Cue: ${goal.implementationIntention?.cue} · ${goal.implementationIntention?.when} · ${goal.implementationIntention?.where}

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

${ANTI_OVERFIT_PRINCIPLES}

Design a warm, guilt-free bounce-back adjustment that lowers reentry friction immediately without over-correcting if the gap was just a temporary life event (like travel or a busy week):
- Choose "reentryAction":
  - "pause_season": ONLY if they say they're sick, traveling, overwhelmed for a season, or need a break right now.
  - "lower_cadence": ONLY if the schedule frequency itself feels genuinely unsustainable long-term (include "newCadence").
  - "shift_cue": if the current time/place keeps clashing with real life (include "updatedCue").
  - "lighten_step": replace the current active step with a lighter, inviting reentry step (include "newStep").
  - "two_min_restart": if it was just a temporary busy stretch, keep their main plan intact and invite a simple 2-minute restart today.
- Whenever a recurring blocker was mentioned, also include "newObstacle" ({ trigger, fallback }) so next time has a built-in backup plan.
- Optional "learnedInsight": ONLY if they revealed a durable recurring pattern (not a one-off trip or cold). Include "supersedesMemoryId" if it updates an outdated assumption.
- Keep "reply" to 1-2 calm, warm, zero-guilt sentences welcoming them back and explaining the gentle reset.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a compassionate behavioral mentor who treats missed days as useful signal, never failure—and knows the difference between a temporary busy week and a deeper mismatch.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              reentryAction: {
                type: Type.STRING,
                enum: ['lighten_step', 'shift_cue', 'lower_cadence', 'pause_season', 'two_min_restart'],
              },
              newStep: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                },
                required: ['title', 'detail'],
              },
              updatedCue: {
                type: Type.OBJECT,
                properties: {
                  when: { type: Type.STRING },
                  where: { type: Type.STRING },
                  cue: { type: Type.STRING },
                },
                required: ['when', 'where', 'cue'],
              },
              newCadence: { type: Type.STRING, enum: ['daily', 'three_per_week', 'weekly'] },
              newObstacle: {
                type: Type.OBJECT,
                properties: {
                  trigger: { type: Type.STRING },
                  fallback: { type: Type.STRING },
                },
                required: ['trigger', 'fallback'],
              },
              learnedInsight: LEARNED_INSIGHT_SCHEMA,
            },
            required: ['reply', 'reentryAction'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ bounceBack: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/bounce-back:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 5. Occasional 2-Step Evolving Checklist Check-In
app.post('/api/guidance/deepen-step', async (req, res) => {
  try {
    const { goal, history, personalMemory, behavioralBrief } = req.body ?? {};
    if (!goal || !goal.title) {
      res.status(400).json({ error: 'Goal details are required.' });
      return;
    }

    const safeHistory: IntakeHistoryPayload[] = Array.isArray(history) ? history.slice(0, 4) : [];
    const stepNumber = safeHistory.length + 1;
    const totalStepsHint = 2;

    const ai = getAiClient();
    const recentHistory = (goal.checkIns ?? [])
      .slice(-8)
      .map(
        (c: { date: string; reaction: string; timeOfDay?: string; note?: string }) =>
          `${c.date}${c.timeOfDay ? ` (${c.timeOfDay})` : ''}: ${c.reaction}${c.note ? ` ("${c.note}")` : ''}`
      )
      .join('\n');

    const prompt = `This person has been working on "${goal.title}" (${goal.category}).
Once in a while, Canopy runs a quick 2-step evolving checklist to understand how the goal actually feels right now and steer their next branch.

Goal Purpose: ${goal.purpose || 'Personal growth'}
Root Practice: ${goal.rootPractice}
Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

Recent Sessions & Notes:
${recentHistory || 'Just getting started'}

Existing Branches:
${(goal.branches ?? []).map((b: { title: string }) => `- ${b.title}`).join('\n') || 'None'}

Previous check-in checklist selections:
${formatIntakeHistory(safeHistory)}

${ANTI_OVERFIT_PRINCIPLES}

You are generating Step ${stepNumber} of ${totalStepsHint}:
${
  stepNumber === 1
    ? `STEP 1: Ask what actually feels true right now about "${goal.title}" based on their recent sessions/notes (what's energizing, what's feeling repetitive or heavy, or if their interest is shifting). Include at least 1 fresh option that lets them pivot direction. Provide 4-5 concrete, goal-specific checklist items.`
    : `STEP 2: Directly evolve from what they just checked/wrote in Step 1! Reflect their Step 1 choice in "understanding", and offer 4-5 concrete, domain-specific directions for their next branch of "${goal.title}"—including at least 1 surprising/fresh exploration option alongside familiar next steps. Set "readyToDraft" to true.`
}

Every item must be specific to "${goal.title}" — never generic habit advice. Each item needs { id, label, detail }.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You guide occasional check-ins with sharp, goal-specific evolving checklists that feel deeply attuned to the user’s real progress while always leaving room for them to evolve.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              understanding: { type: Type.STRING },
              question: { type: Type.STRING },
              selectionMode: { type: Type.STRING, enum: ['multi', 'single'] },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['id', 'label', 'detail'],
                },
              },
              readyToDraft: { type: Type.BOOLEAN },
            },
            required: ['understanding', 'question', 'selectionMode', 'items', 'readyToDraft'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({
      step: {
        stepNumber,
        totalStepsHint,
        understanding: parsed.understanding || '',
        question: parsed.question || '',
        selectionMode: parsed.selectionMode === 'single' ? 'single' : 'multi',
        items: Array.isArray(parsed.items) ? parsed.items.slice(0, 5) : [],
        readyToDraft: stepNumber >= totalStepsHint ? true : Boolean(parsed.readyToDraft),
      },
    });
  } catch (err) {
    console.error('Error in /api/guidance/deepen-step:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 6. Evolving Branches (balances confirmed preferences with fresh exploration)
app.post('/api/guidance/branches', async (req, res) => {
  try {
    const {
      goal,
      currentStreak,
      bestStreak,
      discoveryHistory,
      discoveryAnswers,
      directionText,
      personalMemory,
      behavioralBrief,
    } = req.body ?? {};
    if (!goal || !goal.title) {
      res.status(400).json({ error: 'Goal details are required to evolve branches.' });
      return;
    }

    const ai = getAiClient();
    const existingBranchSummary = (goal.branches ?? [])
      .map((b: { title: string; theme: string; steps?: { title: string; completed: boolean }[] }) => {
        const done = (b.steps ?? []).filter((s) => s.completed).map((s) => s.title);
        const pending = (b.steps ?? []).filter((s) => !s.completed).map((s) => s.title);
        return `- Branch "${b.title}" (${b.theme}): completed=[${done.join('; ')}], upcoming=[${pending.join('; ')}]`;
      })
      .join('\n');

    const recentSignals = (goal.checkIns ?? [])
      .slice(-8)
      .map(
        (c: { date: string; reaction: string; timeOfDay?: string; note?: string }) =>
          `${c.date}${c.timeOfDay ? ` (${c.timeOfDay})` : ''}: reaction=${c.reaction}${c.note ? ` ("${c.note}")` : ''}`
      )
      .join('\n');

    const discoveryText =
      Array.isArray(discoveryHistory) && discoveryHistory.length > 0
        ? formatIntakeHistory(discoveryHistory)
        : Array.isArray(discoveryAnswers) && discoveryAnswers.length > 0
          ? discoveryAnswers
              .map((a: { question: string; answer: string }) => `- Q: ${a.question}\n  A: ${a.answer}`)
              .join('\n')
          : 'None in this request';

    const prompt = `Suggest 3 distinct, evolving branches of improvement for this person's goal based on their real check-ins, notes, evolving checklist selections, calibrated memory, and any direction they wrote.

Goal Title: ${goal.title}
Why It Matters: ${goal.purpose || 'Personal growth'}
Cadence: ${goal.cadence}
Root Practice: ${goal.rootPractice}
Current Streak: ${currentStreak ?? 0} (Best Streak: ${bestStreak ?? 0})

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

Existing Branches:
${existingBranchSummary || 'None yet — ready to grow beyond the starting practice.'}

Recent Check-In History:
${recentSignals || 'Steady start.'}

Fresh Check-In Checklist Selections:
${discoveryText}

User's Free-Text Direction (if any):
${typeof directionText === 'string' && directionText.trim() ? directionText.trim() : 'Open to Canopy’s best next steps'}

${ANTI_OVERFIT_PRINCIPLES}

DIVERSITY RULE (Prevent Overfitting):
Design 3 NEW branches that do not repeat existing branches:
- Branch 1: Deepens what has genuinely clicked for them so far.
- Branch 2: Makes things lighter, smoother, or more joyful if friction has appeared (or deepens craft in a practical way).
- Branch 3 (Fresh Exploration): Offers a genuinely fresh, playful, or unexpected angle on "${goal.title}" that doesn't just echo past habits—giving them room to grow in a new direction!

Keep titles crisp (2-5 words), rationales grounded (1-2 sentences), and 3 concrete progressive steps per branch.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a thoughtful growth mentor. Suggest practical, encouraging improvement branches that balance continuity with fresh discovery.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                branchTitle: { type: Type.STRING },
                theme: { type: Type.STRING },
                rationale: { type: Type.STRING },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      detail: { type: Type.STRING },
                    },
                    required: ['title', 'detail'],
                  },
                },
              },
              required: ['branchTitle', 'theme', 'rationale', 'steps'],
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '[]').trim());
    res.json({ branches: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/branches:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 7. Weekly Tune-Up
app.post('/api/guidance/tuneup', async (req, res) => {
  try {
    const { weeklyStats, goalsSnapshot, personalMemory, behavioralBrief } = req.body ?? {};
    if (!Array.isArray(goalsSnapshot)) {
      res.status(400).json({ error: 'Goals snapshot is required for Weekly Tune-Up.' });
      return;
    }

    const ai = getAiClient();
    const prompt = `Review this person's past 7 days of execution and propose ONE concise, well-calibrated Weekly Tune-Up adjustment.

Calibration & behavioral context:
${formatBehavioralBrief(behavioralBrief)}

What Canopy currently remembers (weighted by confidence):
${formatPersonalMemory(personalMemory)}

7-Day Stats:
${JSON.stringify(weeklyStats ?? {}, null, 2)}

Active Goals Snapshot:
${JSON.stringify(goalsSnapshot, null, 2)}

${ANTI_OVERFIT_PRINCIPLES}

Choose the single most helpful "actionType" — and prefer "stay_steady" if the data is still early or just reflects normal human fluctuation rather than a clear recurring mismatch:
- "lower_cadence": ONLY if a daily goal repeatedly struggled across multiple days this week, suggest lowering to "three_per_week" or "weekly" (include targetGoalId, targetGoalTitle, newCadence).
- "add_obstacle": if reactions show repeated heavy/obstacle/no_fit friction and a goal lacks a matching backup plan, propose a concrete { trigger, fallback } in suggestedObstacle (include targetGoalId, targetGoalTitle).
- "evolve_branch": if a goal has multiple energizing/steady check-ins and is ready to grow, suggest evolving its next branch (include targetGoalId, targetGoalTitle).
- "stay_steady": if their rhythm is balanced, still settling in, or just had a normal imperfect week.

Keep "summary" to 1 sentence, "observation" to 1-2 sentences noticing real patterns, and "actionRationale" to 1 sentence.`;

    const response = await withGeminiRetry((model) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are a calm, practical behavioral coach running a 60-second Weekly Tune-Up. Distinguish genuine recurring patterns from normal human ups and downs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              observation: { type: Type.STRING },
              actionType: {
                type: Type.STRING,
                enum: ['lower_cadence', 'add_obstacle', 'evolve_branch', 'stay_steady'],
              },
              actionLabel: { type: Type.STRING },
              actionRationale: { type: Type.STRING },
              targetGoalId: { type: Type.STRING },
              targetGoalTitle: { type: Type.STRING },
              newCadence: { type: Type.STRING, enum: ['daily', 'three_per_week', 'weekly'] },
              suggestedObstacle: {
                type: Type.OBJECT,
                properties: {
                  trigger: { type: Type.STRING },
                  fallback: { type: Type.STRING },
                },
                required: ['trigger', 'fallback'],
              },
            },
            required: ['summary', 'observation', 'actionType', 'actionLabel', 'actionRationale'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json({ tuneup: parsed });
  } catch (err) {
    console.error('Error in /api/guidance/tuneup:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Canopy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
