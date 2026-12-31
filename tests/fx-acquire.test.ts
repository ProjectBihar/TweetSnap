/**
 * Fetch-layer tests: Fx normalize + same-author thread graph.
 * Run: bun tests/fx-acquire.test.ts
 */

import { fxStatusToNode, type FxStatus } from "../src/lib/fetch/fx-normalize";
import { assembleThreadPost, buildSameAuthorThread } from "../src/lib/fetch/thread-graph";
import { extractTweetUrl, parseTweetUrl } from "../src/lib/fetch/urls";
import { extractFirstExternalUrl, parseOgHead } from "../src/lib/fetch/og";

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

// Broken reply_to link in the middle of a same-author thread (e.g. 4/n has replying_to: null)
const t1 = fxStatusToNode(status({ id: "301", text: "(1/n)", created_timestamp: 3001 }))!;
const t2 = fxStatusToNode(status({ id: "302", text: "(2/n)", created_timestamp: 3002, replying_to: { status: "301" } }))!;
const t3 = fxStatusToNode(status({ id: "303", text: "(3/n)", created_timestamp: 3003, replying_to: { status: "302" } }))!;
const t4 = fxStatusToNode(status({ id: "304", text: "(4/n)", created_timestamp: 3004 }))!;
const t5 = fxStatusToNode(status({ id: "305", text: "(5/n)", created_timestamp: 3005, replying_to: { status: "304" } }))!;
const sideReply = fxStatusToNode(status({ id: "399", text: "side branch", created_timestamp: 3006, replying_to: { status: "304" } }))!;

const fromTail = buildSameAuthorThread(t5, [t1, t2, t3, t4, t5]);
results.push(
  assert(
    "recovers earlier thread posts across a missing replying_to link",
    fromTail.ancestors.map((n) => n.id).join() === "301,302,303,304",
    `got: ${fromTail.ancestors.map((n) => n.id).join()}`
  )
);
const fromHead = buildSameAuthorThread(t1, [t1, t2, t3, t4, t5, sideReply]);
results.push(
  assert(
    "recovers later thread posts across a missing replying_to link",
    fromHead.descendants.map((n) => n.id).join() === "302,303,304,305",
    `got: ${fromHead.descendants.map((n) => n.id).join()}`
  )
);

// Same-second Snowflake-ID bug reproduction (3/n and 4/n share created_timestamp 1794763232,
// and 4/n has replying_to: null — exactly like ProjectBihar/status/2138419022018338899)
const sameSec1 = fxStatusToNode(status({ id: "2122016905422831746", text: "(1/n)", created_timestamp: 1794763230 }))!;
const sameSec2 = fxStatusToNode(status({ id: "2122016909629788576", text: "(2/n)", created_timestamp: 1794763231, replying_to: { status: "2122016905422831746" } }))!;
const sameSec3 = fxStatusToNode(status({ id: "2122016913769566215", text: "(3/n)", created_timestamp: 1794763232, replying_to: { status: "2122016909629788576" } }))!;
const sameSec4 = fxStatusToNode(status({ id: "2122016917573808511", text: "(4/n)", created_timestamp: 1794763232 }))!;
const sameSec12 = fxStatusToNode(status({ id: "2138419022018338899", text: "(12/n)", created_timestamp: 1798673799, replying_to: { status: "2122016917573808511" } }))!;
const fromSameSecTail = buildSameAuthorThread(sameSec12, [sameSec1, sameSec2, sameSec3, sameSec4, sameSec12]);
results.push(
  assert(
    "same-second 3/n is preserved when 4/n has null replying_to",
    fromSameSecTail.ancestors.map((n) => n.id).join() ===
      "2122016905422831746,2122016909629788576,2122016913769566215,2122016917573808511",
    `got: ${fromSameSecTail.ancestors.map((n) => n.id).join()}`
  )
);

// Square/small thumbnail link card selects summary layout
const summaryCardNode = fxStatusToNode(
  status({
    id: "2138212591730339949",
    text: "https://link.springer.com/book/10.1007/978-3-031-13591-0",
    card: {
      url: "https://link.springer.com/book/10.1007/978-3-031-13591-0",
      title: "Art and Politics in Roger Scruton's Conservative Philosophy",
      domain: "link.springer.com",
      image: {
        width: 153,
        height: 153,
        url: "https://pbs.twimg.com/card_img/2138212578081861632/yzqiTJ9n?format=jpg&name=280x280_2",
      },
    },
  })
)!;
results.push(
  assert("small square card uses summary layout", summaryCardNode.card?.layout === "summary")
);
results.push(
  assert("large landscape card uses large layout", withCardNode.card?.layout === "large")
);
results.push(
  assert("card-only post text is stripped cleanly", summaryCardNode.text === "")
);

// Trailing card URL stripped when query string differs
const utmCardNode = fxStatusToNode(
  status({
    id: "500",
    text: "Great essay\nhttps://www.theindiaforum.in/society/lights?utm_source=x",
    card: {
      url: "https://www.theindiaforum.in/society/lights",
      title: "Great essay",
      domain: "www.theindiaforum.in",
    },
  })
)!;
results.push(
  assert("trailing card URL with UTM params stripped", utmCardNode.text === "Great essay")
);

// X Article normalization
const articleNode = fxStatusToNode(
  status({
    id: "600",
    text: "",
    article: {
      id: "999",
      title: "Long X Article",
      preview_text: "Opening paragraph",
      cover_media: {
        media_info: {
          original_img_url: "https://pbs.twimg.com/media/article-cover.jpg",
          original_img_width: 1200,
          original_img_height: 600,
        },
      },
    },
  })
)!;
results.push(
  assert("X Article normalized to large cover card", !!articleNode && articleNode.card?.title === "Long X Article" && articleNode.card?.layout === "large")
);

// Poll normalization
const pollNode = fxStatusToNode(
  status({
    id: "700",
    text: "Best city?",
    poll: {
      choices: [
        { label: "Patna", count: 75, percentage: 75 },
        { label: "Gaya", count: 25, percentage: 25 },
      ],
      total_votes: 100,
    },
  })
)!;
results.push(
  assert("poll normalized with choices and total votes", pollNode.poll?.totalVotes === 100 && pollNode.poll?.choices.length === 2)
);

// Alternate X/Twitter mirror URLs + extract from surrounding text
results.push(assert("mobile.x.com URL parses", parseTweetUrl("https://mobile.x.com/jack/status/20").postId === "20"));
results.push(assert("fxtwitter.com URL parses", parseTweetUrl("https://fxtwitter.com/jack/status/20").postId === "20"));
results.push(assert("vxtwitter.com URL parses", parseTweetUrl("https://vxtwitter.com/jack/status/20").postId === "20"));
results.push(assert("i/web/status URL parses", parseTweetUrl("https://x.com/i/web/status/20").postId === "20"));
results.push(
  assert(
    "extractTweetUrl pulls URL from shared text",
    extractTweetUrl("Check this out: https://x.com/ProjectBihar/status/2138419022018338899!") ===
      "https://x.com/ProjectBihar/status/2138419022018338899"
  )
);

// OG metadata fallback parser + SSRF filter
results.push(
  assert(
    "extractFirstExternalUrl skips X and private hosts",
    extractFirstExternalUrl("http://127.0.0.1/a https://x.com/foo https://example.org/essay.") ===
      "https://example.org/essay"
  )
);
const og = parseOgHead(
  '<html><head><meta property="og:title" content="Bihar &amp; Water" /><meta property="og:description" content="History of ponds" /></head><body></body></html>',
  "https://www.example.org/essay"
);
results.push(
  assert(
    "parseOgHead extracts decoded title, description, domain",
    og?.title === "Bihar & Water" && og?.description === "History of ponds" && og?.siteName === "example.org"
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
