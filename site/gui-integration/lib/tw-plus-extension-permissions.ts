const reviews = new WeakMap();
const policies = new WeakMap();

interface OfficialTrust {
    /** What the GUI trusts by itself, such as TurboWarp's gallery. It keeps deciding about those. */
    isTrusted(url: string): boolean;
    /** Whether the distributed catalog names this exact address as an official, unrevoked release. */
    isTrustedURL(url: string): Promise<boolean>;
}
const officialTrust = new WeakMap<object, OfficialTrust>();

export const setPlusOfficialTrust = (security, trust: OfficialTrust | null) => {
    if (trust) officialTrust.set(security, trust);
    else officialTrust.delete(security);
};

/**
 * How the VM should run an extension, when this distribution has an answer.
 *
 * A review under way has already asked. Without one, someone typed an address or followed a link
 * that names it. An official release then runs as it does when a project names it; every other
 * address stays in the sandbox. The VM awaits the mode, so a promise is an answer here.
 */
export const getPlusReviewedMode = (security, url): string | undefined | Promise<string> => {
    const reviewed = reviews.get(security)?.get(url);
    if (reviewed) return reviewed;
    const trust = officialTrust.get(security);
    if (!trust || !url.startsWith('https://') || trust.isTrusted(url)) return undefined;
    return trust.isTrustedURL(url).then(official => (official ? 'unsandboxed' : 'iframe'), () => 'iframe');
};

export const setPlusHostPolicy = (security, policy) => {
    if (policy) policies.set(security, policy);
    else policies.delete(security);
};

export const canLoadPlusExtension = (security, url) => {
    const policy = policies.get(security);
    return policy ? policy.call(security, url) : true;
};

export const beginPlusReview = (security, modes) => {
    if (reviews.has(security)) throw new Error('An extension review is already loading');
    reviews.set(security, modes);
    return () => reviews.delete(security);
};
