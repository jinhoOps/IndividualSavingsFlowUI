/// <reference types="node" />

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const base = 'https://jinhoops.github.io/IndividualSavingsFlowUI/';
it.each(['', 'apps/main/', 'apps/simulation/', 'apps/portfolio/', 'apps/lounge/', 'apps/share/'])(
  '%sindex.html carries complete link preview metadata',
  async (path) => {
    const html = await readFile(resolve(process.cwd(), path, 'index.html'), 'utf8');
    const property = (name: string) => html.match(new RegExp(`<meta property="og:${name}" content="([^"]+)" />`))?.[1];
    expect(property('type')).toBe('website');
    expect(property('title')).toBeTruthy();
    expect(property('description')).toBeTruthy();
    expect(property('image')).toBe(`${base}icons/icon-512.png`);
    expect(property('url')).toBe(`${base}${path}`);
    expect(property('locale')).toBe('ko_KR');
    expect(html.match(/property="og:/g)).toHaveLength(6);
  },
);
