import { groupCharacters, splitCharacters } from './group-characters';

/** The groups of a text, a `|` wherever a line may break. A space hangs at the end of its line. */
const breaks = (text: string) =>
  groupCharacters(splitCharacters(text))
    .map(({ characters }) => characters.join(''))
    .join('|');

describe('groupCharacters', () => {
  // Each expected value is where Chromium, Safari and Firefox break the same plain text in a box
  // of no width, except small kana, where Chromium alone also breaks
  it.each([
    ['Bake real bread', 'Bake| |real| |bread'],
    ['a state-of-the-art library', 'a| |state-|of-|the-|art| |library'],
    ['covid-19', 'covid-|19'],
    ['1990–2000', '1990–|2000'],
    ['rock—roll', 'rock|—|roll'],
    ['e-mail, (well-known)', 'e-|mail,| |(well-|known)'],
    ['it is -5 now', 'it| |is| |-5| |now'],
    ['(-5)', '(-5)'],
    ['بيت-كبير по-русски', 'بيت-|كبير| |по-|русски'],
    ['one\u00A0two three', 'one\u00A0two| |three'],
    ['中文，测试。好', '中|文，|测|试。|好'],
    ['（一）二《书》名', '（一）|二|《书》|名'],
    ['中Mantine文', '中|Mantine|文'],
    ['价格$5元，100%的', '价|格|$5|元，|100%|的'],
    ['一——二', '一|——|二'],
    ['你……好，wait…what', '你……|好，|wait…|what'],
    ['東京〜大阪/京都', '東|京〜|大|阪/|京|都'],
    ['一\u00A0二\u2060三\u2011四', '一\u00A0二\u2060三\u2011四'],
    ['サーバー', 'サー|バー'],
    ['きょう', 'きょ|う'],
    ['안녕 가(나)', '안|녕| |가|(나)'],
    ['Hi👋🏽there 🇮🇹🇫🇷', 'Hi|👋🏽|there| |🇮🇹|🇫🇷'],
    ['𠮷野家', '𠮷|野|家'],
  ])('breaks %j where plain text does', (text, expected) => {
    expect(breaks(text)).toBe(expected);
  });

  it('keeps the position of each group in the text', () => {
    expect(groupCharacters(['a', 'b', ' ', 'c'])).toEqual([
      { characters: ['a', 'b'], start: 0, word: true },
      { characters: [' '], start: 2, word: false },
      { characters: ['c'], start: 3, word: true },
    ]);
  });
});

describe('splitCharacters', () => {
  it.each([
    ['a👋b', ['a', '👋', 'b']],
    ['👍🏽👨‍👩‍👧🇮🇹', ['👍🏽', '👨‍👩‍👧', '🇮🇹']],
    ['cafe\u0301', ['c', 'a', 'f', 'e\u0301']],
  ])('keeps the characters of %j whole', (text, expected) => {
    expect(splitCharacters(text)).toEqual(expected);
  });

  it('keeps an emoji whole where Intl.Segmenter is missing', () => {
    const { Segmenter } = Intl;
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true });

    try {
      expect(splitCharacters('a👋')).toEqual(['a', '👋']);
    } finally {
      Object.defineProperty(Intl, 'Segmenter', { value: Segmenter, configurable: true });
    }
  });
});
