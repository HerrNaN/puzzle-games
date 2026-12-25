export const levels = ['easy', 'medium', 'hard', 'extreme'] as const;
export type Difficulty = (typeof levels)[number];

export function isDifficulty(value: unknown): value is Difficulty {
  return levels.some((level) => level === value);
}

/** The nonogram only has easy/medium/hard picture sets. */
export const nonogramLevels = ['easy', 'medium', 'hard'] as const;
