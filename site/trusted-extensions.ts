/** Only the distribution's trust history feeds Loader. The library reads the current catalog. */
import {parseExtensionCatalog} from '@kubohiroya/turbowarp-extension-security-dialog';
import {createTrustedCatalog, listTrustedDigests} from '@kubohiroya/turbowarp-extension-loader/catalog-trust';
import {plusTrustHistory} from './plus-catalog.ts';

export {listTrustedDigests} from '@kubohiroya/turbowarp-extension-loader/catalog-trust';
export const createPlusTrustedCatalog = ({readCatalog = async signal => (await plusTrustHistory.read(signal)).catalog,
    timeoutMs = 15000} = {}) => createTrustedCatalog({readCatalog, parseCatalog: parseExtensionCatalog, timeoutMs});
export const plusTrustedCatalog = createPlusTrustedCatalog();
export const plusTrustedExtensions = Object.freeze({
    catalog: plusTrustedCatalog,
    listDigests: manifest => listTrustedDigests(plusTrustedCatalog, manifest)
});
