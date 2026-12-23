// The types of two packages that ship none: the open list of AI referrers, plain JavaScript, and a typeface whose
// package exports its style sheet without a declaration.

declare module '@fontsource-variable/big-shoulders-display';

declare module 'ai-referrer-list' {
  export interface AISource {
    isAI: true;
    provider: string;
    source: string;
    via: 'referrer' | 'utm_source';
    match: string;
    confidence: number;
  }
  export function detectAISource(visit?: { referrer?: string; url?: string }): AISource | null;
  export function detectAIReferrer(referrer: string): AISource | null;
}
