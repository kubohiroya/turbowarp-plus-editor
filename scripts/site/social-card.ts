/** Tags that social sites and chat apps read to show a card for a link. They run no scripts, so the card is static. */
export const siteURL = 'https://kubohiroya.github.io/turbowarp-plus-editor/';
const image = `${siteURL}assets/social-card.png`;
const description = 'AIや人が直したScratchのブロックを、変更前と変更後で見比べて確かめられるエディター。ブラウザーですぐに試せます。';

const tags = (page: string, title: string) => ({
    property: {
        'og:type': 'website',
        'og:site_name': 'TurboWarp Plus Editor',
        'og:title': title,
        'og:description': description,
        // The editor is also shared with a project in its query. A canonical `og:url` would send those links here instead.
        ...page && {'og:url': page},
        'og:image': image,
        'og:image:type': 'image/png',
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': '同じスクリプトの変更前と変更後のブロックを左右に並べた、TurboWarp Plus Editorの差分画面',
        'og:locale': 'ja_JP'
    },
    name: {'twitter:card': 'summary_large_image'}
});

const render = (page: string, title: string) => Object.entries(tags(page, title)).flatMap(([attribute, entries]) =>
    Object.entries(entries).map(([key, value]) => `<meta ${attribute}="${key}" content="${value}">`)).join('\n  ');

export const landingSocialCard = () => render(siteURL, 'TurboWarp Plus Editor — Scratchのブロックを差分で確かめる');
export const editorSocialCard = () => render('', 'TurboWarp Plus Editorで作品を開く');
