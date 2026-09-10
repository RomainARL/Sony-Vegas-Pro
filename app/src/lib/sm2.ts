import type { Flashcard } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Anki-like quality buttons mapped onto the classic SM-2 quality scale (0-5). */
export type ReviewGrade = "again" | "hard" | "good" | "easy";

const GRADE_QUALITY: Record<ReviewGrade, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function reviewCard(card: Flashcard, grade: ReviewGrade): Flashcard {
  const quality = GRADE_QUALITY[grade];
  let { repetitions, easeFactor, interval } = card;

  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
  );

  return {
    ...card,
    repetitions,
    easeFactor,
    interval,
    dueDate: Date.now() + interval * DAY_MS,
  };
}

export function isDue(card: Flashcard): boolean {
  return card.dueDate <= Date.now();
}

export function createFlashcard(
  base: Pick<Flashcard, "id" | "documentId" | "front" | "back" | "createdAt">,
): Flashcard {
  return {
    ...base,
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
    dueDate: Date.now(),
  };
}
