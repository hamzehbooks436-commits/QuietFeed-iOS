(() => {
  const defaults = Object.freeze({
    blockReels: true,
    hideReelsTab: true,
    hideExplore: true,
    hideSuggestions: true,
    hideMessages: false,
    hideStories: false,
    hidePosts: false
  });

  // Only accept known booleans. Keep the defaults in memory on first use.
  globalThis.quietFeed = {
    defaults,
    async watch(render) {
      const settings = { ...defaults };
      let revision = 0;
      const update = values => {
        for (const key of Object.keys(defaults)) {
          if (Object.hasOwn(values, key)) {
            settings[key] = typeof values[key] === "boolean" ? values[key] : defaults[key];
          }
        }
        render(settings);
      };
      browser.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        revision++;
        const updates = {};
        for (const key of Object.keys(defaults)) {
          if (changes[key]) updates[key] = changes[key].newValue;
        }
        update(updates);
      });
      const saved = await browser.storage.local.get(Object.keys(defaults));
      if (!revision) update(saved);
    }
  };
})();
