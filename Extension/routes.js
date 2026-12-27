(() => {
  "use strict";
  const hosts = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);
  function pathOf(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || !hosts.has(parsed.hostname)) return "";
      return decodeURIComponent(parsed.pathname).replace(/\/+/g, "/");
    } catch {
      return "";
    }
  }

  // A Reel browser, share redirect, audio page or embed is never an individual DM item.
  const isReel = path => /\/(?:reels?|reels?_audio|clips)(?:\/|$)/i.test(path);
  const thread = path => /^\/direct\/(?:e2ee\/)?t\/[\w.-]+\/?$/i.test(path);
  function code(path) {
    if (/^\/(?:share|explore|direct|stories)\//i.test(path) ||
        /\/(?:audio|music|trending|create|embed|remix)\/?$/i.test(path)) return;
    return /^\/(?:[\w.]+\/)?reels?\/([\w-]+)\/?$/i.exec(path)?.[1];
  }
  globalThis.quietRoutes = { pathOf, isReel, thread, code };
})();
