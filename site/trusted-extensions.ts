/** The host selects its npm scope. Loader validates the exact release against the approved entry point. */
import {parseExtensionCatalog} from '@kubohiroya/turbowarp-extension-security-dialog';
import {createTrustedCatalog, listTrustedDigests} from '@kubohiroya/turbowarp-extension-loader/catalog-trust';
import {plusCatalog} from './plus-catalog.ts';

export {listTrustedDigests} from '@kubohiroya/turbowarp-extension-loader/catalog-trust';
export const createPlusTrustedCatalog = ({readCatalog = async signal => (await plusCatalog.read(signal)).catalog,
    timeoutMs = 15000} = {}) => createTrustedCatalog({
    readCatalog,
    parseCatalog: parseExtensionCatalog,
    releases: {scope: '@kubohiroya'},
    timeoutMs
});
export const plusTrustedCatalog = createPlusTrustedCatalog();
export const plusTrustedExtensions = Object.freeze({
    catalog: plusTrustedCatalog,
    listDigests: manifest => listTrustedDigests(plusTrustedCatalog, manifest)
});

/** Where the catalog has an extension now, or undefined when it does not list it. */
export const catalogExtensionUrl = async (id: string, readCatalog = async (signal: AbortSignal) => (await plusCatalog.read(signal)).catalog) =>
    parseExtensionCatalog(await readCatalog(AbortSignal.timeout(15000))).find(entry => entry.id === id)?.url;
