/**
 * Template explanations for rule-based picks. Each sentence is built only
 * from a recorded Reason: the tag words that matched the book's Open Library
 * subjects, its page count, an author, or a reader count. Quoted tag words
 * always appear in the book's real subjects, so an explanation never claims
 * something the data doesn't support.
 */
import type { Reason, Scored } from "@/lib/recommend/engine";
import type { Profile } from "@/lib/recommend/profile";

const MAX_SENTENCES = 3;

function quote(text: string): string {
  return `“${text}”`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function ofKind<K extends Reason["kind"]>(reasons: Reason[], kind: K): Extract<Reason, { kind: K }>[] {
  return reasons.filter((r): r is Extract<Reason, { kind: K }> => r.kind === kind);
}

/** A rounded-down reader count: 7,710 → "7,700"; 25,454 → "25,000". */
function readers(count: number): string {
  const step = count >= 10_000 ? 1000 : 100;
  return (Math.floor(count / step) * step).toLocaleString("en-US");
}

export function explain(profile: Profile, scored: Scored): string {
  const { reasons } = scored;
  const sentences: string[] = [];
  const interests = ofKind(reasons, "interest");
  const moods = ofKind(reasons, "mood");
  const shelfWord = profile.format === "nonfiction" ? "topics" : profile.format === "fiction" ? "shelves" : "interests";

  // "More like this" picks say first which book they resemble, and how.
  const likeAuthor = ofKind(reasons, "likeAuthor")[0];
  const likeSubjects = ofKind(reasons, "likeSubjects")[0];
  if (likeAuthor || likeSubjects) {
    const title = (likeAuthor ?? likeSubjects)!.title;
    const tags = likeSubjects ? `Open Library tags both books with ${list(likeSubjects.subjects.map(quote))}` : "";
    if (likeAuthor && likeSubjects) {
      sentences.push(`You asked for more like ${title}: it's also by ${likeAuthor.author}, and ${tags}.`);
    } else if (likeAuthor) {
      sentences.push(`You asked for more like ${title}: it's also by ${likeAuthor.author}.`);
    } else {
      sentences.push(`You asked for more like ${title}: ${tags}.`);
    }
  }

  if (interests.length > 0 || moods.length > 0) {
    const words = [...new Set([...interests, ...moods].map((r) => r.tag.toLowerCase()))].slice(0, 3);
    const parts: string[] = [];
    if (interests.length > 0) parts.push(`the ${shelfWord} you picked (${list(interests.map((r) => r.label))})`);
    if (moods.length > 0) {
      parts.push(`the ${moods.length > 1 ? "moods" : "mood"} you chose (${list(moods.map((r) => quote(r.label)))})`);
    }
    sentences.push(`Open Library's subject tags mention ${list(words)}, matching ${list(parts)}.`);
  }

  const author = ofKind(reasons, "favoriteAuthor")[0];
  const shared = ofKind(reasons, "favoriteSubject")[0];
  if (author) {
    sentences.push(`It's by ${author.author}, who also wrote ${author.favorite}, one of your favorites.`);
  } else if (shared) {
    sentences.push(`Like ${shared.favorite}, one of your favorites, it's tagged ${quote(shared.subject)}.`);
  }

  if (ofKind(reasons, "youngAdult").length > 0) {
    sentences.push("Open Library shelves it as young adult reading.");
  }

  const length = ofKind(reasons, "length")[0];
  const pace = ofKind(reasons, "pace")[0];
  if (length) {
    sentences.push(`At about ${length.pages} pages, it fits the ${length.label} read you asked for.`);
  } else if (pace && !sentences[0]?.includes(pace.tag.toLowerCase())) {
    const wanted = pace.pace === "fast" ? "page-turner" : "slow-burn";
    sentences.push(`Its tags also mention ${pace.tag.toLowerCase()}, which suits the ${wanted} pace you wanted.`);
  }

  const popular = ofKind(reasons, "popular")[0];
  if (popular) sentences.push(`More than ${readers(popular.readers)} Open Library readers have it on their shelves.`);

  if (sentences.length === 0) {
    sentences.push("It came up in Open Library searches based on your answers.");
  }
  return sentences.slice(0, MAX_SENTENCES).join(" ");
}
