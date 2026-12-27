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
const fixture = `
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
  <a id="shared" href="/name/reel/example/">Shared Reel</a>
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

async function test(engine) {
  const browser = await engine.launch(process.argv.includes("--edge") ? { channel: "msedge" } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 720 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.hostname === "popup.test") {
        const asset = path.basename(url.pathname);
        return route.fulfill({ path: path.join(folder, asset) });
      }
      assert.equal(url.hostname, "www.instagram.com");
      await route.fulfill({ contentType: "text/html", body:
        '<!doctype html><html><head><style>' + scripts.css.map(read).join("\n") + '</style></head><body>' +
        fixture + '</body></html>' });
    });
    await page.addInitScript(mockStorage);
    await page.addInitScript({ content:
      'if (location.hostname === "www.instagram.com") {\n' + scripts.js.map(read).join("\n") + '\n}' });
    const visibility = async (visible, hidden) => {
      for (const id of visible) assert.ok(await page.locator("#" + id).isVisible(), id + " must be visible");
      for (const id of hidden) assert.ok(await page.locator("#" + id).isHidden(), id + " must be hidden");
    };
    const set = values => page.evaluate(next => browser.storage.local.set(next), values);
    const normal = ["regular", "video", "dm", "story", "caption", "external"];
    const removed = ["reels", "explore", "clip", "ad", "group", "shared"];
    await page.goto(home);
    await visibility(normal, removed);
    assert.deepEqual(await page.evaluate(() => browser.storage.local.get()), {});
    await set({ hideReelsTab: false, hideExplore: false });
    await visibility(["reels", "explore"], ["clip"]);
    await page.click("#reels");
    assert.equal(page.url(), home);
    await set({ blockReels: false, hideReelsTab: true });
    await visibility(["clip", "shared"], ["reels"]);
    await set({ hidePosts: true, hideSuggestions: false });
    await visibility(["clip", "ad", "group", "dm", "story"], ["regular", "video"]);
    await set({ hideMessages: true, hideStories: true, hidePosts: false });
    await visibility(["regular", "clip"], ["dm", "story", "tray"]);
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
    await visibility(["regular", "dm"], ["shared"]);
    await page.evaluate(() => history.pushState({}, "", "/reels/abc/"));
    await page.waitForURL(home, { timeout: 4000 });
    for (const route of ["reel/ABC/", "name/reels/", "share/reel/ABC/"]) {
      await page.goto(home + route, { waitUntil: "commit" });
      await page.waitForURL(home, { timeout: 4000 });
    }
    for (const route of ["stories/name/1/", "direct/inbox/", "p/photo/"]) {
      await page.goto(home + route);
      assert.equal(page.url(), home + route);
    }
    await page.goto("https://popup.test/popup.html");
    assert.equal(await page.locator("input").count(), 7);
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
    console.log("Passed seven switches, storage, reset, navigation, dynamic posts and direct links.");
  } finally {
    await browser.close();
  }
}

test(process.argv.includes("--edge") ? chromium : webkit).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
