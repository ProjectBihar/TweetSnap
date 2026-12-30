/**
 * Fetch-layer tests: Fx normalize + same-author thread graph.
 * Run: bun tests/fx-acquire.test.ts
 */

import { fxStatusToNode, type FxStatus } from "../src/lib/fetch/fx-normalize";
import { assembleThreadPost, buildSameAuthorThread } from "../src/lib/fetch/thread-graph";
import { parseTweetUrl } from "../src/lib/fetch/urls";

type Assertion = { name: string; pass: boolean; detail?: string };

function assert(name: string, cond: boolean, detail?: string): Assertion {
  return { name, pass: cond, detail };
}

function status(partial: Partial<FxStatus> & { id: string; text: string }): FxStatus {
  return {
    type: "status",
    created_timestamp: 1_700_000_000,
    author: { id: "1", screen_name: "alice", name: "Alice", verification: { verified: true, type: "individual" } },
    replies: 1,
    reposts: 2,
    likes: 3,
    ...partial,
  };
}

const results: Assertion[] = [];

results.push(
  assert("url parse extracts id", parseTweetUrl("https://x.com/jack/status/20?s=20").postId === "20")
);

const jack = fxStatusToNode({
  id: "20",
  text: "just setting up my twttr",
  created_timestamp: 1142974214,
  author: {
    id: "12",
    screen_name: "jack",
    name: "jack",
    avatar_url: "https://pbs.twimg.com/profile_images/x_200x200.jpg",
    verification: { verified: true, type: "individual" },
  },
  likes: 10,
  replies: 1,
  reposts: 2,
});
results.push(assert("jack node exists", !!jack));
results.push(assert("jack handle", jack?.author.username === "jack"));
results.push(assert("jack verified blue", jack?.author.verifiedVariant === "blue"));
results.push(assert("avatar upgraded", jack?.author.avatarUrl?.includes("_400x400.") === true));

const a = fxStatusToNode(status({ id: "100", text: "1/3", created_timestamp: 1000, author: { id: "1", screen_name: "alice", name: "A" } }))!;
const b = fxStatusToNode(
  status({
    id: "101",
    text: "2/3",
    created_timestamp: 1001,
    replying_to: { status: "100" },
    author: { id: "1", screen_name: "alice", name: "A" },
  })
)!;
const c = fxStatusToNode(
  status({
    id: "102",
    text: "3/3",
    created_timestamp: 1002,
    replying_to: { status: "101" },
    author: { id: "1", screen_name: "alice", name: "A" },
  })
)!;
const noise = fxStatusToNode(
  status({
    id: "999",
    text: "unrelated reply",
    created_timestamp: 1003,
    replying_to: { status: "101" },
    author: { id: "2", screen_name: "bob", name: "Bob" },
  })
)!;

const fromB = buildSameAuthorThread(b, [a, c, noise]);
results.push(assert("ancestor is 1/3", fromB.ancestors.map((n) => n.id).join() === "100"));
results.push(assert("descendant is 3/3", fromB.descendants.map((n) => n.id).join() === "102"));
results.push(assert("bob excluded", !fromB.descendants.some((n) => n.id === "999")));

const assembled = assembleThreadPost(b, [a, c, noise], () => undefined);
results.push(assert("isThread", assembled.isThread === true));
results.push(assert("parentChain oldest first", assembled.parentChain?.[0]?.id === "100"));
results.push(assert("threadPosts next", assembled.threadPosts[0]?.id === "102"));
results.push(assert("root id", assembled.threadRootId === "100"));

const replyParent = fxStatusToNode(
  status({
    id: "200",
    text: "parent post",
    created_timestamp: 2000,
    author: { id: "3", screen_name: "noah", name: "Noah" },
  })
)!;
const crossAuthorReply = fxStatusToNode(
  status({
    id: "201",
    text: "reply post",
    created_timestamp: 2001,
    replying_to: { status: "200" },
    author: { id: "4", screen_name: "projectbihar", name: "Project Bihar" },
  })
)!;
const replyWithContext = assembleThreadPost(crossAuthorReply, [replyParent], () => undefined);
results.push(
  assert(
    "cross-author reply keeps parent context",
    replyWithContext.parentChain?.map((n) => n.id).join() === "200"
  )
);
results.push(
  assert("cross-author parent is rendered", replyWithContext.parentPost?.author.username === "noah")
);

const quoted = fxStatusToNode(
  status({
    id: "50",
    text: "hello",
    quote: status({ id: "40", text: "quoted", author: { id: "9", screen_name: "q", name: "Q" } }),
  })
)!;
const withQuote = assembleThreadPost(quoted, [], (raw) => {
  const n = raw ? fxStatusToNode(raw) : null;
  return n
    ? {
        id: n.id,
        text: n.text,
        author: n.author,
        metrics: n.metrics,
        createdAt: n.createdAt,
        media: n.media,
        isThread: false,
        threadPosts: [],
      }
    : undefined;
});
results.push(assert("quote attached", withQuote.quotedPost?.id === "40"));

const tombstone = fxStatusToNode({ type: "tombstone", id: "1", text: "gone" });
results.push(assert("tombstone dropped", tombstone === null));

const withCardNode = fxStatusToNode(
  status({
    id: "2138188436813336694",
    text: "Raniganj coalfields have an old, terrible name.\nhttps://www.theindiaforum.in/society/lights-homes-are-being-powered-dead-bodies-indias-poorest",
    card: {
      url: "https://www.theindiaforum.in/society/lights-homes-are-being-powered-dead-bodies-indias-poorest",
      title: "The Lights in Homes are being Powered by the Dead Bodies of India's Poorest",
      description: "Article summary",
      domain: "www.theindiaforum.in",
      image: {
        width: 600,
        height: 314,
        url: "https://pbs.twimg.com/card_img/2138136627151060992/BnGhP65r?format=jpg&name=600x314",
      },
    },
  })
)!;
const withCardPost = assembleThreadPost(withCardNode, [], () => undefined);
results.push(assert("card extracted from FxTwitter status", !!withCardPost.card));
results.push(
  assert(
    "card cover image preserved",
    withCardPost.card?.imageUrl ===
      "https://pbs.twimg.com/card_img/2138136627151060992/BnGhP65r?format=jpg&name=600x314"
  )
);
results.push(
  assert("card domain strips www.", withCardPost.card?.siteName === "theindiaforum.in")
);
results.push(
  assert(
    "trailing card URL stripped from tweet text",
    withCardPost.text === "Raniganj coalfields have an old, terrible name."
  )
);

const inlineUrlNode = fxStatusToNode(
  status({
    id: "2138188436813336695",
    text: "Read https://www.theindiaforum.in/society/lights-homes-are-being-powered-dead-bodies-indias-poorest for details.",
    card: {
      url: "https://www.theindiaforum.in/society/lights-homes-are-being-powered-dead-bodies-indias-poorest",
      title: "Article title",
      domain: "www.theindiaforum.in",
    },
  })
)!;
results.push(
  assert(
    "inline card URL kept in tweet text",
    inlineUrlNode.text.includes("https://www.theindiaforum.in/society/lights-homes-are-being-powered-dead-bodies-indias-poorest")
  )
);

let pass = 0;
let fail = 0;
console.log("\nFx acquire tests");
for (const a of results) {
  console.log(`  ${a.pass ? "OK" : "FAIL"} ${a.name}${a.detail ? " — " + a.detail : ""}`);
  if (a.pass) pass++;
  else fail++;
}
console.log(`${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
