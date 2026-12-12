import {
  Apple,
  Clock,
  Flag,
  Hash,
  Lightbulb,
  type LucideIcon,
  PawPrint,
  Plane,
  Smile,
  Trophy,
  Users,
} from "lucide-react";

export type SkinTone = 0 | 1 | 2 | 3 | 4 | 5;

export type Emoji = {
  /** Unicode hexcode, stable across skin tones. */
  id: string;
  /** Emoji character in the default skin tone. */
  char: string;
  /** Name shown in the preview bar and used for search. */
  label: string;
  /** Extra search keywords, matched by prefix. */
  tags: string[];
  /** Emojibase group number that places it in a category. */
  group: number;
  /** Unicode emoji version the glyph shipped in. */
  version: number;
  /** Characters for tones 1–5, when the emoji supports them. */
  skins?: Partial<Record<Exclude<SkinTone, 0>, string>>;
};

export type EmojiCategory = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Emojibase group number; recent emoji have none. */
  group?: number;
};

export const RECENT_CATEGORY = "recent";

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  { id: RECENT_CATEGORY, label: "Recent", icon: Clock },
  { id: "smileys", label: "Smileys", icon: Smile, group: 0 },
  { id: "people", label: "People", icon: Users, group: 1 },
  { id: "nature", label: "Animals & nature", icon: PawPrint, group: 3 },
  { id: "food", label: "Food & drink", icon: Apple, group: 4 },
  { id: "travel", label: "Travel & places", icon: Plane, group: 5 },
  { id: "activities", label: "Activities", icon: Trophy, group: 6 },
  { id: "objects", label: "Objects", icon: Lightbulb, group: 7 },
  { id: "symbols", label: "Symbols", icon: Hash, group: 8 },
  { id: "flags", label: "Flags", icon: Flag, group: 9 },
];

export const SKIN_TONES: { tone: SkinTone; label: string; swatch: string }[] = [
  { tone: 0, label: "Default", swatch: "#FFC83D" },
  { tone: 1, label: "Light", swatch: "#F7DECE" },
  { tone: 2, label: "Medium-light", swatch: "#F3D2A2" },
  { tone: 3, label: "Medium", swatch: "#D5AB88" },
  { tone: 4, label: "Medium-dark", swatch: "#AF7E57" },
  { tone: 5, label: "Dark", swatch: "#7C533E" },
];

/** Shown in Recent until the viewer has picked a few of their own. */
export const DEFAULT_RECENTS = [
  "1F44D", // thumbs up
  "2764", // red heart
  "1F602", // face with tears of joy
  "1F389", // party popper
  "1F525", // fire
  "1F440", // eyes
  "1F64F", // folded hands
  "2705", // check mark button
];

type RawEmoji = {
  hexcode: string;
  emoji: string;
  label: string;
  tags?: string[];
  group?: number;
  version: number;
  skins?: { emoji: string; tone?: number | number[] }[];
};

let cache: Promise<Emoji[]> | null = null;

/**
 * Loads the emoji set once, on first open. The dataset is code-split, so
 * pages that render the picker closed never download it.
 */
export function loadEmojis() {
  cache ??= import("emojibase-data/en/data.json").then((module) => {
    const raw = (module.default ?? module) as unknown as RawEmoji[];
    return raw
      .filter((item) => item.group !== undefined && item.group !== 2)
      .map((item) => {
        const skins: Emoji["skins"] = {};
        for (const skin of item.skins ?? []) {
          // Multi-person sequences carry one tone per person; keep single tones.
          if (typeof skin.tone === "number" && skin.tone >= 1 && skin.tone <= 5)
            skins[skin.tone as Exclude<SkinTone, 0>] = skin.emoji;
        }
        return {
          id: item.hexcode,
          char: item.emoji,
          label: item.label,
          tags: item.tags ?? [],
          group: item.group as number,
          version: item.version,
          skins: Object.keys(skins).length ? skins : undefined,
        };
      });
  });
  return cache;
}

export function emojiChar(emoji: Emoji, tone: SkinTone) {
  return (tone && emoji.skins?.[tone]) || emoji.char;
}

/** How well an emoji matches, lower is better; null when it does not. */
function rank(emoji: Emoji, phrase: string, words: string[]) {
  const label = emoji.label.toLowerCase();
  const matches = words.every(
    (word) =>
      label.includes(word) || emoji.tags.some((tag) => tag.startsWith(word)),
  );
  if (!matches) return null;
  if (label === phrase) return 0;
  if (label.startsWith(phrase)) return 1;
  if (label.split(/[\s:,-]+/).includes(phrase)) return 2;
  if (emoji.tags.includes(phrase)) return 3;
  return 4;
}

/**
 * Matches every word of the query against the label and tags, ranking
 * exact names first so Enter picks the obvious emoji.
 */
export function searchEmojis(emojis: readonly Emoji[], query: string) {
  const phrase = query.trim().toLowerCase();
  const words = phrase.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return emojis
    .flatMap((emoji, index) => {
      const score = rank(emoji, phrase, words);
      return score === null ? [] : [{ emoji, score, index }];
    })
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((match) => match.emoji);
}

export type EmojiPickerLabels = {
  /** Search field placeholder and accessible label. */
  search: string;
  /** Accessible label for the skin tone switcher. */
  skinTone: string;
  /** Builds the empty-state message from the trimmed search query. */
  noResults: (query: string) => string;
  /** Builds the search results header from the match count. */
  results: (count: number) => string;
  /** Accessible label for the placeholder grid while emoji load. */
  loading: string;
  /** Grid label and preview bar text before an emoji is hovered. */
  pick: string;
};

export const EMOJI_PICKER_LABELS: EmojiPickerLabels = {
  search: "Search emoji",
  skinTone: "Skin tone",
  noResults: (query) => `No emoji match “${query}”`,
  results: (count) => `${count} result${count === 1 ? "" : "s"}`,
  loading: "Loading emoji",
  pick: "Pick an emoji",
};
