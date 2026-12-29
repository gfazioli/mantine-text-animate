import postcss from 'postcss';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = postcss.parse(readFileSync(join(__dirname, 'TextAnimate.module.css'), 'utf8'));

function declarationsFor(selector: string): Record<string, string> {
  const declarations: Record<string, string> = {};

  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' || !rule.selectors.includes(selector)) return;
    rule.walkDecls((declaration) => {
      declarations[declaration.prop] = declaration.value;
    });
  });

  return declarations;
}

describe('TextAnimate.module.css layout', () => {
  it('groups each word in an inline-block without forcing nowrap, so CJK and long words can wrap', () => {
    const word = declarationsFor('.word');

    expect(word.display).toBe('inline-block');
    expect(word['white-space']).toBeUndefined();
  });

  it('keeps the spaces between words inline so a line breaks after them', () => {
    const space = declarationsFor('.segment.space');

    expect(space.display).toBe('inline');
    expect(space['white-space']).toBe('inherit');
  });
});
