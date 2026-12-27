const form = document.querySelector("form");
const statusLine = document.querySelector('[role="status"]');
const reset = document.querySelector("button");
let latest;

function display(values) {
  latest = { ...values };
  for (const key of Object.keys(values)) form.elements[key].checked = values[key];
}

async function save(changes) {
  try {
    await browser.storage.local.set(changes);
    statusLine.textContent = "Saved on this device";
  } catch {
    display(latest);
    statusLine.textContent = "Couldn't save. Try again.";
  }
}

form.addEventListener("change", event => {
  const input = event.target;
  if (Object.hasOwn(quietFeed.defaults, input.name)) save({ [input.name]: input.checked });
});
reset.addEventListener("click", () => save({ ...quietFeed.defaults }));
form.inert = reset.disabled = true;
quietFeed.watch(display).then(() => {
  form.inert = reset.disabled = false;
}).catch(() => {
  statusLine.textContent = "Settings unavailable. Reopen QuietFeed.";
});
