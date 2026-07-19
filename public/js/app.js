/* ===================== Shared app helpers ===================== */
async function api(url, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  if (token) headers["Authorization"] = "Bearer " + token;
  try {
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    let data = {};
    try { data = await res.json(); } catch (_) { data = {}; }
    if (res.ok) {
      if (typeof data.success === "boolean" && !data.success) {
        throw new Error(data.message || "Terjadi kesalahan");
      }
      return data.data !== undefined ? data.data : data;
    }
    throw new Error(data.message || data.error || "Terjadi kesalahan");
  } catch (err) {
    if (err.name === "TypeError") throw new Error("Tidak dapat menghubungi server");
    throw err;
  }
}

function getToken() { return localStorage.getItem("token"); }
function getMe() { try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; } }
function setMe(u) { localStorage.setItem("user", JSON.stringify(u)); }

function requireAuth() {
  if (!localStorage.getItem("token")) { location.href = "index.html"; return false; }
  return true;
}
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  location.href = "index.html";
}

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function initials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function avatarStyle(user) {
  if (user && user.avatar) return `background-image:url('${user.avatar}')`;
  return "";
}
function avatarText(user) {
  return user && user.username ? initials(user.username) : "?";
}

/* ---------- time formatting ---------- */
function parseTs(ts) {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === "string" && ts.includes("-")) return new Date(ts.replace(" ", "T") + "Z");
  const n = Number(ts);
  return new Date(n < 1e12 ? n * 1000 : n);
}
function timeShort(ts) {
  const d = parseTs(ts);
  if (!d) return "";
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}
function timeAgo(ts) {
  const d = parseTs(ts);
  if (!d) return "";
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "Baru saja";
  if (diff < 3600) return Math.floor(diff / 60) + " mnt";
  if (diff < 86400) return Math.floor(diff / 3600) + " jam";
  if (diff < 604800) return Math.floor(diff / 86400) + " hr";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}
function lastSeenText(ts) {
  const d = parseTs(ts);
  if (!d) return "";
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "terakhir dilihat baru saja";
  if (diff < 3600) return "terakhir dilihat " + Math.floor(diff / 60) + " mnt lalu";
  if (diff < 86400) return "terakhir dilihat " + Math.floor(diff / 3600) + " jam lalu";
  return "terakhir dilihat " + d.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
}

/* ---------- toast ---------- */
function toast(msg, type = "") {
  let wrap = document.querySelector(".toast-wrap");
  if (!wrap) { wrap = document.createElement("div"); wrap.className = "toast-wrap"; document.body.appendChild(wrap); }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; setTimeout(() => t.remove(), 300); }, 2600);
}

/* ---------- ripple effect ---------- */
function bindRipple(root = document) {
  root.querySelectorAll(".ripple, .icon-btn, .fab, .btn, .list-item, .bottom-nav a, .segment button").forEach((el) => {
    if (el.dataset.rp) return;
    el.dataset.rp = "1";
    el.addEventListener("pointerdown", (e) => {
      const r = el.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const span = document.createElement("span");
      span.className = "rp";
      span.style.width = span.style.height = size + "px";
      span.style.left = e.clientX - r.left - size / 2 + "px";
      span.style.top = e.clientY - r.top - size / 2 + "px";
      el.appendChild(span);
      setTimeout(() => span.remove(), 600);
    });
  });
}

/* ---------- bottom nav ---------- */
function setupBottomNav(active) {
  const nav = document.createElement("nav");
  nav.className = "bottom-nav";
  const items = [
    { id: "chats", icon: "💬", label: "Chat", href: "home.html" },
    { id: "friends", icon: "👥", label: "Teman", href: "friends.html" },
    { id: "groups", icon: "👥", label: "Grup", href: "groups.html" },
    { id: "notif", icon: "🔔", label: "Notif", href: "notifications.html" },
    { id: "profile", icon: "👤", label: "Profil", href: "profile.html" },
  ];
  nav.innerHTML = items.map((i) => `<a href="${i.href}" class="${i.id === active ? "active" : ""}" data-id="${i.id}"><span class="bi">${i.icon}</span><span>${i.label}</span>${i.id === "notif" ? '<span class="badge hidden" id="navNotifBadge">0</span>' : ""}</a>`).join("");
  document.body.appendChild(nav);
  return nav;
}

function setNavNotifBadge(count) {
  const b = document.getElementById("navNotifBadge");
  if (!b) return;
  count = Number(count) || 0;
  b.textContent = count > 99 ? "99+" : count;
  b.classList.toggle("hidden", count === 0);
}

/* ---------- socket (shared) ---------- */
let _socket = null;
function getSocket() {
  if (_socket) return _socket;
  _socket = io({ auth: { token: localStorage.getItem("token") } });
  return _socket;
}

/* ---------- theme ---------- */
function applyTheme() {
  const t = localStorage.getItem("theme");
  if (t === "dark" || (!t && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
}

/* ---------- util: open bottom sheet ---------- */
function openSheet(html) {
  let bd = document.querySelector(".sheet-backdrop");
  if (!bd) { bd = document.createElement("div"); bd.className = "sheet-backdrop"; document.body.appendChild(bd); }
  bd.innerHTML = `<div class="sheet"><div class="grab"></div>${html}</div>`;
  requestAnimationFrame(() => bd.classList.add("open"));
  bd.onclick = (e) => { if (e.target === bd) closeSheet(); };
  return bd;
}
function closeSheet() {
  const bd = document.querySelector(".sheet-backdrop");
  if (bd) { bd.classList.remove("open"); setTimeout(() => bd.remove(), 280); }
}

/* ---------- confirm dialog ---------- */
function confirmDialog(title, message, onYes, yesLabel = "Ya") {
  const bd = openSheet(`<h3>${escapeHtml(title)}</h3><p class="muted" style="margin-bottom:16px;font-size:14px;line-height:1.5">${escapeHtml(message)}</p>
    <div style="display:flex;gap:10px">
      <button class="btn btn-ghost" onclick="closeSheet()">Batal</button>
      <button class="btn btn-danger" id="cfmYes">${escapeHtml(yesLabel)}</button>
    </div>`);
  bd.querySelector("#cfmYes").onclick = () => { closeSheet(); onYes(); };
}
