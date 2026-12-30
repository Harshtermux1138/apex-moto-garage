// Lets a player drag and resize the on-screen controls. The choice is kept on
// the device. Positions are stored as a share of the screen, so they survive
// rotating the phone or changing window size.
const KEY = "apex_layout";
const CONTROLS = [
  ["gas", "Accelerate"], ["brake", "Brake"], ["nitro", "Nitro"], ["left", "Left"], ["right", "Right"],
  ["wheelie", "Wheelie"], ["joyWrap", "Joystick"], ["gearUpBtn", "Gear up"], ["gearDownBtn", "Gear down"],
  ["walkBtn", "Walk"], ["droneBtn", "Drone"], ["minimap", "Map"], ["tachWrap", "Meter"]
];

export function createLayoutEditor({ onClose = () => {} } = {}) {
  let layout = {};
  try { layout = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  let overlay = null, selected = null;

  function apply() {
    for (const [id] of CONTROLS) {
      const el = document.getElementById(id);
      if (!el) continue;
      const saved = layout[id];
      el.style.translate = saved ? `${saved.x * innerWidth}px ${saved.y * innerHeight}px` : "";
      el.style.scale = saved ? String(saved.s) : "";
    }
  }
  const entry = (id) => layout[id] || (layout[id] = { x: 0, y: 0, s: 1 });
  function save() { try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch {} }

  // Keep at least the middle of a control on the screen.
  function move(id, dx, dy) {
    const box = document.getElementById(id).getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const saved = entry(id);
    saved.x += (Math.min(innerWidth - 16, Math.max(16, cx + dx)) - cx) / innerWidth;
    saved.y += (Math.min(innerHeight - 16, Math.max(16, cy + dy)) - cy) / innerHeight;
    apply();
  }

  function draw() {
    overlay.querySelectorAll(".layout-box").forEach((node) => node.remove());
    for (const [id, label] of CONTROLS) {
      const box = document.getElementById(id)?.getBoundingClientRect();
      if (!box?.width) continue;
      const node = document.createElement("div");
      node.className = "layout-box" + (selected === id ? " selected" : "");
      node.dataset.id = id;
      node.textContent = label;
      Object.assign(node.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
      overlay.appendChild(node);
    }
  }

  function close() {
    save();
    overlay?.remove(); overlay = null;
    document.body.classList.remove("layout-edit");
    onClose();
  }

  function open() {
    if (overlay) return;
    selected = null;
    document.body.classList.add("layout-edit");
    overlay = document.createElement("div");
    overlay.id = "layoutEditor";
    overlay.innerHTML = `<div class="layout-bar"><span>Drag a button. Tap it, then resize.</span>
      <button type="button" data-act="smaller">SMALLER</button><button type="button" data-act="bigger">BIGGER</button>
      <button type="button" data-act="reset">RESET</button><button type="button" data-act="done">DONE</button></div>`;
    document.body.appendChild(overlay);
    let drag = null;
    overlay.addEventListener("pointerdown", (e) => {
      const node = e.target.closest(".layout-box");
      if (!node) return;
      e.preventDefault();
      selected = node.dataset.id;
      drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
      overlay.setPointerCapture(e.pointerId);
      draw();
    });
    overlay.addEventListener("pointermove", (e) => {
      if (drag?.pointer !== e.pointerId) return;
      move(selected, e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
      draw();
    });
    const stop = () => { drag = null; save(); };
    overlay.addEventListener("pointerup", stop);
    overlay.addEventListener("pointercancel", stop);
    overlay.querySelector(".layout-bar").addEventListener("click", (e) => {
      const act = e.target.dataset.act;
      if (act === "done") return close();
      if (act === "reset") { layout = {}; selected = null; }
      else if (selected && act) {
        const saved = entry(selected);
        saved.s = Math.min(1.8, Math.max(0.6, saved.s + (act === "bigger" ? 0.1 : -0.1)));
      } else return;
      apply(); save(); draw();
    });
    apply(); draw();
  }

  addEventListener("resize", () => { apply(); if (overlay) draw(); });
  apply();
  return { open, apply };
}
