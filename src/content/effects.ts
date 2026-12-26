/** Short names for effects, so that events read like events. `who` is a role, 'me' or 'everybody'. */
import type { Attribute } from '../sim/types.ts';
import type { StoryEffect } from '../story/types.ts';

export const tired = (by: number): StoryEffect => ({ kind: 'fatigue', by });
export const fresher = (by: number): StoryEffect => ({ kind: 'fatigue', by: -by });
export const mood = (who: string, by: number): StoryEffect => ({ kind: 'mood', who, by });
export const form = (who: string, by: number): StoryEffect => ({ kind: 'form', who, by });
export const learn = (what: Attribute | 'coach' | 'best' | 'worst', by: number, who = 'me'): StoryEffect => ({ kind: 'learn', who, what, by });
/** Between me and somebody else, or between two others. */
export const together = (a: string, by: number, b = 'me'): StoryEffect => ({ kind: 'chemistry', a, b, by });
export const club = (by: number): StoryEffect => ({ kind: 'bond', by });
export const know = (who: string, by: number): StoryEffect => ({ kind: 'knowledge', who, by });
export const expects = (who: string, by: number): StoryEffect => ({ kind: 'expects', who, by });
/** For the club shop: rackets, and what the workshop does to them. */
export const vouchers = (by: number): StoryEffect => ({ kind: 'vouchers', by });
export const regard = (by: number): StoryEffect => ({ kind: 'regard', by });
export const offer = (up: number): StoryEffect => ({ kind: 'offer', up });
export const fact = (name: string, value: number): StoryEffect => ({ kind: 'fact', name, value });
export const join: StoryEffect = { kind: 'join' };
