// Bridge the full-page load between a trusted tap in a conversation and the
// destination document. One short-lived item per tab, never written to storage.
(() => {
  const pending = new Map();
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    const tab = sender.tab?.id;
    if (tab == null || sender.frameId > 0) return;
    const path = quietRoutes.pathOf(sender.url);
    const ticket = pending.get(tab);
    pending.delete(tab);
    if (message.type === "qf-open" && quietRoutes.thread(path) &&
        typeof message.code === "string" && /^[\w-]{1,64}$/.test(message.code)) {
      const next = { code: message.code, back: path, expires: Date.now() + 10000 };
      pending.set(tab, next);
      setTimeout(() => {
        if (pending.get(tab) === next) pending.delete(tab);
      }, 10000);
      respond(true);
    } else if (message.type === "qf-claim" && ticket && Date.now() < ticket.expires &&
               ticket.code === quietRoutes.code(path)) {
      respond({ code: ticket.code, back: ticket.back });
    } else {
      respond(false);
    }
  });
})();
