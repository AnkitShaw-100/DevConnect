// Poll service (Milestone 19): voting and reading poll results.
// Pure async functions over Prisma, reused by the server action and any route.
import { prisma } from "../../lib/db.js";
import { badRequest, notFound } from "../errors.js";
import { serializePoll } from "../serialize.js";

// Load a poll with the same include serializePoll expects, scoped to a viewer.
function pollInclude(viewerId) {
  return {
    options: {
      orderBy: { position: "asc" },
      include: { _count: { select: { votes: true } } },
    },
    _count: { select: { votes: true } },
    ...(viewerId ? { votes: { where: { userId: viewerId }, select: { optionId: true } } } : {}),
  };
}

// Read the current results of a poll for one viewer (votedOptionId reflects
// their own vote, or null). Logged-out reads pass viewer null.
export async function getPollResults(viewer, pollId) {
  const poll = await prisma.poll.findUnique({
    where: { id: pollId },
    include: pollInclude(viewer?.id ?? null),
  });
  if (!poll) throw notFound("Poll not found.");
  return serializePoll(poll);
}

// Cast a vote. Enforces that the option belongs to the poll (prevents voting
// for an option from another poll) and that a user votes at most once per poll
// (DB unique constraint on [pollId, userId]). Returns the updated results.
export async function votePoll(user, pollId, optionId) {
  // The option must exist and belong to this exact poll.
  const option = await prisma.pollOption.findUnique({
    where: { id: optionId },
    select: { pollId: true },
  });
  if (!option || option.pollId !== pollId) throw notFound("Poll option not found.");

  try {
    await prisma.pollVote.create({ data: { pollId, optionId, userId: user.id } });
  } catch (err) {
    // Unique constraint [pollId, userId] → the user already voted in this poll.
    if (err?.code === "P2002") throw badRequest("You have already voted in this poll.");
    throw err;
  }

  return getPollResults(user, pollId);
}
