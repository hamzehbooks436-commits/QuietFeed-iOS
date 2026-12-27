(() => {
  "use strict";
  const { pathOf, thread, isReel, code } = quietRoutes;
  const initial = pathOf(location.href);
  const card = 'article,[role="article"],[data-shortcode],[role="listitem"]';
  const outgoing = '[data-outgoing="true"],[data-sender="self"],[aria-label^="You sent" i],[aria-label^="أرسلتَ"],[aria-label^="أرسلتِ"]';

  // Unknown direction stays closed. Check sender metadata on the message
  // itself, never the caption, display position or user-written chat text.
  function received(link) {
    const message = link.closest('[role="row"],[role="listitem"],[data-message-id],article,[role="article"]');
    const incoming = '[data-incoming="true"],[data-direction="incoming"],[data-sender="other"],[data-is-own="false"]';
    if (link.closest('[data-direction="outgoing"],[data-is-own="true"],[data-sender="me"],' + outgoing)) return false;
    if (link.closest(incoming)) return true;
    for (let node = link; node && node !== document.body; node = node.parentElement) {
      const label = node.getAttribute("aria-label")?.trim() || "";
      if (/^(?:you |sent by you|vous avez |أنت |لقد أرسلت)/iu.test(label)) return false;
      if (/^(?:message from .+|received from .+|.+ sent (?:you )?(?:a |an )?(?:reel|video|post|attachment|message|link)\b.*|رسالة من .+|أرسل(?:ت)? .+ (?:إليك |لك )?(?:ريل|مقطع|مرفق).+|.+ (?:vous )?a envoyé .+)$/iu.test(label)) return true;
      if (node === message) break;
    }
    return false;
  }

  function shared(link) {
    return thread(location.pathname) && link.origin === location.origin &&
      !link.closest('aside,[data-suggested],[data-recommended],[aria-label="Suggested for you" i]') &&
      !link.closest('nav,header,footer,[role="navigation"],[role="dialog"]') && received(link) &&
      code(pathOf(link));
  }

  function cancel(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  // Capture before the site's router. Never grant access on a new tab, script
  // click, context-menu action, inbox preview or unidentified share redirect.
  async function open(event) {
    const anchor = event.target.closest?.("a[href]");
    if (!anchor || !isReel(pathOf(anchor))) return;
    cancel(event);
    const id = shared(anchor);
    if (!id || !event.isTrusted || event.type !== "click" || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const source = location.pathname;
    try {
      const granted = await browser.runtime.sendMessage({ type: "qf-open", code: id });
      if (granted && source === location.pathname && shared(anchor) === id && anchor.isConnected) {
        location.assign("/reel/" + id + "/");
      }
    } catch { /* Keep the thread open if Safari can't hand off the link. */ }
  }

  globalThis.quietViewer = { shared };
  if (!isReel(initial)) {
    window.addEventListener("click", open, true);
    window.addEventListener("auxclick", open, true);
    return;
  }

  // This document is a dedicated, closed-by-default viewer. It never runs the
  // normal feed logic, including while the background page is waking up.
  let grant;
  let selected;
  let source;
  let leaving = false;
  let bar;
  let timer;
  const back = () => {
    if (leaving) return;
    leaving = true;
    if (selected) {
      selected.removeAttribute("data-qf-single");
      selected.pause();
    }
    location.replace(grant?.back || "/");
  };

  function matches(video) {
    const owner = video.closest(card) || video.closest("main,[role=main]");
    if (!owner || video.closest('aside,nav,[data-suggested]')) return false;
    if (owner.querySelectorAll("video").length !== 1) return false;
    const key = owner.getAttribute("data-shortcode");
    if (key) return key === grant.code;
    const links = [...owner.querySelectorAll("a[href]")].filter(a =>
      !a.closest("figcaption,blockquote") && a.closest(card) === video.closest(card));
    const ids = links.map(a => {
      const path = pathOf(a);
      return code(path) || /^\/(?:[\w.]+\/)?p\/([\w-]+)\/?$/.exec(path)?.[1];
    }).filter(Boolean);
    if (ids.length) return ids.every(id => id === grant.code);
    // A standalone page may expose only its canonical URL. Avoid guessing
    // between unlabelled items when Instagram preloads a scrolling feed.
    const canonical = document.querySelector('link[rel="canonical"],meta[property="og:url"]');
    return canonical && code(pathOf(canonical.href || canonical.content)) === grant.code &&
      document.querySelectorAll("video").length === 1;
  }

  function refresh() {
    if (leaving) return;
    if (location.pathname !== initial) return back();
    if (!grant || !document.body) return;
    if (!bar?.isConnected) {
      bar = document.createElement("div");
      bar.id = "qf-bar";
      const close = document.createElement("button");
      close.textContent = "Back to chat";
      close.addEventListener("click", back);
      const status = document.createElement("span");
      status.setAttribute("role", "status");
      status.textContent = "Loading shared Reel…";
      bar.append(close, status);
      document.body.append(bar);
      timer = setTimeout(() => {
        if (!selected) status.textContent = "Couldn’t verify this Reel.";
      }, 10000);
    }
    if (!selected) {
      const videos = [...document.querySelectorAll("video")].filter(matches);
      if (videos.length !== 1) return;
      selected = videos[0];
      clearTimeout(timer);
      bar.lastChild.textContent = "Shared Reel";
      selected.controls = true;
      selected.playsInline = true;
      selected.loop = false;
      selected.autoplay = false;
      selected.setAttribute("data-qf-single", "");
      for (let node = selected.parentElement; node && node !== document.body; node = node.parentElement) {
        node.setAttribute("data-qf-parent", "");
      }
    }
    const src = selected.getAttribute("src") || selected.querySelector("source")?.src || selected.currentSrc;
    if (!selected.isConnected || !matches(selected) || (source && src !== source)) return back();
    if (src) source = src;
    if (selected.loop) selected.loop = false;
    if (!selected.controls) selected.controls = true;
  }

  function enforce(event) {
    refresh();
    if (event.target !== selected || leaving) {
      event.target.pause();
      event.stopImmediatePropagation();
    }
  }

  function guard(event) {
    if (event.type === "keydown" && event.key === "Escape") return back();
    if (event.type === "click" && (event.target === selected || bar?.contains(event.target))) {
      event.stopPropagation();
      if (event.target === bar.firstChild) back();
      return;
    }
    cancel(event);
  }

  // Keep native playback controls on the original video, including blob URLs.
  // The site never receives gestures that select another item.
  for (const type of ["touchmove", "wheel", "keydown", "click", "auxclick", "contextmenu"]) {
    window.addEventListener(type, guard, { capture: true, passive: false });
  }
  for (const type of ["play", "playing", "loadedmetadata"]) {
    document.addEventListener(type, enforce, true);
  }
  document.addEventListener("ended", event => {
    if (event.target === selected) {
      event.stopImmediatePropagation();
      selected.pause();
    }
  }, true);
  window.addEventListener("popstate", refresh);
  window.addEventListener("pagehide", () => {
    if (selected) selected.pause();
    grant = null;
  });
  window.addEventListener("pageshow", event => { if (event.persisted) back(); });

  const observer = new MutationObserver(() => {
    document.documentElement?.setAttribute("data-qf-viewer", "");
    refresh();
  });
  observer.observe(document, { childList: true, subtree: true, attributes: true,
    attributeFilter: ["src", "href", "data-shortcode", "controls", "loop"] });
  document.documentElement?.setAttribute("data-qf-viewer", "");
  function checkRoute() {
    if (location.pathname !== initial) back();
    if (!leaving) requestAnimationFrame(checkRoute);
  }
  requestAnimationFrame(checkRoute);
  if (window !== window.top || !code(initial) || !browser.runtime?.sendMessage) return back();
  browser.runtime.sendMessage({ type: "qf-claim" }).then(result => {
    if (!result || result.code !== code(initial) || !thread(result.back)) return back();
    grant = result;
    refresh();
  }).catch(back);
})();
