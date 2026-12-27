import postcss from 'postcss';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = postcss.parse(readFileSync(join(__dirname, 'RotatingText.module.css'), 'utf8'));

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

describe('RotatingText.module.css layout', () => {
  it('puts both words in one grid cell so the root is as wide as the wider word', () => {
    expect(declarationsFor('.root').display).toBe('inline-grid');

    for (const selector of ['.text', '.exiting', '.entering']) {
      expect(declarationsFor(selector)['grid-area']).toBe('1 / 1');
    }
  });

  it('keeps the exiting word in flow so it is not clipped to the entering word width', () => {
    const exiting = declarationsFor('.exiting');

    expect(exiting.position).toBeUndefined();
    expect(exiting.left).toBeUndefined();
    expect(exiting.display).toBe('inline-block');
  });
});
