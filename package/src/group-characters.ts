export interface CharacterGroup {
  characters: string[];

  /** Position of the first character in the text: the stagger delay follows it */
  start: number;

  /** `false` for a space, which stays between the groups */
  word: boolean;
}

// The no-break spaces and hyphen and the word joiner keep their neighbours together
const NO_BREAK = '\u00A0\u2007\u202F\u2011\u2060';

// Han, kana, Hangul syllables, full-width forms and emoji: plain text breaks a line around each
const IDEOGRAPH =
  /[\u2E80-\u9FFF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{1F000}-\u{1FAFF}\u{20000}-\u{3FFFF}]/u;

// A line never starts with these: closing punctuation and, as in Safari and Firefox, small kana
// and the prolonged sound mark
const NEVER_STARTS_LINE = new RegExp(
  `[${NO_BREAK}` +
    '\\p{Pe},.!?:;%\'"\u2019\u201D\u2026\u2025\u2013\\-' +
    '、。，．・：；？！％｡､･/〜～' +
    '々〻ーヽヾゝゞ゛゜ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ\uFF67-\uFF70]',
  'u'
);

// A line never ends with these: opening punctuation and currency signs
const NEVER_ENDS_LINE = new RegExp(`[${NO_BREAK}\\p{Ps}'"$¥\u2018\u201C＄￥]`, 'u');

const EM_DASH = '\u2014';

/** Whether plain text may break a line between `previous` and `next`, neither of them a space */
function canBreakBetween(beforePrevious: string | undefined, previous: string, next: string) {
  if (NEVER_ENDS_LINE.test(previous) || NEVER_STARTS_LINE.test(next)) {
    return false;
  }

  if (previous === EM_DASH || next === EM_DASH) {
    return previous !== next;
  }

  if (IDEOGRAPH.test(previous) || IDEOGRAPH.test(next)) {
    return true;
  }

  // `state-` / `of-` / `the-` / `art`, while the minus of `-5` stays with its number
  return (
    /[-\u2013\u2026]/.test(previous) &&
    beforePrevious !== undefined &&
    /[\p{L}\p{N}]/u.test(beforePrevious)
  );
}

let segmenter: Intl.Segmenter | undefined;

/**
 * The characters of a text as a reader counts them: an emoji, a flag or a letter with its accent
 * is one, however many code units it takes.
 */
export function splitCharacters(text: string): string[] {
  if (typeof Intl === 'undefined' || !Intl.Segmenter) {
    return Array.from(text);
  }

  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

/**
 * Groups the characters of a text so that the only places where a line can break are the ones
 * plain text has. Each character is an inline-block of its own when it is animated, and the
 * browser may break a line between any two of those.
 */
export function groupCharacters(characters: string[]): CharacterGroup[] {
  const groups: CharacterGroup[] = [];

  characters.forEach((character, index) => {
    const word = !/\s/.test(character) || NO_BREAK.includes(character);
    const group = groups[groups.length - 1];

    if (
      word &&
      group?.word &&
      !canBreakBetween(characters[index - 2], characters[index - 1], character)
    ) {
      group.characters.push(character);
    } else {
      groups.push({ characters: [character], start: index, word });
    }
  });

  return groups;
}
