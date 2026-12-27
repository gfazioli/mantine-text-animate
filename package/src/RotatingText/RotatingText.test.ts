import postcss, { type AtRule, type Rule } from 'postcss';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ANIMATIONS = ['slideUp', 'slideDown', 'fade', 'blur', 'blurUp', 'blurDown'];
const CLASS_NAMES = ['entering', 'exiting'];
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const root = postcss.parse(readFileSync(join(__dirname, 'RotatingText.module.css'), 'utf8'));

interface Target {
  classNames: string[];
  attributes: Record<string, string>;
}

interface DeclarationCandidate {
  value: string;
  important: boolean;
  /** (0, b, 0) specificity: classes and attribute selectors share the b column */
  specificity: number;
  order: number;
  reducedMotion: boolean;
}

function isReducedMotion(rule: Rule): boolean {
  const parent = rule.parent as AtRule | undefined;
  return parent?.type === 'atrule' && parent.name === 'media' && parent.params === REDUCED_MOTION;
}

function selectorSpecificity(selector: string): number {
  const withoutAttributes = selector.replace(/\[[^\]]*\]/g, '');
  if (withoutAttributes.replace(/\.[\w-]+/g, '') !== '') {
    throw new Error(`Expected a class/attribute selector, got: ${selector}`);
  }
  const classNames = withoutAttributes.match(/\.[\w-]+/g) ?? [];
  const attributes = selector.match(/\[[^\]]*\]/g) ?? [];
  return classNames.length + attributes.length;
}

function selectorMatches(selector: string, target: Target): boolean {
  selectorSpecificity(selector);
  for (const attribute of selector.match(/\[[^\]]*\]/g) ?? []) {
    const match = attribute.match(/^\[([\w-]+)(?:=['"]?([^\]'"]*)['"]?)?\]$/);
    if (!match) {
      throw new Error(`Unexpected attribute selector: ${attribute}`);
    }
    const [, name, value] = match;
    if (!(name in target.attributes)) return false;
    if (value !== undefined && target.attributes[name] !== value) return false;
  }
  const classNames = (selector.replace(/\[[^\]]*\]/g, '').match(/\.[\w-]+/g) ?? []).map((name) =>
    name.slice(1)
  );
  return classNames.every((name) => target.classNames.includes(name));
}

/** Candidates for a property in cascade order: important, specificity, then source order. */
function declarationCandidates(
  target: Target,
  property: string,
  reducedMotion: boolean
): DeclarationCandidate[] {
  const candidates: DeclarationCandidate[] = [];
  let position = 0;

  root.walkDecls(property, (declaration) => {
    position += 1;
    const parentNode = declaration.parent;
    if (!parentNode || parentNode.type !== 'rule') return;
    const rule = parentNode as Rule;

    const parent = rule.parent as AtRule | undefined;
    if (parent?.type === 'atrule' && parent.name !== 'media') return;

    const inReducedMotion = isReducedMotion(rule);
    if (inReducedMotion && !reducedMotion) return;

    const matching = rule.selectors.filter((selector) => selectorMatches(selector, target));
    if (matching.length === 0) return;

    candidates.push({
      value: declaration.value,
      important: Boolean(declaration.important),
      specificity: Math.max(...matching.map(selectorSpecificity)),
      order: position,
      reducedMotion: inReducedMotion,
    });
  });

  return candidates.sort(
    (a, b) =>
      Number(b.important) - Number(a.important) ||
      b.specificity - a.specificity ||
      b.order - a.order
  );
}

const target = (className: string, animation: string): Target => ({
  classNames: [className],
  attributes: { 'data-rotating-text-animation': animation },
});

const winningDeclaration = (t: Target, property: string, reducedMotion: boolean) =>
  declarationCandidates(t, property, reducedMotion)[0];

describe('RotatingText.module.css', () => {
  it.each(ANIMATIONS)('keeps the %s transition animation without reduced motion', (animation) => {
    for (const className of CLASS_NAMES) {
      const winner = winningDeclaration(target(className, animation), 'animation', false);
      expect(winner).toMatchObject({ reducedMotion: false });
      expect(winner?.value).toMatch(/^rotate-(in|out)-/);
    }
  });

  it.each(ANIMATIONS)('swaps without the %s animation under reduced motion', (animation) => {
    for (const className of CLASS_NAMES) {
      const winner = winningDeclaration(target(className, animation), 'animation', true);
      expect(winner).toMatchObject({ value: 'none', reducedMotion: true });
    }
  });

  it('gives the reduced-motion rule at least the specificity of the rules it overrides', () => {
    for (const animation of ANIMATIONS) {
      for (const className of CLASS_NAMES) {
        const candidates = declarationCandidates(target(className, animation), 'animation', true);
        const animationRule = candidates.find((candidate) => !candidate.reducedMotion);
        const reducedMotionRule = candidates.find((candidate) => candidate.reducedMotion);
        expect(reducedMotionRule).toBeDefined();
        expect(reducedMotionRule!.specificity).toBeGreaterThanOrEqual(animationRule!.specificity);
      }
    }
  });

  it('hides the leaving word under reduced motion', () => {
    const exiting = target('exiting', 'slideUp');
    const entering = target('entering', 'slideUp');

    expect(winningDeclaration(exiting, 'display', true)).toMatchObject({
      value: 'none',
      reducedMotion: true,
    });
    expect(winningDeclaration(entering, 'display', true)?.value).toBe('inline-block');
    expect(winningDeclaration(exiting, 'display', false)).toMatchObject({
      value: 'inline-block',
      reducedMotion: false,
    });
  });
});
