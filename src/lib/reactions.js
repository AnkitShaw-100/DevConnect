// The reactions a post or comment can get (Milestone 22), in menu order. Types
// match the ReactionType enum in the database. A plain like is LIKE.
export const REACTIONS = [
  { type: "LIKE", emoji: "❤️", label: "Like" },
  { type: "CELEBRATE", emoji: "🎉", label: "Celebrate" },
  { type: "SUPPORT", emoji: "🤝", label: "Support" },
  { type: "INSIGHTFUL", emoji: "💡", label: "Insightful" },
  { type: "FUNNY", emoji: "😂", label: "Funny" },
  { type: "WOW", emoji: "😮", label: "Wow" },
];

export const REACTION_TYPES = REACTIONS.map(({ type }) => type);

const byType = new Map(REACTIONS.map((reaction) => [reaction.type, reaction]));

export const getReaction = (type) => byType.get(type) ?? null;

// { LIKE: 3, WOW: 1 } -> the reactions given, most used first.
export function rankReactions(counts = {}) {
  return REACTIONS.map((reaction) => ({ ...reaction, count: counts[reaction.type] ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
}

export const totalReactions = (counts = {}) =>
  Object.values(counts).reduce((sum, count) => sum + count, 0);

// The counts after one person changes their reaction (null = none).
export function moveReaction(counts, from, to) {
  const next = { ...counts };
  if (from) next[from] = Math.max((next[from] ?? 0) - 1, 0);
  if (to) next[to] = (next[to] ?? 0) + 1;
  return next;
}
