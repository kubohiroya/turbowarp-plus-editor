import '@kubohiroya/turbowarp-extension-security-dialog/webpack4.css';
import {createHorizontalBlockPalette} from '@kubohiroya/turbowarp-plus-editor-code-views/horizontal-block-palette';
import styles from '@kubohiroya/turbowarp-plus-editor-code-views/horizontal-block-palette.css';
import './palette.css';
import {resources as categoryArtwork} from '@tw-plus/gui-block-category-artwork';
import {paletteCategoryIcons} from '@kubohiroya/turbowarp-plus-editor-workbench/palette-panel';
import {plusCatalog} from '../plus-catalog.ts';

import {getPaletteExtensionLibraryAction} from '../gui-integration/lib/tw-plus-integration-points.ts';

interface CatalogEntry {id: string; category?: string; description?: string; descriptions?: Record<string, string>}
interface CatalogDocument {categories?: {id: string; title: string; titleJa?: string}[]; extensions?: CatalogEntry[]}
let catalog: Promise<CatalogDocument> | undefined;
/** The catalog of extensions, or nothing where it cannot be read; it is tried again the next time then. */
const readCatalog = () => (catalog ??= plusCatalog.read(AbortSignal.timeout(15000)).then(read => (read.catalog ?? {}) as CatalogDocument))
    .catch((): undefined => { catalog = undefined; });

export const {connectPaletteVisibility, suggestPaletteReplacements, setHorizontalBlockPalette, openDetachedBlockPalette, mountBlockPalette, installHorizontalBlockPalette} =
    createHorizontalBlockPalette({getScratchBlocks: () => window.ScratchBlocks, styles,
        showPaletteMenu: true,
        categoryIcons: paletteCategoryIcons(categoryArtwork),
        describeExtension: async (id, locale) => {
            const entry = (await readCatalog())?.extensions?.find(item => item.id === id);
            return entry?.descriptions?.[locale] ?? entry?.description;
        },
        extensionCategories: async locale => {
            const {categories = [], extensions = []} = await readCatalog() ?? {};
            return categories.map(({id, title, titleJa}) => ({id, name: /^ja(?:-|$)/i.test(locale) && titleJa || title,
                extensions: extensions.filter(item => item.category === id).map(item => item.id)}));
        },
        openExtensionLibrary: document => {
            const open = getPaletteExtensionLibraryAction();
            if (open) open();
            else document.querySelector<HTMLElement>(
                '[data-code-extension-button] button, [class*="gui_extension-button-container_"] button')?.click();
        }
    });
