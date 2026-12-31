// Form validation shared by the create-post, comment and report forms.
// Pure functions: they take raw form values and return cleaned `values` plus
// an `errors` object keyed by field. An empty `errors` object means valid.
// When a backend exists, the server must run the same checks again.

export const LIMITS = {
  impressionBatch: 50, // posts seen, reported in one request
  shownPosts: 700, // more than "For you" can choose from (services/feed.js)
  postLength: 500,
  commentLength: 300,
  reportDetailsLength: 500,
  maxTags: 5,
  tagLength: 24,
  maxImages: 4,
  imageBytes: 5 * 1024 * 1024,
  // Video (Milestone 17): standard limits — one video per post, up to 50 MB
  // (also the Supabase bucket's per-file ceiling). A post carries EITHER up to
  // maxImages images/GIFs OR one video, enforced in the composer.
  maxVideos: 1,
  videoBytes: 50 * 1024 * 1024,
  // Profile (Milestone 8)
  nameLength: 80,
  roleLength: 80,
  bioLength: 280,
  locationLength: 80,
  skillLength: 40,
  maxSkills: 20,
  maxInterests: 30,
  // Polls (Milestone 19): 2–4 options, each up to 80 characters.
  minPollOptions: 2,
  maxPollOptions: 4,
  pollOptionLength: 80,
  // Chat (Milestone 20): message body, group title, and group size (a group is
  // 3+ members; a 1:1 DM is exactly 2). maxConversationMembers caps a group.
  messageLength: 2000,
  groupTitleLength: 80,
  maxConversationMembers: 20,
};

const isEmpty = (errors) => Object.keys(errors).length === 0;
const text = (value) => (typeof value === "string" ? value.trim() : "");

// Post content types (Milestone 9). Order is irrelevant; TEXT is the default.
export const POST_TYPES = ["TEXT", "CODE", "SHOWCASE", "QUESTION"];

// Best-effort guess of a post's type from its text. Used to type seeded corpus
// posts (and as a fallback when a create request omits an explicit type). Pure
// and deterministic. Priority: CODE > QUESTION > SHOWCASE > TEXT.
export function inferPostType(content) {
  const value = typeof content === "string" ? content : "";
  const lower = value.toLowerCase();

  // A fenced block or real syntax => CODE. Words like "class" or "import" alone
  // are not enough: people use them in ordinary sentences.
  const codeish =
    /```/.test(value) ||
    /(^|\n)[^\n]*([{}]|=[^\n]*;|\w\([^\n]*\);)[ \t]*(\n|$)/.test(value) || // a line ending in a brace, or a statement
    /\b(const|let|var)\s+[\w${[][^\n=]*=/.test(value) ||
    /\bfunction\b\s*\w*\s*\([^)\n]*\)\s*\{/.test(value) ||
    /\)\s*=>|\b\w+\s*=>\s*[\w({[]/.test(value) ||
    /(^|\n)\s*(import\s+[\w{*][^\n]*\bfrom\s+["']|from\s+[\w.]+\s+import\s|def\s+\w+\s*\(|class\s+\w+[^\n]*[:{][ \t]*(\n|$))/.test(value) ||
    /\bSELECT\b[^;]+\bFROM\b/.test(value);
  if (codeish) return "CODE";

  // A direct question => QUESTION.
  const questionish =
    /\?\s*$/.test(value.trim()) ||
    /\b(how do i|how to|why does|what('| i)s the|any(one)? (know|help)|is it possible|should i|can i|help)\b/.test(
      lower
    );
  if (questionish) return "QUESTION";

  // "I built / shipped / launched X" => SHOWCASE.
  const showcaseish =
    /\b(i (just )?(built|made|shipped|launched|released|created)|check (it|this) out|introducing|my new|just launched|open ?sourced)\b/.test(
      lower
    );
  if (showcaseish) return "SHOWCASE";

  return "TEXT";
}

// Hashtags are written inline, as on X: "Shipping today #React #Next.js".
// A tag starts with a letter or digit and may contain . + # - _ (Next.js,
// C++, C#). "#" right after a letter or digit isn't a tag start (C#), and a
// trailing "." is sentence punctuation, not part of the tag.
const HASHTAG = /(^|[^\p{L}\p{N}_&/#])#([\p{L}\p{N}][\p{L}\p{N}_.+#-]*)/gu;

function cleanTag(raw) {
  return raw.replace(/[.\-]+$/, "");
}

// Tags written in a post, in order, case-insensitively unique.
export function extractHashtags(content) {
  if (typeof content !== "string") return [];
  const seen = new Set();
  const tags = [];
  for (const match of content.matchAll(HASHTAG)) {
    const tag = cleanTag(match[2]);
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      tags.push(tag);
    }
  }
  return tags;
}

// Splits post text into plain text and hashtag parts, for highlighting:
// "Hi #React!" -> [{ text: "Hi " }, { text: "#React", tag: "React" }, { text: "!" }]
export function splitHashtags(content) {
  const parts = [];
  let last = 0;
  for (const match of content.matchAll(HASHTAG)) {
    const tag = cleanTag(match[2]);
    const start = match.index + match[1].length;
    const end = start + 1 + tag.length;
    if (start > last) parts.push({ text: content.slice(last, start) });
    parts.push({ text: content.slice(start, end), tag });
    last = end;
  }
  if (last < content.length) parts.push({ text: content.slice(last) });
  return parts;
}

// Checks files picked for a post: images only, size and count limits.
// `existing` is how many images are already attached.
export function validateImages(files, existing = 0) {
  const list = Array.from(files ?? []);
  const room = Math.max(0, LIMITS.maxImages - existing);
  const accepted = [];
  let error = null;

  for (const file of list) {
    if (!file?.type?.startsWith("image/")) {
      error = `"${file?.name ?? "That file"}" isn't an image.`;
    } else if (file.size > LIMITS.imageBytes) {
      error = `"${file.name}" is over 5 MB.`;
    } else if (accepted.length >= room) {
      error = `You can attach up to ${LIMITS.maxImages} images.`;
    } else {
      accepted.push(file);
    }
  }
  return { accepted, error };
}

// A post needs text or at least one image. Tags come from the text.
export function validatePost({ content, images = [] } = {}) {
  const values = { content: text(content), tags: extractHashtags(content), images };
  const errors = {};

  if (!values.content && images.length === 0) {
    errors.content = "Write something or add an image before posting.";
  } else if (values.content.length > LIMITS.postLength) {
    errors.content = `Posts can be at most ${LIMITS.postLength} characters.`;
  } else if (values.tags.length > LIMITS.maxTags) {
    errors.content = `Use at most ${LIMITS.maxTags} hashtags.`;
  } else {
    const long = values.tags.find((tag) => tag.length > LIMITS.tagLength);
    if (long) errors.content = `#${long} is too long. Hashtags can be at most ${LIMITS.tagLength} characters.`;
  }
  if (images.length > LIMITS.maxImages) {
    errors.images = `You can attach up to ${LIMITS.maxImages} images.`;
  }

  return { values, errors, valid: isEmpty(errors) };
}

export function validateComment({ content } = {}) {
  const values = { content: text(content) };
  const errors = {};

  if (!values.content) errors.content = "Write a comment first.";
  else if (values.content.length > LIMITS.commentLength) {
    errors.content = `Comments can be at most ${LIMITS.commentLength} characters.`;
  }

  return { values, errors, valid: isEmpty(errors) };
}

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or self-promotion" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "misinformation", label: "Misleading or false information" },
  { value: "other", label: "Something else" },
];

export function validateReport({ reason, details } = {}) {
  const values = { reason: text(reason), details: text(details) };
  const errors = {};

  if (!REPORT_REASONS.some((option) => option.value === values.reason)) {
    errors.reason = "Choose a reason.";
  }
  if (values.reason === "other" && !values.details) {
    errors.details = "Tell us what's wrong.";
  } else if (values.details.length > LIMITS.reportDetailsLength) {
    errors.details = `Keep it under ${LIMITS.reportDetailsLength} characters.`;
  }

  return { values, errors, valid: isEmpty(errors) };
}

// What to look up for a typed search. The UI shows @usernames and #tags, so
// people type them that way, but neither sign is part of the stored value.
export function searchTerm(query) {
  return String(query ?? "").trim().replace(/^[@#]+\s*/, "");
}

// The id in a /posts/[id] URL. Untrusted: anything that can't be an id is null.
export function parsePostId(param) {
  return typeof param === "string" && /^[\w-]{1,64}$/.test(param) ? param : null;
}

// Text on one line, cut to `max` characters (whole emoji) with an ellipsis.
export function excerpt(text, max) {
  const characters = [...String(text ?? "").replace(/\s+/g, " ").trim()];
  return characters.length > max ? `${characters.slice(0, max - 1).join("").trimEnd()}…` : characters.join("");
}
