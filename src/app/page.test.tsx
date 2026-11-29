// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import Home from './page';
import { GalleryGroup } from './GalleryGroup';
import { galleryGroups } from '@/lib/piece/thumbnails';
import { SITE_DESCRIPTION } from '@/lib/site';

afterEach(cleanup);

describe('gallery page', () => {
  it('shows one labelled group per piece, links in tab order primary → follow-ups → open', () => {
    render(<Home />);
    const groups = galleryGroups();
    expect(groups.length).toBeGreaterThan(1);
    const articles = screen.getAllByRole('article');
    expect(articles).toHaveLength(groups.length);

    for (const [k, g] of groups.entries()) {
      const article = articles[k];
      expect(within(article).getByRole('heading', { level: 2 }).textContent).toBe(g.title);
      expect(article.getAttribute('aria-labelledby')).toBe(within(article).getByRole('heading').id);

      const links = within(article).getAllByRole('link');
      expect(links.map((l) => l.textContent)).toEqual([
        `${g.title} — featured`,
        ...g.followUps.map((_, j) => `${g.title} — variation ${j + 2}`),
        expect.stringMatching(/^Open piece/),
      ]);
      expect(links.map((l) => l.getAttribute('href'))).toEqual([
        g.primary.href, ...g.followUps.map((f) => f.href), g.primary.href,
      ]);
      expect(within(article).getByText(`v${g.version} · ${1 + g.followUps.length} variations`)).toBeTruthy();
      if (g.description) expect(within(article).getByText(g.description)).toBeTruthy();

      // Never crop: every image is contained in a box of the piece's aspect.
      for (const img of within(article).getAllByRole('presentation', { hidden: true })) {
        expect(img.className).toContain('object-contain');
        expect(img.className).not.toMatch(/scale|object-cover/);
      }
    }
  });

  it.each([1, 2, 4, 5, 6, 12])('a group of %s shows every image once, in order', (n) => {
    const [g] = galleryGroups();
    const item = (k: number) => ({ ...g.primary, code: `c${k}`, href: `/art/x?g=c${k}` });
    render(<GalleryGroup group={{ ...g, primary: item(0), followUps: Array.from({ length: n - 1 }, (_, k) => item(k + 1)) }} />);
    const hrefs = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual([...Array.from({ length: n }, (_, k) => `/art/x?g=c${k}`), '/art/x?g=c0']);
    expect(screen.getByText(`v${g.version} · ${n} ${n === 1 ? 'variation' : 'variations'}`)).toBeTruthy();
  });

  it('eagerly loads only the first primary; the rest lazy-load', () => {
    render(<Home />);
    const imgs = [...document.querySelectorAll('img')];
    expect(imgs).toHaveLength(galleryGroups().reduce((n, g) => n + 1 + g.followUps.length, 0));
    expect(imgs[0].getAttribute('loading')).not.toBe('lazy');
    for (const img of imgs.slice(1)) expect(img.getAttribute('loading')).toBe('lazy');
  });

  it('leads with one quiet line, not a hero', () => {
    render(<Home />);
    expect(screen.getByText(SITE_DESCRIPTION)).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
