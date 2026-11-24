const thread = document.getElementById("thread");
const form = document.getElementById("composer");
const input = document.getElementById("message");

function addBubble(text, mine) {
  const row = document.createElement("div");
  row.className = mine ? "flex justify-end" : "flex justify-start";
  const bubble = document.createElement("p");
  bubble.className = mine
    ? "bg-primary text-primary-foreground rounded-xl px-4 py-2"
    : "bg-muted text-foreground rounded-xl px-4 py-2";
  bubble.textContent = text;
  row.appendChild(bubble);
  thread.appendChild(row);
  row.scrollIntoView({ block: "end" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  addBubble(text, true);
  const { invoke } = globalThis.prism;
  const answer = await invoke(text);
  addBubble(String(answer), false);
});
