if (!requireAuth()) throw new Error("no auth");
applyTheme();

const me = getMe();
const socket = getSocket();

let conversations = [];
let friends = [];
let incoming = [];
let outgoing = [];
let onlineSet = new Set();
let typingMap = {}; // conversationId -> { userId, ts }
const favSet = new Set();

/* ---------- DOM ---------- */
const el = (id) => document.getElementById(id);
const chatListEl = el("chatList");
const friendListEl = el("friendList");
const incomingEl = el("incomingList");
const outgoingEl = el("outgoingList");
const storyRow = el("storyRow");
const searchInput = el("searchInput");
const searchWrap = el("siWrap");
const tabSearch = el("tab-search");
const searchResults = el("searchResults");
let currentTab = "chats";
let loadedOnce = false;

/* ===================== Pull to refresh ===================== */
(function setupPTR() {
  const scroller = el("scroll");
  const ptr = el("ptr");
  if (!scroller || !ptr) return;
  let startY = 0, pulling = false, dist = 0;
  scroller.addEventListener("touchstart", (e) => {
    if (scroller.scrollTop <= 0) { startY = e.touches[0].clientY; pulling = true; }
  });
  scroller.addEventListener("touchmove", (e) => {
    if (!pulling) return;
    dist = e.touches[0].clientY - startY;
    if (dist > 0 && scroller.scrollTop <= 0) {
      ptr.classList.add("show");
      if (dist > 70) dist = 70;
    } else {
      ptr.classList.remove("show"); pulling = false;
    }
  });
  scroller.addEventListener("touchend", () => {
    if (pulling && dist > 56) { loadAll(); }
    ptr.classList.remove("show"); pulling = false; dist = 0;
  });
})();

/* ---------- initial presence ---------- */
if (me && me.username) el("meStatus").textContent = me.status || "Senang chat denganmu ✨";

/* ===================== Renderers ===================== */
function avatarHTML(user, { cls = "", online = false, size = "" } = {}) {
  const style = avatarStyle(user);
  const dot = online ? `<span class="online-dot"></span>` : "";
  return `<div class="avatar ${cls} ${size}" style="${style}">${avatarText(user)}${dot}</div>`;
}

function renderStories() {
  const fav = friends.filter((f) => favSet.has(f.id));
  const onlineFriends = friends.filter((f) => onlineSet.has(f.id));
  const items = [];
  items.push(`<div class="story" onclick="location.href='profile.html'"><div class="ring me"><div class="avatar lg">${initials(me.username)}</div></div><div class="s-name">Status</div></div>`);
  [...fav, ...onlineFriends].slice(0, 12).forEach((f) => {
    items.push(`<div class="story" onclick="openChatWith(${f.id})"><div class="ring"><div class="avatar" style="${avatarStyle(f)}">${avatarText(f)}${onlineSet.has(f.id) ? '<span class="online-dot"></span>' : ''}</div></div><div class="s-name">${escapeHtml(f.username)}</div></div>`);
  });
  if (items.length <= 1) {
    storyRow.innerHTML = `<div class="story" onclick="location.href='addfriend.html'"><div class="ring me"><div class="avatar lg">＋</div></div><div class="s-name">Tambah</div></div>`;
    return;
  }
  storyRow.innerHTML = items.join("");
}

function chatRow(conv) {
  const peer = conv.members && conv.members[0];
  const isGroup = conv.type === "group";
  const online = !isGroup && peer && onlineSet.has(peer.id);
  const typing = typingMap[conv.id];
  let sub;
  if (typing) sub = `<span class="typing-sub">sedang mengetik…</span>`;
  else sub = escapeHtml(conv.last_message || "Mulai percakapan");
  const fav = favSet.has(peer ? peer.id : -1);
  const favBtn = !isGroup && peer ? `<button class="fav-btn ${fav ? "on" : ""}" onclick="event.stopPropagation();toggleFav(${peer.id}, this)">${fav ? "★" : "☆"}</button>` : "";
  return `<div class="list-item" data-conv="${conv.id}" onclick="openConversation(${conv.id})">
    ${avatarHTML(peer, { online })}
    <div class="li-body">
      <div class="li-title">${escapeHtml(conv.title || "Grup")}${online ? ' <span style="font-size:11px;color:var(--online);font-weight:500">online</span>' : ""}</div>
      <div class="li-sub">${sub}</div>
    </div>
    <div class="li-right">
      <div class="li-time">${timeAgo(conv.last_message_at)}</div>
      ${conv.unread > 0 ? `<div class="li-badge">${conv.unread}</div>` : ""}
      ${favBtn}
    </div>
  </div>`;
}

function renderChats() {
  if (!conversations.length) {
    chatListEl.innerHTML = "";
    el("chatEmpty").classList.remove("hidden");
    return;
  }
  el("chatEmpty").classList.add("hidden");
  const sorted = [...conversations].sort((a, b) => (b.last_message_at || 0) - (a.last_message_at || 0));
  chatListEl.innerHTML = sorted.map(chatRow).join("");
  bindRipple(chatListEl);
}

function friendRow(f) {
  const online = onlineSet.has(f.id);
  const fav = favSet.has(f.id);
  return `<div class="list-item" data-friend="${f.id}" onclick="openChatWith(${f.id})">
    ${avatarHTML(f, { online })}
    <div class="li-body">
      <div class="li-title">${escapeHtml(f.username)}</div>
      <div class="li-sub">${online ? '<span style="color:var(--online)">online</span>' : (f.status || "Teman")}</div>
    </div>
    <div class="li-right">
      <button class="fav-btn ${fav ? "on" : ""}" onclick="event.stopPropagation();toggleFav(${f.id}, this)">${fav ? "★" : "☆"}</button>
      <button class="icon-btn ripple" style="background:var(--primary-grad);width:34px;height:34px;font-size:16px" onclick="event.stopPropagation();openChatWith(${f.id})" title="Chat">💬</button>
    </div>
  </div>`;
}

function renderFriends() {
  if (!friends.length) {
    friendListEl.innerHTML = `<div class="empty-state"><div class="em">👥</div><h3>Belum ada teman</h3><p>Tambahkan teman lewat User ID.</p><button class="btn btn-primary ripple" style="max-width:200px;margin:0 auto" onclick="location.href='addfriend.html'">+ Tambah Teman</button></div>`;
    return;
  }
  friendListEl.innerHTML = friends.map(friendRow).join("");
  bindRipple(friendListEl);
}

function reqCard(r, dir) {
  const u = { id: r.sender_id || r.receiver_id, username: r.username, avatar: r.avatar, user_id: r.user_id };
  if (dir === "in") {
    return `<div class="req-card" data-req="${r.id}">
      ${avatarHTML(u)}
      <div class="rc-body"><h4>${escapeHtml(r.username)}</h4><p>${escapeHtml(r.user_id)} · ingin berteman</p></div>
      <div class="req-actions">
        <button class="req-reject" onclick="respondReq(${r.id},'reject')">Tolak</button>
        <button class="req-accept" onclick="respondReq(${r.id},'accept')">Terima</button>
      </div>
    </div>`;
  }
  return `<div class="req-card">
    ${avatarHTML(u)}
    <div class="rc-body"><h4>${escapeHtml(r.username)}</h4><p>${escapeHtml(r.user_id)} · tertunda…</p></div>
    <div class="req-actions"><button class="req-reject" onclick="cancelReq(${r.id})">Batal</button></div>
  </div>`;
}

function renderRequests() {
  incomingEl.innerHTML = incoming.length ? incoming.map((r) => reqCard(r, "in")).join("") : `<div class="empty-state" style="padding:24px"><p>Belum ada permintaan masuk.</p></div>`;
  outgoingEl.innerHTML = outgoing.length ? outgoing.map((r) => reqCard(r, "out")).join("") : `<div class="empty-state" style="padding:24px"><p>Belum ada permintaan terkirim.</p></div>`;
  updateNotifBadge();
}

/* ===================== Navigation ===================== */
function openConversation(id) { location.href = "chat.html?conversation=" + id; }
function openChatWith(friendId) {
  const conv = conversations.find((c) => c.type === "private" && c.members && c.members[0] && c.members[0].id === friendId);
  if (conv) openConversation(conv.id);
  else location.href = "chat.html?friend=" + friendId;
}

function setTab(tab) {
  currentTab = tab;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  ["chats", "friends", "requests", "search"].forEach((t) => el("tab-" + t).classList.toggle("hidden", t !== tab));
  if (tab === "friends") renderFriends();
  if (tab === "requests") { loadRequests(); renderRequests(); }
  if (tab === "chats") { renderChats(); renderStories(); }
}

/* ===================== Data loading ===================== */
async function loadAll() {
  showSkeleton();
  try {
    const [convRes, frRes, incRes, outRes] = await Promise.all([
      api("/api/conversations"),
      api("/api/friends"),
      api("/api/friend-requests/incoming"),
      api("/api/friend-requests/outgoing"),
    ]);
    conversations = convRes.conversations || [];
    friends = frRes.friends || [];
    friends.forEach((f) => { if (f.is_favorite) favSet.add(f.id); });
    incoming = incRes.requests || [];
    outgoing = outRes.requests || [];
    hideSkeleton();
    renderChats(); renderStories(); renderRequests();
    updateNotifBadge();
    loadedOnce = true;
  } catch (e) {
    hideSkeleton();
    if (e.message.includes("Token")) logout();
    else toast(e.message, "error");
  }
}

function showSkeleton() {
  const sk = el("skeleton");
  sk.classList.remove("hidden");
  sk.innerHTML = Array.from({ length: 6 }).map(() => `<div class="sk-row"><div class="skeleton sk-av"></div><div style="flex:1"><div class="skeleton sk-line w60" style="margin-bottom:8px"></div><div class="skeleton sk-line w40"></div></div></div>`).join("");
}
function hideSkeleton() { el("skeleton").classList.add("hidden"); }

/* ===================== Friend requests ===================== */
async function respondReq(id, action) {
  try {
    await api(`/api/friend-requests/${id}/respond`, "POST", { action });
    toast(action === "accept" ? "Permintaan diterima" : "Permintaan ditolak", "success");
    await loadAll();
    setTab("chats");
  } catch (e) { toast(e.message, "error"); }
}
async function cancelReq(id) {
  try { await api(`/api/friend-requests/${id}/cancel`, "DELETE"); await loadAll(); }
  catch (e) { toast(e.message, "error"); }
}

async function toggleFav(friendId, btn) {
  const on = !favSet.has(friendId);
  if (on) favSet.add(friendId); else favSet.delete(friendId);
  btn.classList.toggle("on", on);
  btn.textContent = on ? "★" : "☆";
  try { await api(`/api/friends/${friendId}/favorite`, "PUT", { favorite: on }); } catch (e) {}
  renderStories();
}

/* ===================== Search ===================== */
let searchTimer;
searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim();
  searchWrap.classList.toggle("has-value", q.length > 0);
  clearTimeout(searchTimer);
  if (!q) { setTab("chats"); return; }
  searchTimer = setTimeout(() => doSearch(q), 250);
});
el("searchClear").onclick = () => { searchInput.value = ""; searchWrap.classList.remove("has-value"); setTab("chats"); };

async function doSearch(q) {
  setTab("search");
  searchResults.innerHTML = `<div class="sk-row"><div class="skeleton sk-av"></div><div class="skeleton sk-line w60"></div></div>`;
  try {
    const r = await api("/api/search?q=" + encodeURIComponent(q));
    let html = "";
    if (r.friends.length) {
      html += `<div class="sr-group">Teman</div>`;
      html += r.friends.map((f) => `<div class="list-item" onclick="openChatWith(${f.id})">${avatarHTML(f, { online: onlineSet.has(f.id) })}<div class="li-body"><div class="li-title">${escapeHtml(f.username)}</div><div class="li-sub">${escapeHtml(f.user_id || "")}</div></div></div>`).join("");
    }
    if (r.conversations.length) {
      html += `<div class="sr-group">Percakapan</div>`;
      html += r.conversations.map((c) => `<div class="list-item" onclick="openConversation(${c.id})">${avatarHTML(c, {})}<div class="li-body"><div class="li-title">${escapeHtml(c.title || c.name)}</div><div class="li-sub">${escapeHtml(c.last_message || "")}</div></div></div>`).join("");
    }
    if (r.groups.length) {
      html += `<div class="sr-group">Grup</div>`;
      html += r.groups.map((g) => `<div class="list-item" onclick="openConversation(${g.conversationId})">${avatarHTML(g, {})}<div class="li-body"><div class="li-title">${escapeHtml(g.name)}</div><div class="li-sub">Grup</div></div></div>`).join("");
    }
    if (!r.friends.length && !r.conversations.length && !r.groups.length) {
      html = `<div class="empty-state"><div class="em">🔍</div><h3>Tidak ditemukan</h3><p>Tidak ada hasil untuk "${escapeHtml(q)}".</p></div>`;
    }
    searchResults.innerHTML = html;
    bindRipple(searchResults);
  } catch (e) { searchResults.innerHTML = `<p class="muted" style="padding:20px;text-align:center">${escapeHtml(e.message)}</p>`; }
}

/* ===================== Notifications badge ===================== */
let notifUnread = 0;
function updateNotifBadge() {
  const dot = el("notifDot");
  const total = notifUnread + incoming.length;
  dot.classList.toggle("hidden", total === 0);
  if (typeof setNavNotifBadge === "function") setNavNotifBadge(total);
  const badge = el("reqBadge");
  badge.textContent = incoming.length;
  badge.classList.toggle("hidden", incoming.length === 0);
}
el("notifBtn").onclick = () => location.href = "notifications.html";
el("themeBtn").onclick = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  if (next === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
  localStorage.setItem("theme", next);
  toast(next === "dark" ? "Mode gelap" : "Mode terang");
};

/* ===================== FAB ===================== */
el("fab").onclick = () => {
  const m = el("fabMenu");
  m.classList.toggle("hidden");
};
document.addEventListener("click", (e) => {
  const m = el("fabMenu");
  if (!m.classList.contains("hidden") && !m.contains(e.target) && e.target !== el("fab")) m.classList.add("hidden");
});

/* ===================== Create group sheet ===================== */
async function openCreateGroup() {
  el("fabMenu").classList.add("hidden");
  const friendsArr = friends;
  if (!friendsArr.length) { toast("Tambah teman dulu untuk buat grup", "error"); return; }
  const opts = friendsArr.map((f) => `<label class="gmem"><input type="checkbox" value="${f.id}"> ${escapeHtml(f.username)}</label>`).join("");
  const bd = openSheet(`<h3>Buat Grup Baru</h3>
    <div class="field"><label>Nama Grup</label><input id="grpName" placeholder="Nama grup" maxlength="40"></div>
    <div class="field"><label>Deskripsi (opsional)</label><input id="grpDesc" placeholder="Tentang grup" maxlength="200"></div>
    <div class="field"><label>Pilih Anggota</label><div class="gmem-list">${opts}</div></div>
    <button class="btn btn-primary ripple" id="grpCreate">Buat Grup</button>`);
  bd.querySelector("#grpCreate").onclick = async () => {
    const name = bd.querySelector("#grpName").value.trim();
    if (!name) { toast("Nama grup wajib", "error"); return; }
    const memberIds = [...bd.querySelectorAll(".gmem input:checked")].map((c) => Number(c.value));
    try {
      const res = await api("/api/groups", "POST", { name, description: bd.querySelector("#grpDesc").value.trim(), memberIds });
      closeSheet();
      toast("Grup dibuat", "success");
      await loadAll();
      openConversation(res.group.conversationId);
    } catch (e) { toast(e.message, "error"); }
  };
}

/* ===================== Socket events ===================== */
socket.on("new_message", (data) => {
  const conv = conversations.find((c) => c.id === data.conversationId);
  if (conv) {
    const preview = data.message.media_type === "image" ? "📷 Foto" : data.message.media_type === "video" ? "📹 Video" : data.message.media_type === "file" ? "📎 File" : (data.message.text || "");
    conv.last_message = preview;
    conv.last_message_at = data.message.created_at;
    if (data.message.sender_id !== me.id) conv.unread = (conv.unread || 0) + 1;
    renderChats();
  } else {
    loadAll();
  }
});

socket.on("typing", (data) => {
  if (data.userId === me.id) return;
  if (data.isTyping) typingMap[data.conversationId] = { userId: data.userId, ts: Date.now() };
  else delete typingMap[data.conversationId];
  if (currentTab === "chats") renderChats();
});

socket.on("read_receipt", (data) => {
  const conv = conversations.find((c) => c.id === data.conversationId);
  if (conv && data.by !== me.id) { conv.unread = 0; renderChats(); }
});

socket.on("messages_delivered", (data) => {
  const conv = conversations.find((c) => c.id === data.conversationId);
  if (conv) renderChats();
});

socket.on("presence", (data) => {
  if (data.online) onlineSet.add(data.userId); else onlineSet.delete(data.userId);
  friends.forEach((f) => { if (f.id === data.userId) f.is_online = data.online; });
  renderChats(); renderStories();
  if (currentTab === "friends") renderFriends();
});

socket.on("friend_request_received", () => loadAll());
socket.on("friend_request_accepted", () => { toast("Pertemanan baru! 🎉", "success"); loadAll(); });
socket.on("friend_request_cancelled", () => loadAll());
socket.on("group_invite", () => { toast("Anda ditambahkan ke grup", "success"); loadAll(); });

socket.on("notification_count", (data) => {
  if (data && typeof data.count === "number") notifUnread = data.count;
  else notifUnread = 0;
  updateNotifBadge();
  if (typeof setNavNotifBadge === "function") setNavNotifBadge(notifUnread + incoming.length);
});

loadAll();
socket.on("connect", () => { if (!loadedOnce) return; loadAll(); });

setupBottomNav("chats");
bindRipple(document);
