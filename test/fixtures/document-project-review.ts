import type {Page} from '@playwright/test';

export const documentProjectReview = (page: Page) =>
    page.getByRole('dialog').filter({has: page.locator('.twextsec-review')});

// Only use this for SB3 projects that the repository's tests generate with their own fixture extensions.
export async function approveDocumentProjectFixture(page: Page) {
    const review = documentProjectReview(page);
    await review.getByTestId('twextsec-enable-all').click({timeout: 60000});
    await review.waitFor({state: 'hidden', timeout: 60000});
}
