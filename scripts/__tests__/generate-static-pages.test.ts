import { afterAll, describe, expect, it } from 'vitest';
// Bare node builtins: the repo's ambient-shim convention (see
// scripts/__tests__/check-version-tag.test.ts). scripts/ is vitest-only.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';

const ROOT = resolve(__dirname, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'generate-static-pages.mjs');
const roots: string[] = [];

const run = (root: string, ...args: string[]) =>
  spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'static-pages-'));
  roots.push(root);
  const guide = join(root, 'docs', 'user-guide');
  mkdirSync(guide, { recursive: true });
  mkdirSync(join(root, 'public'), { recursive: true });
  writeFileSync(
    join(guide, 'README.md'),
    '<!-- site-pointer -->\nThis guide is also published at https://www.mermaidstudio.net/docs/\n<!-- /site-pointer -->\n\n# Guide\n\n## Getting Started\n\nSee the [quick start](./quick-start.md) and [tutorial 2](./tutorials.md#tutorial-2-b-things).\n\n![shot](./images/missing.png)\n'
  );
  writeFileSync(
    join(guide, 'quick-start.md'),
    '# Quick Start\n\nStart here. Read the [API docs](../api/README.md).\n'
  );
  writeFileSync(
    join(guide, 'tutorials.md'),
    '# Tutorials\n\nIntro paragraph for all tutorials.\n\n## Tutorial 1: A things\n\n### Goal: Build the A diagram\n\n---\n\nFirst body.\n\n### Step one\n\nDo it.\n\n## Tutorial 2: B things\n\n---\n\nSecond body.\n\n```mermaid\nA[<b>x</b>]\n```\n\n## Conclusion\n\nClosing words.\n'
  );
  return root;
}

const read = (root: string, rel: string) => readFileSync(join(root, 'public', rel), 'utf8');

afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

describe('generate-static-pages (fixture repo)', () => {
  it('writes one page per manifest entry with a matching canonical', () => {
    const root = fixture();
    const res = run(root);
    expect(res.status, res.stderr).toBe(0);
    const expected: [string, string][] = [
      ['docs/index.html', '/docs/'],
      ['docs/quick-start.html', '/docs/quick-start'],
      ['docs/tutorials/index.html', '/docs/tutorials/'],
      ['docs/tutorials/tutorial-1-a-things.html', '/docs/tutorials/tutorial-1-a-things'],
      ['docs/tutorials/tutorial-2-b-things.html', '/docs/tutorials/tutorial-2-b-things'],
    ];
    for (const [file, path] of expected) {
      expect(existsSync(join(root, 'public', file)), file).toBe(true);
      expect(read(root, file)).toContain(
        `<link rel="canonical" href="https://www.mermaidstudio.net${path}">`
      );
    }
  });

  it('keeps the tutorials intro on the tutorials index and the conclusion on the last tutorial', () => {
    const root = fixture();
    run(root);
    expect(read(root, 'docs/tutorials/index.html')).toContain('Intro paragraph for all tutorials.');
    expect(read(root, 'docs/tutorials/tutorial-2-b-things.html')).toContain('Closing words.');
    expect(read(root, 'docs/tutorials/tutorial-1-a-things.html')).not.toContain('Closing words.');
  });

  it('promotes the tutorial heading to the page h1 and shifts sub-headings up one level', () => {
    const root = fixture();
    run(root);
    const page = read(root, 'docs/tutorials/tutorial-1-a-things.html');
    expect(page).toMatch(/<h1[^>]*>Tutorial 1: A things<\/h1>/);
    expect(page).toMatch(/<h2[^>]*>Step one<\/h2>/);
  });

  it('rewrites user-guide links, sends developer-doc links to GitHub Pages, drops missing images', () => {
    const root = fixture();
    const res = run(root);
    const index = read(root, 'docs/index.html');
    expect(index).toContain('href="https://www.mermaidstudio.net/docs/quick-start"');
    expect(index).toContain('href="https://www.mermaidstudio.net/docs/tutorials/tutorial-2-b-things"');
    expect(index).not.toContain('<img');
    expect(res.stdout + res.stderr).toContain('missing.png');
    expect(read(root, 'docs/quick-start.html')).toContain(
      'href="https://catfoxvoyager.github.io/MermaidStudio/api/README.md"'
    );
  });

  it('strips the site-pointer block from the generated index', () => {
    const root = fixture();
    run(root);
    expect(read(root, 'docs/index.html')).not.toContain('also published at');
  });

  it('renders mermaid blocks as escaped code', () => {
    const root = fixture();
    run(root);
    const page = read(root, 'docs/tutorials/tutorial-2-b-things.html');
    expect(page).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(page).not.toContain('<b>x</b>');
  });

  it('is byte-identical when run twice on unchanged sources', () => {
    const root = fixture();
    run(root);
    const before = read(root, 'docs/quick-start.html');
    run(root);
    expect(read(root, 'docs/quick-start.html')).toBe(before);
  });

  it('keeps the committed dateModified when only the date would change', () => {
    const root = fixture();
    run(root);
    const file = join(root, 'public', 'docs', 'quick-start.html');
    const old = readFileSync(file, 'utf8').replace(
      /"dateModified": "\d{4}-\d{2}-\d{2}"/,
      '"dateModified": "2020-01-02"'
    );
    writeFileSync(file, old);
    expect(run(root, '--check').status).toBe(0);
    run(root);
    expect(readFileSync(file, 'utf8')).toContain('"dateModified": "2020-01-02"');
  });

  it('--check fails and names the stale page after a source edit', () => {
    const root = fixture();
    run(root);
    expect(run(root, '--check').status).toBe(0);
    writeFileSync(join(root, 'docs', 'user-guide', 'quick-start.md'), '# Quick Start\n\nChanged.\n');
    const res = run(root, '--check');
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toContain('docs/quick-start.html');
  });

  it('treats a CRLF checkout of an unchanged page as up to date', () => {
    const root = fixture();
    run(root);
    const file = join(root, 'public', 'docs', 'quick-start.html');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
    expect(run(root, '--check').status).toBe(0);
  });

  it('--check fails on an orphan page and a normal run removes it', () => {
    const root = fixture();
    run(root);
    writeFileSync(join(root, 'public', 'docs', 'tutorials', 'old-slug.html'), 'stale');
    expect(run(root, '--check').status).toBe(1);
    run(root);
    expect(readdirSync(join(root, 'public', 'docs', 'tutorials'))).not.toContain('old-slug.html');
  });

  it('describes a tutorial by its Goal line, else by its first prose paragraph (never a rule or code)', () => {
    const root = fixture();
    run(root);
    const desc = (rel: string) =>
      read(root, rel).match(/<meta name="description" content="([^"]*)">/)?.[1] ?? '';
    expect(desc('docs/tutorials/tutorial-1-a-things.html')).toContain('Build the A diagram');
    expect(desc('docs/tutorials/tutorial-2-b-things.html')).toBe('Second body.');
  });

  it('lists every tutorial with its description on the tutorials index', () => {
    const root = fixture();
    run(root);
    expect(read(root, 'docs/tutorials/index.html')).toContain('Build the A diagram');
  });

  it('emits TechArticle + BreadcrumbList JSON-LD and stays zero-JS', () => {
    const root = fixture();
    run(root);
    const page = read(root, 'docs/quick-start.html');
    expect(page).toContain('"@type": "TechArticle"');
    expect(page).toContain('"@type": "BreadcrumbList"');
    const scripts = page.match(/<script[^>]*>/g) ?? [];
    for (const s of scripts) expect(s).toBe('<script type="application/ld+json">');
  });

  it('escapes headings and Goal lines everywhere they are reused (lists, breadcrumb, pager, JSON-LD)', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'docs', 'user-guide', 'tutorials.md'),
      '# Tutorials\n\nIntro.\n\n## Tutorial 1: Q&A <img src=x onerror=alert(1)>\n\n### Goal: x </script><script>alert(1)</script>\n\nBody.\n\n## Tutorial 2: B\n\nMore.\n'
    );
    expect(run(root).status).toBe(0);
    const pages = [
      'docs/index.html',
      'docs/tutorials/index.html',
      'docs/tutorials/tutorial-2-b.html',
      ...readdirSync(join(root, 'public', 'docs', 'tutorials')).map(f => `docs/tutorials/${f}`),
    ];
    for (const rel of pages) {
      const page = read(root, rel);
      expect(page, rel).not.toContain('<img src=x');
      expect(page, rel).not.toContain('<script>alert');
      const scripts = page.match(/<script\b[^>]*>/g) ?? [];
      for (const s of scripts) expect(s, rel).toBe('<script type="application/ld+json">');
      for (const m of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        expect(() => JSON.parse(m[1]), rel).not.toThrow();
      }
    }
  });

  it('puts the /docs/ page list after the guide title, not above the h1', () => {
    const root = fixture();
    run(root);
    const index = read(root, 'docs/index.html');
    expect(index.indexOf('<h1')).toBeGreaterThan(-1);
    expect(index.indexOf('<h1')).toBeLessThan(index.indexOf('Documentation pages'));
  });

  it('only emits a BreadcrumbList with at least two items', () => {
    const root = fixture();
    run(root);
    for (const rel of ['docs/index.html', 'docs/quick-start.html', 'docs/tutorials/tutorial-1-a-things.html']) {
      for (const m of read(root, rel).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        const block = JSON.parse(m[1]);
        if (block['@type'] === 'BreadcrumbList') expect(block.itemListElement.length, rel).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('tracks code fences by CommonMark rules (a longer outer fence holds a shorter inner one)', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'docs', 'user-guide', 'tutorials.md'),
      '# Tutorials\n\nIntro.\n\n## Tutorial 1: Fences\n\nBody.\n\n````md\n```mermaid\nA\n````\n\n### After the fence\n\nText.\n'
    );
    run(root);
    expect(read(root, 'docs/tutorials/tutorial-1-fences.html')).toMatch(/<h2 id="after-the-fence">After the fence<\/h2>/);
  });
});

/** French guide next to the English one (docs/user-guide/fr/). */
function frFixture(): string {
  const root = fixture();
  const fr = join(root, 'docs', 'user-guide', 'fr');
  mkdirSync(fr, { recursive: true });
  writeFileSync(
    join(fr, 'README.md'),
    "<!-- site-pointer -->\nCe guide est aussi publié sur https://www.mermaidstudio.net/fr/docs/\n<!-- /site-pointer -->\n\n# Guide\n\n## Premiers pas\n\nVoir le [démarrage rapide](./quick-start.md) et le [tutoriel 2](./tutorials.md#tutoriel-2--les-choses-b).\n"
  );
  writeFileSync(join(fr, 'quick-start.md'), '# Démarrage rapide\n\nCommencez ici. Lisez la [doc API](../../api/README.md).\n');
  writeFileSync(
    join(fr, 'tutorials.md'),
    "# Tutoriels\n\nIntroduction de tous les tutoriels.\n\n## Tutoriel 1 : Les choses A\n\n### Objectif : Créer le diagramme A\n\nPremier corps.\n\n## Tutoriel 2 : Les choses B\n\nDeuxième corps.\n\n## Conclusion\n\nMots de la fin.\n"
  );
  return root;
}

describe('generate-static-pages: French guide', () => {
  const alternates = (page: string) =>
    [...page.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(m => [m[1], m[2]]);

  it('publishes the French guide under /fr/docs/ with French, accent-free slugs', () => {
    const root = frFixture();
    const res = run(root);
    expect(res.status, res.stderr).toBe(0);
    const expected: [string, string][] = [
      ['fr/docs/index.html', '/fr/docs/'],
      ['fr/docs/demarrage-rapide.html', '/fr/docs/demarrage-rapide'],
      ['fr/docs/tutoriels/index.html', '/fr/docs/tutoriels/'],
      ['fr/docs/tutoriels/tutoriel-1-les-choses-a.html', '/fr/docs/tutoriels/tutoriel-1-les-choses-a'],
      ['fr/docs/tutoriels/tutoriel-2-les-choses-b.html', '/fr/docs/tutoriels/tutoriel-2-les-choses-b'],
    ];
    for (const [file, path] of expected) {
      expect(existsSync(join(root, 'public', file)), file).toBe(true);
      const page = read(root, file);
      expect(page).toContain('<html lang="fr"');
      expect(page).toContain(`<link rel="canonical" href="https://www.mermaidstudio.net${path}">`);
    }
  });

  it('pairs every English docs page with its French counterpart through hreflang', () => {
    const root = frFixture();
    run(root);
    const pairs: [string, string, string, string][] = [
      ['docs/index.html', 'fr/docs/index.html', '/docs/', '/fr/docs/'],
      ['docs/quick-start.html', 'fr/docs/demarrage-rapide.html', '/docs/quick-start', '/fr/docs/demarrage-rapide'],
      ['docs/tutorials/index.html', 'fr/docs/tutoriels/index.html', '/docs/tutorials/', '/fr/docs/tutoriels/'],
      [
        'docs/tutorials/tutorial-2-b-things.html',
        'fr/docs/tutoriels/tutoriel-2-les-choses-b.html',
        '/docs/tutorials/tutorial-2-b-things',
        '/fr/docs/tutoriels/tutoriel-2-les-choses-b',
      ],
    ];
    const site = 'https://www.mermaidstudio.net';
    for (const [enFile, frFile, enPath, frPath] of pairs) {
      const want = [
        ['en', site + enPath],
        ['fr', site + frPath],
        ['x-default', site + enPath],
      ];
      expect(alternates(read(root, enFile)), enFile).toEqual(want);
      expect(alternates(read(root, frFile)), frFile).toEqual(want);
      expect(read(root, enFile)).toContain(`<a href="${frPath}" hreflang="fr" lang="fr">Français</a>`);
      expect(read(root, frFile)).toContain(`<a href="${enPath}" hreflang="en" lang="en">English</a>`);
    }
  });

  it('resolves French guide links to French pages, French anchors included', () => {
    const root = frFixture();
    run(root);
    const index = read(root, 'fr/docs/index.html');
    expect(index).toContain('href="https://www.mermaidstudio.net/fr/docs/demarrage-rapide"');
    expect(index).toContain('href="https://www.mermaidstudio.net/fr/docs/tutoriels/tutoriel-2-les-choses-b"');
    expect(index).not.toContain('aussi publié sur');
    expect(read(root, 'fr/docs/demarrage-rapide.html')).toContain(
      'href="https://catfoxvoyager.github.io/MermaidStudio/api/README.md"'
    );
  });

  it('localizes navigation, breadcrumbs, lists and descriptions', () => {
    const root = frFixture();
    run(root);
    const tut = read(root, 'fr/docs/tutoriels/tutoriel-1-les-choses-a.html');
    expect(tut).toMatch(/<h1[^>]*>Tutoriel 1 : Les choses A<\/h1>/);
    expect(tut).toContain('<a href="/fr/docs/">Documentation</a> › <a href="/fr/docs/tutoriels/">Tutoriels</a>');
    expect(tut).toContain('<a href="/fr/docs/">Documentation</a>\n');
    expect(tut).toMatch(/<meta name="description" content="Créer le diagramme A\. [^"]+">/);
    expect(tut).toContain('"inLanguage": "fr"');
    expect(tut).not.toContain('Mots de la fin.');
    expect(read(root, 'fr/docs/tutoriels/tutoriel-2-les-choses-b.html')).toContain('Mots de la fin.');
    expect(read(root, 'fr/docs/tutoriels/index.html')).toContain('Tous les tutoriels');
    expect(read(root, 'fr/docs/index.html')).toContain('Pages de la documentation');
  });

  it('--check fails on an orphan French page and a normal run removes it', () => {
    const root = frFixture();
    run(root);
    writeFileSync(join(root, 'public', 'fr', 'docs', 'tutoriels', 'ancien.html'), 'stale');
    expect(run(root, '--check').status).toBe(1);
    run(root);
    expect(readdirSync(join(root, 'public', 'fr', 'docs', 'tutoriels'))).not.toContain('ancien.html');
  });
});

describe('committed /docs/ output', () => {
  it('is up to date with docs/user-guide (run `pnpm run pages` after editing the guide)', () => {
    const res = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8', cwd: ROOT });
    expect(res.status, res.stdout + res.stderr).toBe(0);
  });

  it('keeps every generated <title> within 60 characters (search results truncate longer ones)', () => {
    const walk = (dir: string): string[] =>
      (readdirSync(dir, { withFileTypes: true }) as { name: string; isDirectory(): boolean }[]).flatMap(e =>
        e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []
      );
    const files = [
      ...walk(join(ROOT, 'public', 'docs')),
      ...walk(join(ROOT, 'public', 'fr', 'docs')),
      join(ROOT, 'public', 'about.html'),
      join(ROOT, 'public', 'fr', 'a-propos.html'),
    ];
    for (const f of files) {
      const title = readFileSync(f, 'utf8').match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
      expect(title.length, `${f}: "${title}"`).toBeLessThanOrEqual(60);
    }
  });

  it('ships the French guide with one page per English page (same tutorials, same order)', () => {
    const count = (dir: string) => readdirSync(join(ROOT, 'public', ...dir.split('/'))).filter(f => f.endsWith('.html')).length;
    expect(count('fr/docs/tutoriels')).toBe(count('docs/tutorials'));
    expect(count('fr/docs')).toBe(count('docs'));
  });

  it('has no broken in-page anchor or internal page link (translated anchors included)', () => {
    const walk = (dir: string): string[] =>
      (readdirSync(dir, { withFileTypes: true }) as { name: string; isDirectory(): boolean }[]).flatMap(e =>
        e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []
      );
    const broken: string[] = [];
    for (const f of [...walk(join(ROOT, 'public', 'docs')), ...walk(join(ROOT, 'public', 'fr', 'docs'))]) {
      const html = readFileSync(f, 'utf8');
      const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
      for (const m of html.matchAll(/href="#([^"]+)"/g)) {
        if (!ids.has(decodeURIComponent(m[1]))) broken.push(`${f} #${m[1]}`);
      }
      for (const m of html.matchAll(/href="(?:https:\/\/www\.mermaidstudio\.net)?(\/(?:fr\/)?docs\/[^"#]*)/g)) {
        const file = m[1].endsWith('/') ? `${m[1]}index.html` : `${m[1]}.html`;
        if (!existsSync(join(ROOT, 'public', file))) broken.push(`${f} ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });
});
