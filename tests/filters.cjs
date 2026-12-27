// Run with Playwright installed. All requests are intercepted with local fixtures.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { webkit, chromium } = require("playwright");
const folder = path.join(__dirname, "../Extension");
const read = file => fs.readFileSync(path.join(folder, file), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const scripts = manifest.content_scripts[0];
const home = "https://www.instagram.com/";
const single = `
  <main>
    <article><a id="permalink" href="/reel/example/">Shared</a><video loop id="chosen"></video></article>
    <article><a id="other" href="/reel/unknown/">Next</a><video id="next"></video></article>
  </main>`;
const fixture = `
  <button id="shortcut" aria-label="Reels">Shortcuts</button>
  <a id="grid" href="/p/alias/"><svg aria-label="Reel"></svg>Profile tile</a>
  <article id="unmarked"><video></video></article>
  <div aria-label="You sent a Reel"><a id="own" href="/reel/mine/">Own share</a></div>
  <a id="shareRedirect" href="/share/reel/unknown/">Redirect</a>
  <a id="unverified" href="/reel/question/">Unknown sender</a>
  <a data-direction="incoming" id="threadClip" href="/reel/Reel_2/?igsh=token"><video></video>From friend</a>
  <nav>
    <a id="reels" href="/reels/"><svg aria-label="Reels"></svg></a>
    <a id="explore" href="/explore/">Explore</a>
    <a id="dm" href="/direct/inbox/">Messages</a>
  </nav>
  <div aria-label="Stories" id="tray"><a id="story" href="/stories/name/42/">Story</a></div>
  <section>
    <article id="regular"><header>Name</header><a href="/p/photo/">Photo</a></article>
    <article id="clip"><a href="/reel/abc/">Reel</a></article>
    <article id="ad"><span>Suggested for you</span>Suggested post</article>
    <article id="video"><video></video><a href="/p/regular/">Normal video</a></article>
    <article id="caption"><figcaption><span>Suggested for you</span></figcaption></article>
  </section>
  <section id="group"><h2>Suggested Posts</h2><article>Suggestion</article></section>
  <div role="row" aria-label="Sam sent you a Reel"><a id="shared" href="/name/reel/example/">Shared Reel</a></div>
  <a id="external" href="https://example.org/reel/x/">External link</a>
`;

function mockStorage() {
  const listeners = [];
  const values = {};
  window.browser = { storage: {
    local: {
      get: async () => ({ ...values }),
      async set(changes) {
        Object.assign(values, changes);
        const delta = {};
        for (const [key, newValue] of Object.entries(changes)) delta[key] = { newValue };
        for (const listener of listeners) listener(delta, "local");
      }
    },
    onChanged: { addListener(listener) { listeners.push(listener); } }
  }};
}

// Run the actual nonpersistent background handler in a separate JS context.
function handoff() {
  let receive;
  let offset = 0;
  const context = require("node:vm").createContext({
    browser: { runtime: { onMessage: { addListener(fn) { receive = fn; } } } },
    URL, Date: { now: () => Date.now() + offset },
    setTimeout(fn, ms) { return setTimeout(fn, ms).unref(); }
  });
  for (const script of manifest.background.scripts) require("node:vm").runInContext(read(script), context);
  const send = (url, message, id = 1) => new Promise(resolve =>
    receive(message, { tab: { id }, frameId: 0, url }, resolve));
  send.advance = ms => { offset += ms; };
  return send;
}

async function test(engine) {
  const browser = await engine.launch(process.argv.includes("--edge") ? { channel: "msedge" } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 720 } });
    page.setDefaultTimeout(4500);
    const dispatch = handoff();
    const conversation = home + "direct/t/42/";
    const request = { type: "qf-open", code: "example" };
    const claim = { type: "qf-claim" };
    const exact = home + "reel/example/";
    assert.equal(await dispatch(home, request), false);
    assert.equal(await dispatch(conversation, request), true);
    dispatch.advance(11000);
    assert.equal(await dispatch(exact, claim), false);
    assert.equal(await dispatch(conversation, request), true);
    assert.equal(await dispatch(exact, claim, 2), false);
    assert.equal(await dispatch(home + "reel/EXAMPLE/", claim), false);
    assert.equal(await dispatch(exact, claim), false);
    assert.equal(await dispatch(conversation, request), true);
    assert.equal((await dispatch(exact, claim)).code, "example");
    assert.equal(await dispatch(exact, claim), false);
    await page.exposeFunction("deliver", dispatch);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.hostname === "popup.test") {
        const asset = path.basename(url.pathname);
        return route.fulfill({ path: path.join(folder, asset) });
      }
      if (!url.hostname || url.pathname.startsWith("/fixture/")) return route.abort();
      assert.equal(url.hostname, "www.instagram.com");
      await route.fulfill({ contentType: "text/html", body:
        '<!doctype html><html><head><style>' + scripts.css.map(read).join("\n") + '</style></head><body>' +
        (url.pathname === "/reel/example/" ? single : fixture) + '</body></html>' });
    });
    await page.addInitScript({ content: "(" + mockStorage.toString() + ")();\n" +
      "browser.runtime = { sendMessage: message => window.deliver(location.href, message) };" });
    await page.addInitScript({ content:
      'if (location.hostname === "www.instagram.com") {\n' + scripts.js.map(read).join("\n") + '\n}' });
    const visibility = async (visible, hidden) => {
      for (const id of visible) assert.ok(await page.locator("#" + id).isVisible(), id + " must be visible");
      for (const id of hidden) assert.ok(await page.locator("#" + id).isHidden(), id + " must be hidden");
    };
    const set = values => page.evaluate(next => browser.storage.local.set(next), values);
    const normal = ["regular", "video", "dm", "story", "caption", "external"];
    const removed = ["reels", "explore", "clip", "ad", "group", "shared", "own", "threadClip", "shareRedirect", "shortcut", "grid", "unmarked"];
    await page.goto(home);
    await visibility(normal, removed);
    assert.deepEqual(await page.evaluate(() => browser.storage.local.get()), {});
    await set({ hideReelsTab: false, blockReels: false, hideExplore: false });
    await visibility(["explore"], ["reels", "shared", "clip"]);
    await page.evaluate(() => document.querySelector("#reels").click());
    assert.equal(page.url(), home);
    await set({ hidePosts: true, hideSuggestions: false });
    await visibility(["ad", "group", "dm", "story"], ["regular", "video", "clip"]);
    await set({ hideMessages: true, hideStories: true, hidePosts: false });
    await visibility(["regular"], ["dm", "story", "tray", "clip"]);
    await set({ hideMessages: false, hideStories: false, blockReels: true, hideSuggestions: true });
    await page.evaluate(() => document.querySelector("section").insertAdjacentHTML("beforeend",
      '<article id="later">New post<span>مقترح لك</span></article><article id="lateClip"><a href="/p/a/">Item</a></article>'));
    await visibility(["lateClip"], ["later"]);
    await page.evaluate(() => {
      document.querySelector("#later span").firstChild.data = "Following";
      document.querySelector("#lateClip a").href = "/reel/abc/";
    });
    await visibility(["later"], ["lateClip"]);
    await page.evaluate(() => history.pushState({}, "", "/direct/t/42/"));
    await page.waitForFunction(() => !document.querySelector("#regular").hasAttribute("data-qf-regular"));
    await visibility(["regular", "dm", "shared", "threadClip"], ["own", "unverified", "reels", "shareRedirect"]);
    assert.equal(await page.locator("#threadClip video").isHidden(), true);
    await page.evaluate(() => document.querySelector("#shared").click());
    assert.equal(page.url(), conversation);
    await page.click("#shared");
    await page.waitForSelector("#chosen[data-qf-single]");
    await visibility(["chosen", "qf-bar"], ["next", "other", "permalink"]);
    assert.equal(page.url(), exact);
    assert.equal(await page.locator("#chosen").evaluate(video => !video.loop && video.controls), true);
    assert.equal(await page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { cancelable: true }))), false);
    assert.equal(await page.evaluate(() => window.dispatchEvent(new Event("touchmove", { cancelable: true }))), false);
    await page.keyboard.press("ArrowDown");
    assert.equal(page.url(), exact);
    await page.click("#qf-bar button");
    await page.waitForURL(conversation);
    await page.click("#shared");
    await page.waitForSelector("#chosen[data-qf-single]");
    await page.evaluate(() => history.pushState({}, "", "/reel/unknown/"));
    await page.waitForURL(conversation);
    await page.click("#shared");
    await page.waitForSelector("#chosen[data-qf-single]");
    await page.evaluate(() => document.querySelector("#chosen").src = "/fixture/first.mp4");
    await page.evaluate(() => document.querySelector("#chosen").src = "/fixture/second.mp4").catch(() => {});
    await page.waitForURL(conversation);
    await page.click("#shared");
    await page.waitForSelector("#chosen[data-qf-single]");
    await page.reload({ waitUntil: "commit" });
    await page.waitForURL(home);
    await page.goto(home + "direct/inbox/");
    await visibility(["dm"], ["shared"]);
    await page.goto(conversation);
    await page.evaluate(() => history.pushState({}, "", "/reels/abc/"));
    await page.waitForURL(home, { timeout: 4000 });
    for (const route of ["reel/ABC/", "name/reels/", "share/reel/ABC/", "reel/example/", "reels/audio/5/", "%72eel/ABC/", "reel/ABC/embed/"]) {
      await page.goto(home + route, { waitUntil: "commit" });
      await page.waitForURL(home, { timeout: 4000 });
    }
    for (const route of ["stories/name/1/", "direct/inbox/", "p/photo/"]) {
      await page.goto(home + route);
      assert.equal(page.url(), home + route);
    }
    await page.evaluate(() => {
      const canonical = document.createElement("link");
      canonical.rel = "canonical";
      canonical.href = "/reel/aliased/";
      document.head.append(canonical);
    });
    await page.waitForURL(home);
    await page.goto(conversation);
    await page.click("#shared");
    await page.waitForSelector("#chosen[data-qf-single]");
    await page.evaluate(() => document.querySelector("#permalink").href = "/reel/different/");
    await page.waitForURL(conversation);
    await page.goto("https://popup.test/popup.html");
    assert.equal(await page.locator("input").count(), 5);
    assert.equal(await page.locator('input[name="blockReels"],input[name="hideReelsTab"]').count(), 0);
    const defaults = await page.evaluate(() => quietFeed.defaults);
    for (const [key, enabled] of Object.entries(defaults)) {
      const toggle = page.locator('input[name="' + key + '"]');
      assert.equal(await toggle.isChecked(), enabled);
      await toggle.click();
      assert.equal((await page.evaluate(() => browser.storage.local.get()))[key], !enabled);
    }
    await page.click("button");
    assert.deepEqual(await page.evaluate(() => browser.storage.local.get()), defaults);
    assert.deepEqual(errors, []);
    console.log("Passed locked Reels, single DM viewer, one-time grants, five switches, storage, reset, navigation, dynamic posts and direct links.");
  } finally {
    await browser.close();
  }
}

test(process.argv.includes("--edge") ? chromium : webkit).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
