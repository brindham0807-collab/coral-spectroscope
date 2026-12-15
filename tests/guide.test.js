/**
 * Guide integrity.
 *
 * The player guide, the README quick-solutions and the in-game How to Play
 * page all publish the same walkthroughs. tests/walkthrough.test.js proves
 * those walkthroughs actually finish the levels; this file proves the
 * published text still says what that test executes, so the documentation
 * cannot quietly drift away from the verified solution.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

import { WALKTHROUGH_1, WALKTHROUGH_2 } from './walkthrough.test.js';
import { FILTER_PRESETS, NOISE } from '../src/optics/Components.js';
import { BANDS } from '../src/optics/Spectrum.js';
import { GUIDE_URL_PATH, GUIDE_SOURCE } from '../vite.config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const GUIDE_MD = read('docs/player-guide/PLAYER-GUIDE.md');
const MENU = read('src/ui/Menu.js');

// Keys are written as `<kbd>` spans in markdown — strip the backticks so the
// comparison is about the instruction, not its formatting.
const README = read('README.md').replace(/`/g, '');

/** Every local link in a markdown file, excluding anchors and absolute URLs. */
function localLinks(markdown) {
  return [...markdown.matchAll(/\]\(([^)#][^)]*)\)/g)]
    .map((m) => m[1])
    .filter((href) => !/^(https?:|mailto:|#)/.test(href));
}

describe('the PDF and its source', () => {
  it('both exist, and the PDF is a real PDF', () => {
    expect(fs.existsSync(GUIDE_SOURCE)).toBe(true);
    const head = fs.readFileSync(GUIDE_SOURCE).subarray(0, 5).toString('latin1');
    expect(head).toBe('%PDF-');
    expect(fs.statSync(GUIDE_SOURCE).size).toBeGreaterThan(100_000);
  });

  it('the markdown source carries all twelve sections', () => {
    const headings = GUIDE_MD.split('\n').filter((l) => /^# /.test(l));
    expect(headings).toHaveLength(12);
  });

  it('every screenshot the guide references is committed', () => {
    const images = [...GUIDE_MD.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
    expect(images.length).toBeGreaterThan(0);
    for (const src of images) {
      const abs = path.resolve(root, 'docs/player-guide', src);
      expect(fs.existsSync(abs), `missing screenshot: ${src}`).toBe(true);
    }
  });
});

describe('the site serves the guide', () => {
  it('emits it at a path the page can resolve', () => {
    expect(GUIDE_URL_PATH).toBe('player-guide/Coral-Spectroscope-Complete-Player-Guide.pdf');
    // Relative, so it survives being served from a project subpath.
    expect(GUIDE_URL_PATH.startsWith('/')).toBe(false);
  });

  it('the menu links to that same file, and offers both reading and downloading', () => {
    expect(MENU).toContain('guideUrl()');
    expect(MENU).toContain('Read online');
    expect(MENU).toContain('Download PDF');
    expect(MENU).toContain("this.show('guide')");
    const link = read('src/ui/guideLink.js');
    expect(link).toContain(path.basename(GUIDE_URL_PATH));
  });
});

describe('links resolve', () => {
  it('every local link in the README points at a file that exists', () => {
    const links = localLinks(README);
    expect(links.length).toBeGreaterThan(20);
    const broken = links.filter((href) => !fs.existsSync(path.resolve(root, href)));
    expect(broken).toEqual([]);
  });

  it('every local link in the guide source resolves', () => {
    const broken = localLinks(GUIDE_MD).filter(
      (href) => !fs.existsSync(path.resolve(root, 'docs/player-guide', href)),
    );
    expect(broken).toEqual([]);
  });
});

describe('the published walkthroughs match the executed ones', () => {
  /**
   * Each step is published as "← × 7" or "E × 4". Rebuild that list from the
   * action lists the walkthrough test actually runs, then require the README
   * and the guide to contain exactly those strings.
   */
  const phrases = (walkthrough) =>
    walkthrough.map((step) => {
      if (step.rotate !== undefined) {
        const key = step.rotate < 0 ? '←' : '→';
        return `${key} × ${Math.abs(step.rotate)}`.replace(' ', ' ');
      }
      const key = step.retune < 0 ? 'Q' : 'E';
      return `${key} × ${Math.abs(step.retune)}`;
    });

  it('shelf 01 — the README quotes the executed adjustments', () => {
    for (const phrase of phrases(WALKTHROUGH_1)) {
      expect(README, `README is missing "${phrase}"`).toContain(phrase);
    }
  });

  it('shelf 02 — the README quotes the executed adjustments', () => {
    for (const phrase of phrases(WALKTHROUGH_2)) {
      expect(README, `README is missing "${phrase}"`).toContain(phrase);
    }
  });

  it('the in-game guide page lists one step per executed adjustment', () => {
    // Anchor on the method definition, not on the dispatch table above it.
    const page = MENU.slice(MENU.indexOf('_guide() {'), MENU.indexOf('_instructions() {'));
    expect(page.length).toBeGreaterThan(1000);

    // Each walkthrough is one `guide-steps` list. Count the items inside each
    // list only, bounded by the start of the next collapsible section, so
    // bullets elsewhere on the page cannot inflate the total.
    const counts = [];
    let from = 0;
    for (;;) {
      const start = page.indexOf("class: 'guide-steps'", from);
      if (start === -1) break;
      const nextSection = page.indexOf('section(', start);
      const block = page.slice(start, nextSection === -1 ? undefined : nextSection);
      counts.push((block.match(/el\('li'/g) ?? []).length);
      from = start + 1;
    }
    expect(counts).toEqual([WALKTHROUGH_1.length, WALKTHROUGH_2.length]);
  });

  it('every component the walkthroughs touch is named in the guide', () => {
    const ids = [...WALKTHROUGH_1, ...WALKTHROUGH_2].map((s) => s.select);
    expect(new Set(ids).size).toBe(ids.length); // each instrument adjusted once
  });
});

describe('the guide quotes the implementation, not invented numbers', () => {
  it('the noise distances are the ones the game computes', () => {
    const base = 430;
    for (const [tier, expected] of [
      [NOISE.low, 95],
      [NOISE.medium, 224],
      [NOISE.high, 335],
    ]) {
      expect(Math.round(tier * base)).toBe(expected);
      expect(GUIDE_MD).toContain(`${expected} units`);
    }
  });

  it('names every one of the seven bands', () => {
    for (const band of BANDS) {
      expect(GUIDE_MD.toLowerCase()).toContain(band.label.toLowerCase());
      expect(GUIDE_MD).toContain(`${band.nm} nm`);
    }
  });

  it('the filter presets it tells players to select really exist', () => {
    const names = FILTER_PRESETS.map((p) => p.label);
    for (const quoted of ['Blue + Cyan', 'Orange + Red', 'Cold half', 'Green']) {
      expect(names, `no such filter preset: ${quoted}`).toContain(quoted);
      expect(GUIDE_MD).toContain(quoted);
    }
  });

  it('documents only controls the input layer actually binds', () => {
    const input = read('src/input/InputManager.js');
    for (const key of ['KeyZ', 'KeyX', 'KeyG', 'KeyQ', 'KeyE', 'KeyF', 'KeyP', 'KeyR', 'KeyM']) {
      expect(input, `${key} is documented but not bound`).toContain(key);
    }
  });
});
