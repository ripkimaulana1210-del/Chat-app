if (!requireAuth()) throw new Error("no auth");
applyTheme();
const me = getMe();
const socket = getSocket();
const listEl = document.getElementById("friendList");
const qEl = document.getElementById("q");
let friends = [];
const onlineSet = new Set();

async function load() {
  try {
    const [fr, conv] = await Promise.all([api("/api/friends"), api("/api/conversations")]);
    friends = fr.friends || [];
    document.getElementById("count").textContent = friends.length + " teman";
    render();
  } catch (e) { toast(e.message, "error"); }
}

function render() {
  const q = qEl.value.trim().toLowerCase();
  const filtered = friends.filter((f) => f.username.toLowerCase().includes(q));
  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="em">👥</div><h3>Belum ada teman</h3><p>Tambahkan teman lewat User ID.</p><button class="btn btn-primary ripple" style="max-width:200px;margin:0 auto" onclick="location.href='addfriend.html'">+ Tambah Teman</button></div>`;
    return;
  }
  listEl.innerHTML = filtered.map((f) => {
    const online = onlineSet.has(f.id);
    return `<div class="list-item" data-id="${f.id}" onclick="openChat(${f.id})">
      <div class="avatar" style="${avatarStyle(f)}">${avatarText(f)}${online ? '<span class="online-dot"></span>' : ''}</div>
      <div class="li-body"><div class="li-title">${escapeHtml(f.username)}</div><div class="li-sub">${online ? '<span style="color:var(--online)">online</span>' : escapeHtml(f.status || "Teman")}</div></div>
      <div class="li-right">
        <button class="icon-btn ripple" style="background:var(--primary-grad);width:34px;height:34px;font-size:16px" onclick="event.stopPropagation();openChat(${f.id})">💬</button>
        <button class="icon-btn ripple" style="background:var(--surface-2);width:34px;height:34px;font-size:15px" onclick="event.stopPropagation();location.href='profile.html?user=${f.id}'">⋯</button>
      </div>
    </div>`;
  }).join("");
  bindRipple(listEl);
}

function openChat(friendId) {
  api("/api/conversations").then((c) => {
    const found = c.conversations.find((x) => x.type === "private" && x.members[0] && x.members[0].id === friendId);
    location.href = found ? "chat.html?conversation=" + found.id : "chat.html?friend=" + friendId;
  }).catch(() => location.href = "chat.html?friend=" + friendId);
}

qEl.addEventListener("input", () => { document.getElementById("clr").style.display = qEl.value ? "block" : "none"; render(); });
document.getElementById("clr").onclick = () => { qEl.value = ""; document.getElementById("clr").style.display = "none"; render(); };

socket.on("presence", (d) => {
  if (d.online) onlineSet.add(d.userId); else onlineSet.delete(d.userId);
  render();
});

setupBottomNav("friends");
bindRipple(document);
load();
