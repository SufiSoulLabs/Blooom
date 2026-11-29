import type { WorkspaceData } from '../types.ts';
import { offsetDateKey } from '../utils/streaks.ts';

export function createSeedWorkspace(): WorkspaceData {
  const now = new Date().toISOString();

  return {
    updatedAt: now,
    adaptationStyle: 'balanced',
    todayPulse: null,
    personalMemory: [
      {
        id: 'mem-seed-1',
        fact: 'Morning energy is strongest right after pouring coffee before opening messages.',
        category: 'rhythm',
        learnedAt: offsetDateKey(-14),
        lastConfirmedAt: offsetDateKey(-2),
        evidenceCount: 4,
      },
      {
        id: 'mem-seed-2',
        fact: 'Responds better to tiny 2-minute starting steps than all-or-nothing targets.',
        category: 'preference',
        learnedAt: offsetDateKey(-6),
        lastConfirmedAt: offsetDateKey(-2),
        evidenceCount: 2,
      },
      {
        id: 'mem-seed-3',
        fact: 'Late-night phone scrolling past 10:30 PM often interrupts evening wind-down.',
        category: 'friction',
        learnedAt: offsetDateKey(-4),
        lastConfirmedAt: offsetDateKey(-4),
        evidenceCount: 1,
      },
    ],
    goals: [
      {
        id: 'goal-deep-writing',
        title: 'Publish Weekly Long-Form Essays',
        purpose: 'Build clarity of thought and share honest craft notes without rushing.',
        category: 'Craft & Expression',
        cadence: 'daily',
        status: 'active',
        rootPractice: 'Write 250 unedited words before opening messages',
        twoMinuteStep: 'Open draft and write two honest sentences without editing.',
        implementationIntention: {
          when: '07:30 AM',
          where: 'Quiet desk before email',
          cue: 'Right after pouring morning coffee',
        },
        obstacles: [
          {
            id: 'ob-w-1',
            trigger: 'Blank page anxiety or feeling uninspired',
            fallback: 'Start by summarizing one paragraph from yesterday’s notes for 2 minutes.',
          },
          {
            id: 'ob-w-2',
            trigger: 'Morning runs late with urgent messages',
            fallback: 'Capture 3 voice-memo bullet ideas during lunch to keep the thread alive.',
          },
        ],
        lastDeepenedAtCheckIns: 4,
        createdAt: offsetDateKey(-21),
        checkIns: [
          { id: 'ci-w-1', date: offsetDateKey(-7), reaction: 'enjoyed', timeOfDay: 'morning', createdAt: offsetDateKey(-7) },
          { id: 'ci-w-2', date: offsetDateKey(-6), reaction: 'two_min', timeOfDay: 'morning', note: 'Slept late, kept the thread alive', createdAt: offsetDateKey(-6) },
          { id: 'ci-w-3', date: offsetDateKey(-5), reaction: 'enjoyed', timeOfDay: 'morning', createdAt: offsetDateKey(-5) },
          { id: 'ci-w-4', date: offsetDateKey(-4), reaction: 'steady', timeOfDay: 'morning', createdAt: offsetDateKey(-4) },
          { id: 'ci-w-5', date: offsetDateKey(-3), reaction: 'steady', timeOfDay: 'morning', createdAt: offsetDateKey(-3) },
          { id: 'ci-w-6', date: offsetDateKey(-2), reaction: 'two_min', timeOfDay: 'afternoon', createdAt: offsetDateKey(-2) },
          { id: 'ci-w-7', date: offsetDateKey(-1), reaction: 'enjoyed', timeOfDay: 'morning', createdAt: offsetDateKey(-1) },
        ],
        branches: [
          {
            id: 'br-w-ritual',
            title: 'Frictionless Morning Ritual',
            theme: 'Consistency',
            rationale: 'Lower the startup cost so showing up on low-energy mornings remains effortless.',
            origin: 'starter',
            createdAt: offsetDateKey(-18),
            steps: [
              {
                id: 'st-w-1',
                title: 'Leave tomorrow’s opening sentence ready',
                detail: 'End every session by writing the first half of tomorrow’s opening line.',
                completed: true,
                completedAt: offsetDateKey(-12),
              },
              {
                id: 'st-w-2',
                title: 'Create a 10-minute minimum draft fallback',
                detail: 'On busy mornings, jot 3 bullet insights so momentum never breaks.',
                completed: false,
              },
            ],
          },
          {
            id: 'br-w-voice',
            title: 'Depth & Editorial Voice',
            theme: 'Craft',
            rationale: 'Move beyond regular output toward essays with sharper structure and lasting resonance.',
            origin: 'starter',
            createdAt: offsetDateKey(-10),
            steps: [
              {
                id: 'st-w-3',
                title: 'Read drafts aloud once before publishing',
                detail: 'Catch stiff phrasing and run-on clauses by ear.',
                completed: true,
                completedAt: offsetDateKey(-2),
              },
              {
                id: 'st-w-4',
                title: 'Add one concrete lived example per abstract claim',
                detail: 'Anchor every big idea in a real observation from your week.',
                completed: false,
              },
            ],
          },
        ],
        adaptations: [
          {
            id: 'ad-w-1',
            date: offsetDateKey(-6),
            trigger: 'Low morning energy',
            summary: 'Shifted to leaving tomorrow’s opening line ready so starting takes zero willpower.',
          },
        ],
      },
      {
        id: 'goal-endurance',
        title: 'Consistent Strength & Zone-2 Conditioning',
        purpose: 'Maintain steady physical energy, posture, and mental resilience through the week.',
        category: 'Health & Energy',
        cadence: 'three_per_week',
        status: 'active',
        rootPractice: '30 minutes of intentional movement or mobility',
        twoMinuteStep: 'Put on training shoes and complete 2 minutes of gentle hip and shoulder mobility.',
        implementationIntention: {
          when: '05:30 PM',
          where: 'Living room mat or neighborhood loop',
          cue: 'Immediately after closing the laptop for the day',
        },
        obstacles: [
          {
            id: 'ob-e-1',
            trigger: 'Heavy afternoon fatigue makes a full workout feel daunting',
            fallback: 'Commit to a 10-minute outdoor walk only; permission to stop after 10 minutes.',
          },
        ],
        lastDeepenedAtCheckIns: 5,
        createdAt: offsetDateKey(-28),
        checkIns: [
          { id: 'ci-e-1', date: offsetDateKey(-12), reaction: 'enjoyed', timeOfDay: 'evening', createdAt: offsetDateKey(-12) },
          { id: 'ci-e-2', date: offsetDateKey(-9), reaction: 'steady', timeOfDay: 'evening', createdAt: offsetDateKey(-9) },
          { id: 'ci-e-3', date: offsetDateKey(-7), reaction: 'two_min', timeOfDay: 'evening', createdAt: offsetDateKey(-7) },
          { id: 'ci-e-4', date: offsetDateKey(-4), reaction: 'two_min', timeOfDay: 'evening', createdAt: offsetDateKey(-4) },
          { id: 'ci-e-5', date: offsetDateKey(-2), reaction: 'enjoyed', timeOfDay: 'afternoon', createdAt: offsetDateKey(-2) },
        ],
        branches: [
          {
            id: 'br-e-recovery',
            title: 'Sustainable Recovery Loop',
            theme: 'Recovery',
            rationale: 'Progress compounds when joint mobility and sleep support your training load.',
            origin: 'starter',
            createdAt: offsetDateKey(-20),
            steps: [
              {
                id: 'st-e-1',
                title: '5-minute evening hip & thoracic unwind',
                detail: 'Pair gentle stretching with winding down screens.',
                completed: true,
                completedAt: offsetDateKey(-8),
              },
              {
                id: 'st-e-2',
                title: 'Take an easy Zone-2 loop without checking pace',
                detail: 'Keep heart rate conversational so recovery stays joyful.',
                completed: false,
              },
            ],
          },
        ],
        adaptations: [],
      },
      {
        id: 'goal-sleep',
        title: 'Sleep Deeper & Wake Rested',
        purpose: 'Protect an unhurried wind-down so mornings feel steady instead of groggy.',
        category: 'Sleep & Recovery',
        cadence: 'daily',
        status: 'active',
        rootPractice: 'Dim screens 30 minutes before bed and read 5 pages',
        twoMinuteStep: 'Plug phone in across the room and take 5 slow breaths in bed.',
        implementationIntention: {
          when: '10:15 PM',
          where: 'Bedroom nightstand',
          cue: 'Right after brushing teeth',
        },
        obstacles: [
          {
            id: 'ob-s-1',
            trigger: 'Caught scrolling news or videos past 10:30 PM',
            fallback: 'Switch phone to grayscale and put it on the dresser immediately.',
          },
        ],
        lastDeepenedAtCheckIns: 0,
        createdAt: offsetDateKey(-6),
        checkIns: [
          { id: 'ci-s-1', date: offsetDateKey(-4), reaction: 'two_min', timeOfDay: 'evening', createdAt: offsetDateKey(-4) },
          { id: 'ci-s-2', date: offsetDateKey(-3), reaction: 'enjoyed', timeOfDay: 'evening', createdAt: offsetDateKey(-3) },
        ],
        branches: [
          {
            id: 'br-s-anchor',
            title: 'Calm Evening Wind-Down',
            theme: 'Environment',
            rationale: 'Make the bedroom cue effortless so willpower is never needed at 10 PM.',
            origin: 'starter',
            createdAt: offsetDateKey(-4),
            steps: [
              {
                id: 'st-s-1',
                title: 'Move charger outside reach of the pillow',
                detail: 'Removes late-night scroll temptation automatically.',
                completed: false,
              },
              {
                id: 'st-s-2',
                title: 'Keep one low-stakes paper book on the nightstand',
                detail: 'Give your mind a gentle off-ramp from screens.',
                completed: false,
              },
            ],
          },
        ],
        adaptations: [],
      },
    ],
  };
}
