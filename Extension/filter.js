(() => {
  "use strict";
  const instagram = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);
  const reelPath = /^\/(?:(?:[\w.]+)\/)?reels?(?:\/|$)/i;
  const storyPath = /^\/stories(?:\/|$)/i;
  const messagesPath = /^\/direct(?:\/|$)/i;
  const post = 'article,[role="article"]';
  const nav = 'nav,header,footer,[role="navigation"],[role="tablist"]';
  const interactive = 'a,button,[role="button"],[role="tab"],[role="link"]';
  const suggestion = /^(?:suggested (?:for you|posts?|accounts)|because you follow .+|suggéré(?:e)? pour vous|suggestions pour vous|publications suggérées|اقتراحات لك|مقترح(?:ة)? لك|منشورات مقترحة|مقترحات لك|مقترَح لك)$/iu;
  const labelSelector = 'span,h2,h3,[role="heading"],[aria-label],strong,small';
  let settings;
  let currentPath;
  let queued = false;
  const pending = new Set();

  function pathOf(link) {
    try {
      const url = new URL(link.href, location.href);
      if (instagram.has(url.hostname) && url.protocol === "https:") return url.pathname;
    } catch { /* Ignore incomplete links while React is rendering. */ }
    return "";
  }

  function mark(node, attribute, enabled) {
    if (node.hasAttribute(attribute) !== Boolean(enabled)) {
      node.toggleAttribute(attribute, Boolean(enabled));
    }
  }

  function blocked(path) {
    return (settings.blockReels && reelPath.test(path)) ||
      (settings.hideMessages && messagesPath.test(path)) ||
      (settings.hideStories && storyPath.test(path));
  }

  function routeChanged(force = false) {
    if (!settings || (!force && currentPath === location.pathname)) return;
    currentPath = location.pathname;
    const root = document.documentElement;
    if (root) mark(root, "data-qf-redirect", blocked(currentPath));
    if (blocked(currentPath)) {
      location.replace("/");
      return;
    }
    schedule(document);
  }

  function classifyControl(control) {
    const anchor = control.closest("a[href]");
    const path = anchor ? pathOf(anchor) : "";
    const target = anchor || control;
    const label = (target.getAttribute("aria-label") ||
      target.querySelector("svg[aria-label]")?.getAttribute("aria-label") || "").trim();
    const isNav = target.closest(nav) || target.matches('[role="tab"]') ||
      (!target.closest(post + ',[role="dialog"]') && !messagesPath.test(currentPath));
    let tab;
    if (isNav) {
      if (/^\/(?:[\w.]+\/)?reels\/?$/i.test(path) || /^(reels|ريلز|réels)$/i.test(label)) tab = "reels";
      if (/^\/explore\/?$/i.test(path) || /^(explore|explorer|استكشاف)$/i.test(label)) tab = "explore";
      if (/^\/direct(?:\/inbox)?\/?$/i.test(path) || /^(direct|messages|الرسائل)$/i.test(label)) tab = "messages";
    }
    if (tab) target.dataset.qfTab = tab;
    else target.removeAttribute("data-qf-tab");
    mark(target, "data-qf-story", !messagesPath.test(currentPath) &&
      (storyPath.test(path) || /^(stories|your story|قصتك|القصص|votre story)$/i.test(label)));
    // Hide only the shared item inside a conversation, never the thread.
    mark(target, "data-qf-reel", reelPath.test(path) && tab !== "reels");
  }

  function isSuggestion(element) {
    const label = element.getAttribute("aria-label") || (element.childElementCount ? "" : element.textContent);
    return label.length < 100 && suggestion.test(label.trim().replace(/\s+/g, " "));
  }

  function classifyPost(article) {
    const feed = currentPath === "/" || currentPath === "/feed/";
    const eligible = !messagesPath.test(currentPath) && !storyPath.test(currentPath);
    const links = article.querySelectorAll('a[href*="/reel" i]');
    const reel = eligible && ([...links].some(link => !link.closest('figcaption,[data-caption],blockquote') &&
      link.closest(post) === article && reelPath.test(pathOf(link))) ||
      !!article.querySelector('header [aria-label="Reel" i], header [aria-label="Reels" i], [aria-label="Reel video" i]'));
    const suggested = feed && (isSuggestion(article) || [...article.querySelectorAll(labelSelector)].some(element =>
      !element.closest('figcaption,[data-caption],blockquote') && isSuggestion(element)));
    mark(article, "data-qf-reel", reel);
    mark(article, "data-qf-suggested", suggested);
    mark(article, "data-qf-regular", feed && !suggested && !reel);
    if (settings.blockReels && reel) {
      for (const video of article.querySelectorAll("video")) {
        if (!video.paused) video.pause();
      }
    }
  }

  function scan(root, selector, visit) {
    if (root.matches?.(selector)) visit(root);
    for (const element of root.querySelectorAll(selector)) visit(element);
  }

  function flush() {
    queued = false;
    const articles = new Set();
    for (const root of pending) {
      if (!root.isConnected) continue;
      scan(root, interactive, classifyControl);
      const owner = root.closest?.(post);
      if (owner) articles.add(owner);
      scan(root, post, article => articles.add(article));
      scan(root, '[aria-label="Stories" i],[aria-label="القصص"],[aria-label="Stories tray" i],[data-qf-story]', tray => {
        if (!tray.matches(interactive)) {
          mark(tray, "data-qf-story", /^(stories|stories tray|القصص)$/i.test(tray.getAttribute("aria-label")));
        }
      });
      scan(root, 'section,[role="region"]', section => {
        const heading = section.querySelector('h2,h3,[role="heading"]');
        const group = currentPath === "/" && heading && !heading.closest(post) &&
          heading.closest('section,[role="region"]') === section && isSuggestion(heading);
        mark(section, "data-qf-suggested", group);
      });
    }
    pending.clear();
    for (const article of articles) classifyPost(article);
  }

  // Coalesce new subtrees and recheck the parent post for late labels or recycled cards.
  function schedule(root) {
    if (!settings || pending.has(document)) return;
    pending.add(root);
    if (!queued) {
      queued = true;
      queueMicrotask(flush);
    }
  }

  function configure(values) {
    settings = values;
    if (!document.documentElement) return;
    document.documentElement.dataset.qf = Object.keys(values).filter(key => values[key]).join(" ");
    routeChanged(true);
  }

  new MutationObserver(records => {
    if (!settings) return;
    if (document.documentElement && !document.documentElement.hasAttribute("data-qf")) configure(settings);
    routeChanged();
    for (const record of records) {
      if (record.type === "attributes") {
        schedule(record.target.closest(interactive) || record.target);
      } else {
        const parent = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const owner = parent?.closest(post) || parent?.closest('h2,h3,[role="heading"]');
        if (owner) schedule(owner);
        if (owner?.matches('h2,h3,[role="heading"]')) {
          const section = owner.closest('section,[role="region"]');
          if (section) schedule(section);
        }
        for (const node of record.addedNodes) {
          if (node.nodeType === 1 && !owner?.contains(node)) schedule(node);
        }
      }
    }
  }).observe(document, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ["href", "aria-label", "role"]
  });

  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[href]");
    if (settings && anchor && blocked(pathOf(anchor))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener("play", event => {
    if (settings?.blockReels && event.target.closest?.("[data-qf-reel]")) event.target.pause();
  }, true);
  window.addEventListener("popstate", () => routeChanged());
  window.addEventListener("pageshow", () => routeChanged(true));
  // Safari isolates page history methods from content scripts. Catch silent pushState too.
  setInterval(() => { if (!document.hidden) routeChanged(); }, 500);
  quietFeed.watch(configure).catch(() => configure(quietFeed.defaults));
})();
