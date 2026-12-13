export type Category = 'key' | 'password' | 'personal' | 'word';

export interface Finding {
  /** Names the stand-in, for example AWS_KEY. */
  type: string;
  category: Category;
  start: number;
  end: number;
  value: string;
  certainty: 'sure' | 'maybe';
  likelyHarmless: boolean;
}

export type Candidate = Omit<Finding, 'likelyHarmless' | 'value'>;
