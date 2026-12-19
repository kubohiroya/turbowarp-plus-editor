/* global __TW_PLUS_LOCAL_CATALOG__ */

/**
 * The extension catalog this distribution ships.
 *
 * Which catalogs a build reads is a distribution decision: the address, whether a locally built
 * one replaces it while previewing, and which display images may be shown. The GUI fork asks for
 * this through its integration socket and parses the document itself, so nothing of the review UI
 * is needed here.
 *
 * Images are only ever the trusted build's own bytes. A project cannot contribute one, and neither
 * can the catalog's remote metadata, so they are checked here — the side that produced them —
 * rather than being taken on faith further down.
 */

export const CATALOG_URL = 'https://kubohiroya.github.io/turbowarp-plus-packages/extensions-v1.json';
export const TRUST_URL = 'https://kubohiroya.github.io/turbowarp-plus-packages/extension-trust-v1.json';

// Set by the site build only for an explicit local preview; absent in a normal distribution.
interface LocalCatalog {
    catalog: {extensions?: {id: string}[]};
    trust?: LocalCatalog['catalog'];
    icons?: Record<string, unknown>;
}
const preview: LocalCatalog | null = typeof __TW_PLUS_LOCAL_CATALOG__ === 'undefined' ? null : __TW_PLUS_LOCAL_CATALOG__ as LocalCatalog;

const DATA_SVG = /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * Keep only images this build can vouch for: an SVG data URL, for an id the catalog lists.
 * @param {object} catalog The catalog document.
 * @param {object} icons The images the preview input carried.
 * @returns {object} The images that passed.
 */
const checkedIcons = (catalog, icons) => {
    const listed = new Set((catalog?.extensions || []).map(entry => entry && entry.id));
    const checked = {};
    for (const [id, value] of Object.entries(icons || {})) {
        if (!listed.has(id) || typeof value !== 'string' || !DATA_SVG.test(value)) {
            throw new Error(`The preview supplied an image this build cannot vouch for: ${id}`);
        }
        checked[id] = value;
    }
    return checked;
};

/**
 * Fetch the distributed catalog. Credentials are omitted: this is public metadata, and sending any
 * would make the request depend on whoever is signed in.
 * @param {AbortSignal} signal Cancels the request.
 * @param {string} url The distribution's catalog or trust history.
 * @returns {Promise<object>} The catalog document.
 */
const fetchCatalog = async (signal, url) => {
    const response = await fetch(url, {signal, credentials: 'omit'});
    if (!response.ok) throw new Error(`The TurboWarp Plus catalog returned HTTP ${response.status}`);
    return response.json();
};

/**
 * Build the catalog this distribution answers with.
 * @param {object} [options] `localCatalog` and `fetch` for tests; the defaults are the real ones.
 * @returns {object} `url` and `read(signal)`.
 */
export const createPlusCatalog = ({localCatalog = preview, url = CATALOG_URL, fetchDocument = fetchCatalog} = {}) => ({
    // Null while previewing, because the document then comes from the build rather than an address.
    url: localCatalog ? null : url,
    async read (signal) {
        if (!localCatalog) return {catalog: await fetchDocument(signal, url), icons: {}};
        if (signal?.aborted) {
            throw Object.assign(new Error('Catalog loading cancelled'), {code: 'CANCELLED'});
        }
        return {catalog: localCatalog.catalog, icons: checkedIcons(localCatalog.catalog, localCatalog.icons)};
    }
});

export const plusCatalog = createPlusCatalog();
export const plusTrustHistory = createPlusCatalog({
    url: TRUST_URL,
    localCatalog: preview && {catalog: preview.trust ?? preview.catalog}
});
