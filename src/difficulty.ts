export const levels = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof levels)[number];

export function isDifficulty(value: unknown): value is Difficulty {
  return levels.some((level) => level === value);
}
