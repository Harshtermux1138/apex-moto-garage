// Moves the less-used buttons into one drawer so the road stays visible.
export function createHudMenu({ toggle, items, extras = [] }) {
  const drawer = document.createElement("div");
  drawer.id = "moreMenu";
  for (const [id, label] of items) {
    const button = document.getElementById(id);
    if (!button) continue;
    // "Hide buttons" must not empty the menu it is pressed from
    button.classList.remove("hideable");
    const row = document.createElement("div");
    row.className = "more-item";
    const caption = document.createElement("span");
    caption.textContent = label;
    row.append(button, caption);
    caption.onclick = () => button.click();
    drawer.append(row);
  }
  for (const element of extras) if (element) drawer.append(element);
  document.body.append(drawer);
  const close = () => drawer.classList.remove("open");
  toggle.onclick = () => drawer.classList.toggle("open");
  drawer.addEventListener("click", (e) => { if (e.target.closest(".more-item")) close(); });
  document.getElementById("c").addEventListener("pointerdown", close);
  document.getElementById("lookZone")?.addEventListener("pointerdown", close);
  return { close };
}
