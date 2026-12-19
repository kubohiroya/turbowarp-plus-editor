// Keep old bookmarks usable. The link also works without JavaScript.
const currentGuide = document.querySelector('a[data-current-guide]');
if (currentGuide) {
    const updateGuideLink = () => {
        currentGuide.hash = location.hash;
    };
    updateGuideLink();
    window.addEventListener('hashchange', updateGuideLink);
}
