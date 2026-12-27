(() => {
  "use strict";
  const { isReel, pathOf } = quietRoutes;
  if (isReel(pathOf(location.href))) return; // Dedicated single-item viewer or redirect.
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

  const reelLabel = /^(?:reels?|reels? video|watch (?:more )?reels?|open reels?|réels?|ريلز|ريل|مقطع ريلز|مقاطع ريلز|مشاهدة ريلز|بكرات)$/iu;
  const badges = '[aria-label],[title],[data-media-type]';
  const caption = 'figcaption,[data-caption],blockquote';
  function reelIcon(node) {
    const label = node.getAttribute("aria-label") || node.getAttribute("title") ||
      node.getAttribute("data-media-type") || "";
    return reelLabel.test(label.trim());
  }

  function mark(node, attribute, enabled) {
    if (node.hasAttribute(attribute) !== Boolean(enabled)) {
      node.toggleAttribute(attribute, Boolean(enabled));
    }
  }

  function blocked(path) {
    return isReel(path) ||
      (settings.hideMessages && messagesPath.test(path)) ||
      (settings.hideStories && storyPath.test(path));
  }

  function routeChanged(force = false) {
    if (!settings || (!force && currentPath === pathOf(location.href))) return;
    currentPath = pathOf(location.href);
    if (isReel(currentPath)) {
      document.querySelectorAll("video,audio").forEach(media => media.pause());
    }
    const root = document.documentElement;
    if (root) mark(root, "data-qf-redirect", blocked(currentPath));
    if (blocked(currentPath)) {
      location.replace("/");
      return;
    }
    checkPermalink();
    schedule(document);
  }

  // Some /p/ links resolve to Reel pages. Check the page's own metadata too.
  function checkPermalink() {
    if (!/^\/(?:[\w.]+\/)?p\//i.test(location.pathname)) return;
    const page = document.querySelector('link[rel="canonical"],meta[property="og:url"]');
    const path = page && pathOf(page.href || page.content);
    if (path && isReel(path)) {
      mark(document.documentElement, "data-qf-redirect", true);
      document.querySelectorAll("video,audio").forEach(media => media.pause());
      location.replace("/");
    }
  }

  function classifyControl(control) {
    const anchor = control.closest("a[href]");
    const path = anchor ? pathOf(anchor.href) : "";
    const target = anchor || control;
    const label = (target.getAttribute("aria-label") ||
      target.querySelector("svg[aria-label]")?.getAttribute("aria-label") || "").trim();
    const isNav = target.closest(nav) || target.matches('[role="tab"]') ||
      (!target.closest(post + ',[role="dialog"]') && !messagesPath.test(currentPath));
    let tab;
    if (isNav) {
      if (/^\/explore\/?$/i.test(path) || /^(explore|explorer|استكشاف)$/i.test(label)) tab = "explore";
      if (/^\/direct(?:\/inbox)?\/?$/i.test(path) || /^(direct|messages|الرسائل)$/i.test(label)) tab = "messages";
    }
    if (tab) target.dataset.qfTab = tab;
    else target.removeAttribute("data-qf-tab");
    mark(target, "data-qf-story", !messagesPath.test(currentPath) &&
      (storyPath.test(path) || /^(stories|your story|قصتك|القصص|votre story)$/i.test(label)));
    const tap = anchor && quietViewer.shared(anchor);
    // Direct links in a thread remain tappable. Suppress their autoplay previews.
    const text = target.childElementCount ? "" : target.textContent.trim();
    const reel = isReel(path) || reelLabel.test(label) ||
      (!messagesPath.test(currentPath) && reelLabel.test(text)) ||
      [...target.querySelectorAll(badges)].some(reelIcon);
    mark(target, "data-qf-reel", !tap && reel);
    mark(target, "data-qf-shared", tap);
    if (tap || reel) {
      for (const media of target.querySelectorAll("video,audio")) {
        if (!media.paused) media.pause();
      }
    }
  }

  function isSuggestion(element) {
    const label = element.getAttribute("aria-label") || (element.childElementCount ? "" : element.textContent);
    return label.length < 100 && suggestion.test(label.trim().replace(/\s+/g, " "));
  }

  function classifyPost(article) {
    const feed = currentPath === "/" || currentPath === "/feed/";
    const links = [...article.querySelectorAll("a[href]")].filter(link =>
      !link.closest(caption) && link.closest(post) === article);
    const reel = !messagesPath.test(currentPath) && (
      links.some(link => isReel(pathOf(link.href))) || reelIcon(article) ||
      [...article.querySelectorAll(badges)].some(icon => !icon.closest(caption) && reelIcon(icon)) ||
      (article.querySelector("video") && !storyPath.test(currentPath) &&
        !links.some(link => /^\/(?:[\w.]+\/)?p\//.test(pathOf(link.href))) &&
        !/^\/(?:[\w.]+\/)?p\//.test(currentPath)));
    const suggested = feed && (isSuggestion(article) || [...article.querySelectorAll(labelSelector)].some(element =>
      !element.closest('figcaption,[data-caption],blockquote') && isSuggestion(element)));
    mark(article, "data-qf-reel", reel);
    mark(article, "data-qf-suggested", suggested);
    mark(article, "data-qf-regular", feed && !suggested && !reel);
    if (reel) {
      for (const video of article.querySelectorAll("video")) {
        if (!video.paused) video.pause();
      }
    }
  }

  function scan(root, selector, visit) {
    if (root.matches?.(selector)) visit(root);
    for (const element of root.querySelectorAll(selector)) visit(element);
  }

  function stopMedia(media) {
    const path = pathOf(location.href);
    const owner = media.closest(post);
    const hidden = isReel(path) || media.closest("[data-qf-reel],[data-qf-shared]") ||
      (media.matches("video") && !owner && !storyPath.test(path) && !messagesPath.test(path) &&
       !/^\/(?:[\w.]+\/)?p\//.test(path) && !media.closest('a[href*="/p/"]'));
    mark(media, "data-qf-stop", hidden);
    if (hidden && !media.paused) media.pause();
  }

  function flush() {
    queued = false;
    const articles = new Set();
    const media = new Set();
    for (const root of pending) {
      if (!root.isConnected) continue;
      scan(root, interactive, classifyControl);
      if (root.matches?.("link[rel=canonical],meta[property='og:url']") || root === document.head) checkPermalink();
      scan(root, "video,audio", item => media.add(item));
      scan(root, 'iframe[src],iframe[data-qf-reel]', frame => {
        mark(frame, "data-qf-reel", isReel(pathOf(frame.src)));
      });
      scan(root, '[role="tab"],[role="heading"],h2,h3', item => {
        const shelf = item.closest('section,[role="region"]');
        const isShelf = reelLabel.test(item.textContent.trim()) && !item.closest(post);
        if (shelf && isShelf && !messagesPath.test(currentPath)) mark(shelf, "data-qf-reel", true);
      });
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
    for (const player of media) stopMedia(player);
  }

  // Coalesce new subtrees and recheck the parent post for late labels or recycled cards.
  function schedule(root) {
    if (pending.has(document)) return;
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
        const control = parent?.closest(interactive);
        if (control) schedule(control);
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
    attributeFilter: ["href", "aria-label", "role", "title", "src", "data-media-type", "content", "rel", "data-incoming", "data-outgoing", "data-sender", "data-direction", "data-is-own"]
  });

  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[href]");
    if (event.target.closest?.("[data-qf-reel]") || (anchor && blocked(pathOf(anchor.href)))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  for (const type of ["play", "playing", "loadedmetadata"]) {
    document.addEventListener(type, event => {
      const owner = event.target.closest?.(post);
      if (owner) classifyPost(owner);
      stopMedia(event.target);
    }, true);
  }
  window.addEventListener("popstate", () => routeChanged());
  window.addEventListener("pageshow", () => routeChanged(true));
  // Safari isolates page history methods from content scripts. Catch silent pushState too.
  setInterval(() => { if (!document.hidden) routeChanged(); }, 500);
  configure(quietFeed.defaults);
  quietFeed.watch(configure).catch(() => configure(quietFeed.defaults));
})();
