// Address of the Flask endpoint. Change this if the server runs elsewhere.
const API_URL = "http://127.0.0.1:5000/api/journal";
 
const STYLE_DESCRIPTIONS = {
  supportive: "Warm and validating. Reflects back what you wrote and offers gentle encouragement.",
  explore: "Asks pointed questions and names themes you could unpack in a later entry.",
  critical: "Honest and direct. Points out contradictions, avoidance, and untested assumptions."
};
 
const $ = (id) => document.getElementById(id);
const form = $("form"), entry = $("entry"), promptInput = $("prompt"), output = $("output"), submitBtn = $("submit");
 
function currentStyle() { return form.querySelector('input[name="style"]:checked').value; }
function updateStyleDesc() { $("style-desc").textContent = STYLE_DESCRIPTIONS[currentStyle()]; }
form.querySelectorAll('input[name="style"]').forEach((r) => r.addEventListener("change", updateStyleDesc));
updateStyleDesc();
entry.addEventListener("input", () => { $("count").textContent = entry.value.length.toLocaleString(); });
 
// Small DOM helper: builds elements with text only (never innerHTML) so model output can't inject markup.
function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.text != null) node.textContent = opts.text;
  if (opts.type) node.type = opts.type;
  if (opts.onclick) node.addEventListener("click", opts.onclick);
  [].concat(children).forEach((c) => c && node.appendChild(c));
  return node;
}
const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : []);
 
function showState(title, body, { loading = false, error = false } = {}) {
  output.replaceChildren(
    el("div", { class: "panel state" + (error ? " error" : "") }, [
      loading ? el("div", { class: "spinner" }) : null,
      error ? el("strong", { text: title }) : el("h2", { text: title }),
      el("p", { text: body })
    ])
  );
  if (error) output.firstChild.style.textAlign = "left";
}
 
function renderResult(d) {
  const highlights = arr(d.highlights), questions = arr(d.questions), themes = arr(d.themes);
  const paragraphs = String(d.companion_message || "").split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const card = el("article", { class: "panel result" });
 
  card.appendChild(el("div", { class: "result-head" }, [
    el("div", { class: "row" }, [
      el("h2", { text: d.title || "Untitled entry" }),
      d.mood ? el("span", { class: "mood", text: d.mood }) : null
    ]),
    d.summary ? el("p", { class: "summary", text: d.summary }) : null
  ]));
 
  if (paragraphs.length) {
    card.appendChild(el("div", { class: "message" }, paragraphs.map((p) => el("p", { text: p }))));
  }
 
  const left = highlights.length
    ? el("div", { class: "section" }, [
        el("h3", { text: "Highlights" }),
        el("ul", {}, highlights.map((h) => el("li", { text: h })))
      ]) : null;
 
  const right = questions.length
    ? el("div", { class: "section" }, [
        el("h3", { text: "Questions to consider" }),
        el("div", { class: "qs" }, questions.map((q) =>
          el("button", { class: "q", type: "button", text: q, onclick: () => usePrompt(q) }))),
        el("p", { class: "tip", text: "Select a question to use it as your next prompt." })
      ]) : null;
 
  if (left || right) card.appendChild(el("div", { class: left && right ? "cols" : "" }, [left, right]));
 
  if (themes.length) {
    card.appendChild(el("div", { class: "section section-full" }, [
      el("h3", { text: "Themes" }),
      el("div", { class: "tags" }, themes.map((t) => el("span", { class: "tag", text: t })))
    ]));
  }
 
  if (d.next_prompt) {
    card.appendChild(el("div", { class: "section section-full next" }, [
      el("div", {}, [el("h3", { text: "Prompt for next time" }), el("p", { text: d.next_prompt })]),
      el("button", { class: "secondary", type: "button", text: "Use this prompt", onclick: () => usePrompt(d.next_prompt) })
    ]));
  }
 
  output.replaceChildren(card);
}
 
function usePrompt(text) {
  promptInput.value = text;
  entry.value = "";
  $("count").textContent = "0";
  entry.focus();
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
 
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = entry.value.trim();
  if (!text) {
    showState("Write something first", "The journal entry is empty. Add a few sentences and try again.", { error: true });
    entry.focus();
    return;
  }
 
  submitBtn.disabled = true;
  submitBtn.textContent = "Reflecting...";
  showState("Reading your entry", "This usually takes a few seconds.", { loading: true });
 
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journal_entry: text,
        journaling_prompt: promptInput.value.trim(),
        response_style: currentStyle()
      })
    });
    let data = null;
    try { data = await res.json(); } catch (_) { /* non-JSON body */ }
    if (!res.ok) throw new Error((data && (data.error || data.detail)) || `Request failed with status ${res.status}`);
    renderResult(data);
  } catch (err) {
    const unreachable = err instanceof TypeError;
    showState(
      unreachable ? "Can't reach the server" : "Something went wrong",
      unreachable
        ? `Check that the Flask app is running at ${API_URL} and try again.`
        : err.message,
      { error: true }
    );
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Get reflection";
  }
});
