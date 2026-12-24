import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {editorSocialCard, landingSocialCard} from '../../scripts/site/social-card.ts';

test('shared links carry a static card whose image has the declared size', async () => {
    for (const card of [landingSocialCard(), editorSocialCard()]) {
        for (const tag of ['og:type', 'og:title', 'og:description', 'og:image', 'og:image:alt']) assert.match(card, new RegExp(`<meta property="${tag}" content="[^"]+">`));
        assert.match(card, /<meta property="og:image" content="https:\/\/[^"]+\/assets\/social-card\.png">/);
        assert.match(card, /<meta name="twitter:card" content="summary_large_image">/);
    }
    assert.match(landingSocialCard(), /property="og:url"/);
    // An editor link names its project in the query, so it must not point readers at another page.
    assert.doesNotMatch(editorSocialCard(), /og:url/);
    const png = await fs.readFile(new URL('../../docs/landing/social-card.png', import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const landing = await fs.readFile(new URL('../../docs/landing/index.html', import.meta.url), 'utf8');
    assert.ok(landing.indexOf('{{socialCard}}') < landing.indexOf('</head>') && landing.includes('{{socialCard}}'));
});
