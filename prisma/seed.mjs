// Seeds the database from the app's existing dummy data (src/data), so the
// database matches what the UI already shows. Idempotent: every write is an
// upsert keyed by a stable business key, so it can run repeatedly.
//
// Run with: npm run db:seed   (prisma db seed -> node prisma/seed.mjs)
import "dotenv/config";
import { prisma } from "../src/lib/db.js";
import { hashPassword } from "../src/lib/password.js";
import { developers } from "../src/data/developers.js";
import { posts } from "../src/data/posts.js";
import { commentsByPostId } from "../src/data/comments.js";
import { bookmarkedPostIds } from "../src/data/bookmarks.js";
import { currentUsername } from "../src/data/current-user.js";
import { suggestedDeveloperUsernames } from "../src/data/community.js";

// The dummy data stores ages like "2h", "45m", "1d". Turn them into real
// timestamps relative to now so ordering by createdAt matches the UI.
function timestampToDate(label, now = Date.now()) {
  const match = /^(\d+)\s*([mhd])$/.exec(label.trim());
  if (!match) return new Date(now);
  const value = Number(match[1]);
  const ms = { m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2]];
  return new Date(now - value * ms);
}

const slugify = (name) => name.toLowerCase().replace(/\s+/g, "-");

async function seedTags() {
  const labels = [...new Set(posts.flatMap((post) => post.tags))];
  for (const label of labels) {
    const slug = slugify(label);
    await prisma.tag.upsert({
      where: { slug },
      update: { label },
      create: { slug, label },
    });
  }
  return labels.length;
}

async function seedUsers() {
  // Dev-only demo credentials so you and the e2e tests can actually sign in.
  // Every seeded user logs in with password "password123" as a regular USER.
  // (Admin/moderation is exercised with throwaway users in the integration
  // tests, so seeded ownership semantics stay intact.)
  const demoPasswordHash = await hashPassword("password123");
  for (const dev of developers) {
    const { username, name, role, bio, location, avatarColor, skills } = dev;
    const email = `${username}@devconnect.test`;
    const auth = { email, passwordHash: demoPasswordHash, accountRole: "USER" };
    await prisma.user.upsert({
      where: { username },
      update: { name, role, bio, location, avatarColor, skills, ...auth },
      create: { username, name, role, bio, location, avatarColor, skills, ...auth },
    });
  }
}

async function seedPosts() {
  for (const post of posts) {
    const author = await prisma.user.findUniqueOrThrow({
      where: { username: post.authorUsername },
    });
    const tags = post.tags.map((label) => ({ slug: slugify(label) }));
    const createdAt = timestampToDate(post.timestamp);
    await prisma.post.upsert({
      where: { id: post.id },
      update: {
        content: post.content,
        createdAt,
        authorId: author.id,
        tags: { set: tags }, // replace tag links so re-seeding stays exact
      },
      create: {
        id: post.id,
        content: post.content,
        createdAt,
        authorId: author.id,
        tags: { connect: tags },
      },
    });
  }
}

async function seedComments() {
  for (const [postId, comments] of Object.entries(commentsByPostId)) {
    for (const comment of comments) {
      const author = await prisma.user.findUniqueOrThrow({
        where: { username: comment.authorUsername },
      });
      await prisma.comment.upsert({
        where: { id: comment.id },
        update: { content: comment.content },
        create: {
          id: comment.id,
          content: comment.content,
          createdAt: timestampToDate(comment.timestamp),
          postId,
          authorId: author.id,
        },
      });
    }
  }
}

// The old UI stored only a fake like count. With a normalized Like table the
// count is the number of rows, so synthesize believable likers: whoever
// commented on a post liked it (authors don't like their own post), plus the
// signed-in user on the post the UI marked likedByMe.
async function seedLikes() {
  const userId = async (username) =>
    (await prisma.user.findUniqueOrThrow({ where: { username } })).id;

  for (const post of posts) {
    const likers = new Set(
      (commentsByPostId[post.id] ?? [])
        .map((c) => c.authorUsername)
        .filter((username) => username !== post.authorUsername)
    );
    if (post.likedByMe) likers.add(currentUsername);

    for (const username of likers) {
      const uid = await userId(username);
      await prisma.like.upsert({
        where: { userId_postId: { userId: uid, postId: post.id } },
        update: {},
        create: { userId: uid, postId: post.id },
      });
    }
  }
}

async function seedBookmarks() {
  const me = await prisma.user.findUniqueOrThrow({ where: { username: currentUsername } });
  for (const postId of bookmarkedPostIds) {
    await prisma.bookmark.upsert({
      where: { userId_postId: { userId: me.id, postId } },
      update: {},
      create: { userId: me.id, postId },
    });
  }
}

// Self many-to-many: the signed-in user follows the suggested developers, and
// a couple of developers follow back, so profiles have real follower counts.
async function seedFollows() {
  const id = async (username) =>
    (await prisma.user.findUniqueOrThrow({ where: { username } })).id;
  const me = await id(currentUsername);

  const edges = [
    ...suggestedDeveloperUsernames.slice(0, 3).map((username) => [currentUsername, username]),
    ["priyacodes", currentUsername],
    ["dokafor", currentUsername],
    ["arjunml", "priyacodes"],
  ];

  for (const [follower, following] of edges) {
    if (follower === following) continue; // can't follow yourself
    const followerId = follower === currentUsername ? me : await id(follower);
    const followingId = following === currentUsername ? me : await id(following);
    await prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      update: {},
      create: { followerId, followingId },
    });
  }
}

// Notifications (Milestone 12) for the signed-in demo user, DERIVED from the
// follows/likes/comments already seeded above (so every notification matches a
// real row). Deterministic ids keep it idempotent. These stay unread so the
// demo bell shows a count. Only events where someone else acted ON the demo
// user are notifications (you're never notified of your own actions).
async function seedNotifications() {
  const me = await prisma.user.findUniqueOrThrow({
    where: { username: currentUsername },
    select: { id: true },
  });

  const myPosts = await prisma.post.findMany({ where: { authorId: me.id }, select: { id: true } });
  const myPostIds = myPosts.map((p) => p.id);

  const upsert = (id, data) =>
    prisma.notification.upsert({ where: { id }, update: {}, create: { id, recipientId: me.id, ...data } });

  // FOLLOW: everyone who follows the demo user.
  const followers = await prisma.follow.findMany({
    where: { followingId: me.id },
    select: { followerId: true, createdAt: true },
  });
  for (const f of followers) {
    await upsert(`seed-notif-follow-${f.followerId}`, {
      type: "FOLLOW",
      actorId: f.followerId,
      createdAt: f.createdAt,
    });
  }

  // LIKE / COMMENT: reactions on the demo user's own posts, by someone else.
  if (myPostIds.length > 0) {
    const likes = await prisma.like.findMany({
      where: { postId: { in: myPostIds }, NOT: { userId: me.id } },
      select: { userId: true, postId: true, createdAt: true },
    });
    for (const l of likes) {
      await upsert(`seed-notif-like-${l.userId}-${l.postId}`, {
        type: "LIKE",
        actorId: l.userId,
        postId: l.postId,
        createdAt: l.createdAt,
      });
    }

    const comments = await prisma.comment.findMany({
      where: { postId: { in: myPostIds }, NOT: { authorId: me.id } },
      select: { id: true, authorId: true, postId: true, createdAt: true },
    });
    for (const c of comments) {
      await upsert(`seed-notif-comment-${c.id}`, {
        type: "COMMENT",
        actorId: c.authorId,
        postId: c.postId,
        commentId: c.id,
        createdAt: c.createdAt,
      });
    }
  }
}

// Chat (Milestone 20): a demo 1:1 DM and a small group for the signed-in user,
// so the messages page isn't empty. Deterministic ids keep it idempotent;
// messages are re-created cleanly each run so the preview/order stay stable.
async function seedConversations() {
  const id = async (username) =>
    (await prisma.user.findUniqueOrThrow({ where: { username } })).id;
  const me = await id(currentUsername);

  // [conversationId, isGroup, title, memberUsernames, messages[{from, content}]]
  const convos = [
    [
      "seed-convo-dm-priya",
      false,
      null,
      ["priyacodes"],
      [
        ["priyacodes", "Hey! Loved your post on the new feed ranking."],
        [currentUsername, "Thanks Priya! Still tuning the recency weight."],
        ["priyacodes", "Want to pair on it this week?"],
      ],
    ],
    [
      "seed-convo-group-launch",
      true,
      "Launch planning",
      ["priyacodes", "arjunml"],
      [
        [currentUsername, "Kicking off a thread for the launch 🚀"],
        ["arjunml", "I'll own the recommender benchmarks."],
        ["priyacodes", "I'll draft the announcement post."],
      ],
    ],
  ];

  for (const [convoId, isGroup, title, members, messages] of convos) {
    const memberIds = [me, ...(await Promise.all(members.map(id)))];
    await prisma.conversation.upsert({
      where: { id: convoId },
      update: { isGroup, title },
      create: { id: convoId, isGroup, title },
    });
    for (const userId of memberIds) {
      await prisma.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: convoId, userId } },
        update: {},
        create: { conversationId: convoId, userId },
      });
    }
    // Rebuild messages deterministically (clear then insert in order).
    await prisma.message.deleteMany({ where: { conversationId: convoId } });
    let last = new Date(Date.now() - messages.length * 60000);
    for (const [from, content] of messages) {
      const senderId = from === currentUsername ? me : await id(from);
      last = new Date(last.getTime() + 60000);
      await prisma.message.create({
        data: { conversationId: convoId, senderId, content, createdAt: last },
      });
    }
    await prisma.conversation.update({ where: { id: convoId }, data: { updatedAt: last } });
  }
}

async function main() {
  const tagCount = await seedTags();
  await seedUsers();
  await seedPosts();
  await seedComments();
  await seedLikes();
  await seedBookmarks();
  await seedFollows();
  await seedNotifications();
  await seedConversations();

  const [users, postCount, comments, likes, bookmarks, follows, notifications, conversations, messages] =
    await Promise.all([
      prisma.user.count(),
      prisma.post.count(),
      prisma.comment.count(),
      prisma.like.count(),
      prisma.bookmark.count(),
      prisma.follow.count(),
      prisma.notification.count(),
      prisma.conversation.count(),
      prisma.message.count(),
    ]);
  console.log(
    `Seeded: ${users} users, ${postCount} posts, ${tagCount} tags, ${comments} comments, ` +
      `${likes} likes, ${bookmarks} bookmarks, ${follows} follows, ${notifications} notifications, ` +
      `${conversations} conversations, ${messages} messages.`
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
