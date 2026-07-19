if (!requireAuth()) throw new Error("no auth");
applyTheme();

const me = getMe();
const socket = getSocket();
const params = new URLSearchParams(location.search);
let conversationId = params.get("conversation") ? parseInt(params.get("conversation"), 10) : null;
const friendId = params.get("friend") ? parseInt(params.get("friend"), 10) : null;

const messagesEl = document.getElementById("messages");
const form = document.getElementById("form");
const input = document.getElementById("input");
const typingEl = document.getElementById("typing");
const fileInput = document.getElementById("fileInput");
const uploadStatus = document.getElementById("uploadStatus");
const emojiBar = document.getElementById("emojiBar");

let conversation = null;
let peer = null; // for private
let peerOnline = false;
const sentMessages = new Map(); // server message id -> bubble element
const pendingMessages = new Map(); // tempId -> bubble element
const EMOJIS = ["😀","😁","😂","🤣","😊","😍","😘","😎","🤔","😅","😭","😡","👍","👎","👏","🙏","🔥","💯","❤️","💔","🎉","✨","🌟","😴","🤝","👋","💪","🍕","☕","🚀","✅","⚡","🌹","😇","🥳"];

/* ---------- load conversation ---------- */
async function ensureConversation() {
  if (conversationId) return conversationId;
  if (!friendId) return null;
  const convs = await api("/api/conversations");
  const found = convs.conversations.find((c) => c.type === "private" && c.members[0] && c.members[0].id === friendId);
  if (found) { conversationId = found.id; return conversationId; }
  // create a private conversation lazily via friend request accept path is not available;
  // we create on first send through the server. For display we still need an id.
  return null;
}

async function loadConversation() {
  try {
    await ensureConversation();
    if (!conversationId) {
      // resolve peer preview from friends list for display
      try {
        const fr = await api("/api/friends");
        const f = (fr.friends || []).find((x) => x.id === friendId);
        if (f) {
          peer = f;
          document.getElementById("peerName").textContent = f.username;
          document.getElementById("peerAvatar").style.cssText = avatarStyle(f) + ";width:40px;height:40px";
          document.getElementById("peerAvatar").textContent = avatarText(f);
          document.getElementById("peerStatus").textContent = f.is_online ? "online" : "offline";
        }
      } catch (_) {}
      document.getElementById("peerName").textContent = document.getElementById("peerName").textContent || "Teman";
      return;
    }
    const data = await api("/api/conversations/" + conversationId);
    conversation = data.conversation;
    if (conversation.type === "private") {
      peer = conversation.members[0];
      document.getElementById("peerName").textContent = peer.username;
      document.getElementById("peerAvatar").style.cssText = avatarStyle(peer) + ";width:40px;height:40px";
      document.getElementById("peerAvatar").textContent = avatarText(peer);
    } else {
      peer = null;
      document.getElementById("peerName").textContent = conversation.title;
      document.getElementById("peerAvatar").style.cssText = (conversation.avatar ? `background-image:url('${conversation.avatar}')` : "") + ";width:40px;height:40px";
      document.getElementById("peerAvatar").textContent = conversation.avatar ? "" : initials(conversation.title);
    }
    document.title = (peer ? peer.username : conversation.title) + " - Ace Chat";
    await loadMessages();
    socket.emit("join_conversation", { conversationId });
    socket.emit("mark_read", { conversationId });
  } catch (e) {
    toast(e.message, "error");
  }
}

async function loadMessages() {
  try {
    const data = await api("/api/messages/" + conversationId);
    messagesEl.innerHTML = "";
    lastDate = null;
    data.messages.forEach((m) => appendMessage(m, true));
    scrollDown();
    socket.emit("mark_read", { conversationId });
  } catch (e) { toast(e.message, "error"); }
}

/* ---------- render message ---------- */
let lastDate = null;
function maybeDateDivider(ts) {
  const d = parseTs(ts);
  if (!d) return;
  const key = d.toDateString();
  if (key !== lastDate) {
    lastDate = key;
    const div = document.createElement("div");
    div.className = "date-divider";
    const today = new Date();
    const y = new Date(); y.setDate(today.getDate() - 1);
    let label = d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    if (d.toDateString() === today.toDateString()) label = "Hari ini";
    else if (d.toDateString() === y.toDateString()) label = "Kemarin";
    div.innerHTML = `<span>${label}</span>`;
    messagesEl.appendChild(div);
  }
}

function makeBubble(msg) {
  const mine = msg.sender_id === me.id;
  const row = document.createElement("div");
  row.className = "bubble-row " + (mine ? "me" : "other");
  row.dataset.id = msg.id;

  let html = "";
  if (conversation && conversation.type === "group" && !mine) {
    const sender = conversation.members.find((m) => m.id === msg.sender_id);
    html += `<div class="group-sender">${escapeHtml(sender ? sender.username : "User")}</div>`;
  }
  html += `<div class="bubble">`;
  if (mine) html += `<div class="actions"><button onclick="editMsg(${msg.id})" title="Edit">✎</button><button onclick="deleteMsg(${msg.id})" title="Hapus">🗑</button></div>`;
  if (msg.deleted) {
    html += `<span class="deleted">Pesan dihapus</span>`;
  } else {
    if (msg.media_path) {
      if (msg.media_type === "image") html += `<img src="${msg.media_path}" class="media-img" loading="lazy" onclick="openLightbox('${msg.media_path}')">`;
      else if (msg.media_type === "video") html += `<video src="${msg.media_path}" controls class="media-img" preload="metadata"></video>`;
      else html += `<a class="media-file" href="${msg.media_path}" target="_blank" rel="noopener">📄 File attachment</a>`;
    }
    if (msg.text) html += `<span class="text">${escapeHtml(msg.text)}</span>`;
  }
  const ticks = mine ? `<span class="ticks ${msg.is_read ? "read" : (msg.status === "delivered" ? "delivered" : "")}">${msg.is_read ? "✓✓" : (msg.status === "delivered" ? "✓✓" : "✓")}</span>` : "";
  const editedTag = msg.edited ? ` <span class="edited">(edit)</span>` : "";
  html += `<span class="meta"><span class="time">${timeShort(msg.created_at)}</span>${editedTag}${ticks}</span></div>`;
  row.innerHTML = html;
  return row;
}

function appendMessage(msg, isHistory) {
  maybeDateDivider(msg.created_at);
  const row = makeBubble(msg);
  messagesEl.appendChild(row);
  if (msg.sender_id === me.id) {
    sentMessages.set(msg.id, row.querySelector(".bubble"));
    // if this was a pending optimistic message, clear it
    if (msg._tempId && pendingMessages.has(msg._tempId)) {
      const pending = pendingMessages.get(msg._tempId);
      if (pending && pending.parentNode) pending.parentNode.remove();
      pendingMessages.delete(msg._tempId);
    }
  }
  return row;
}

function openLightbox(src) {
  let lb = document.querySelector(".lightbox");
  if (!lb) { lb = document.createElement("div"); lb.className = "lightbox"; document.body.appendChild(lb); lb.onclick = () => lb.classList.remove("open"); }
  lb.innerHTML = `<img src="${src}">`;
  lb.classList.add("open");
}

/* ---------- socket events ---------- */
socket.on("new_message", (data) => {
  if (data.conversationId !== conversationId) return;
  const msg = data.message;
  if (msg.sender_id === me.id) {
    // server echo of our own message: replace optimistic bubble if present
    const tmp = data._tempId ? String(data._tempId) : null;
    const pending = tmp ? pendingMessages.get(tmp) : null;
    if (pending) {
      const row = makeBubble(msg);
      if (pending.parentNode) pending.parentNode.replaceChild(row, pending);
      pendingMessages.delete(tmp);
      sentMessages.set(msg.id, row.querySelector(".bubble"));
      scrollDown();
      return;
    }
    // already have this id? skip to avoid duplicates
    if (sentMessages.has(msg.id)) return;
    appendMessage(msg);
    scrollDown();
    return;
  }
  appendMessage(msg);
  scrollDown();
  socket.emit("mark_read", { conversationId });
});

socket.on("typing", (data) => {
  if (data.conversationId !== conversationId || data.userId === me.id) return;
  typingEl.classList.toggle("hidden", !data.isTyping);
  const name = peer ? peer.username : "Seseorang";
  document.getElementById("typingName").textContent = data.isTyping ? name + " sedang mengetik…" : "";
  if (data.isTyping) scrollDown();
});

socket.on("read_receipt", (data) => {
  if (data.conversationId !== conversationId) return;
  sentMessages.forEach((b) => {
    const t = b.querySelector(".ticks");
    if (t && !t.classList.contains("read")) { t.classList.add("read"); t.textContent = "✓✓"; }
  });
});

socket.on("messages_delivered", (data) => {
  if (data.conversationId !== conversationId) return;
  sentMessages.forEach((b) => {
    const t = b.querySelector(".ticks");
    if (t && !t.classList.contains("read") && t.textContent === "✓") { t.classList.add("delivered"); t.textContent = "✓✓"; }
  });
});

socket.on("message_error", (data) => {
  if (data.conversationId && data.conversationId !== conversationId) return;
  toast("Gagal mengirim pesan", "error");
});

socket.on("message_edited", (data) => {
  if (data.conversationId !== conversationId) return;
  const b = messagesEl.querySelector(`.bubble-row[data-id="${data.messageId}"] .text`);
  if (b) b.textContent = data.text;
});

socket.on("message_deleted", (data) => {
  if (data.conversationId !== conversationId) return;
  const row = messagesEl.querySelector(`.bubble-row[data-id="${data.messageId}"] .bubble`);
  if (row) {
    const t = row.querySelector(".text");
    if (t) t.outerHTML = `<span class="deleted">Pesan dihapus</span>`;
    const act = row.querySelector(".actions"); if (act) act.remove();
  }
});

socket.on("presence", (data) => {
  if (peer && data.userId === peer.id) updatePresence(data.online);
});
socket.on("connect", () => { if (conversationId) { socket.emit("join_conversation", { conversationId }); } });

/* ---------- presence display ---------- */
function updatePresence(online) {
  peerOnline = online;
  const el = document.getElementById("peerStatus");
  if (online) { el.textContent = "online"; el.style.color = "#aef"; }
  else { el.textContent = "offline"; el.style.color = ""; }
}

/* ---------- send text (optimistic) ---------- */
let typingTimer;
input.addEventListener("input", () => {
  if (!conversationId) return;
  socket.emit("typing", { conversationId, isTyping: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => socket.emit("typing", { conversationId, isTyping: false }), 1500);
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  closeEmoji();
  if (!conversationId && friendId) {
    await createPrivateConversation();
    if (!conversationId) { toast("Gagal memulai percakapan", "error"); return; }
  }
  const tempId = "tmp_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
  const optimistic = { id: tempId, _tempId: tempId, conversation_id: conversationId, sender_id: me.id, text, media_path: null, media_type: null, status: "sent", is_read: 0, created_at: Math.floor(Date.now() / 1000) };
  const row = makeBubble(optimistic);
  row.dataset.tmp = tempId;
  messagesEl.appendChild(row);
  pendingMessages.set(tempId, row);
  scrollDown();
  socket.emit("typing", { conversationId, isTyping: false });
  socket.emit("send_message", { conversationId, text, _tempId: tempId });
});

async function createPrivateConversation() {
  try {
    const res = await api("/api/conversations", "POST", { friendId });
    conversationId = res.conversation.id;
    conversation = res.conversation;
    socket.emit("join_conversation", { conversationId });
  } catch (e) { toast(e.message, "error"); }
}

/* ---------- edit / delete ---------- */
window.editMsg = function (id) {
  const b = messagesEl.querySelector(`.bubble-row[data-id="${id}"] .text`);
  const cur = b ? b.textContent : "";
  const txt = prompt("Edit pesan:", cur);
  if (txt === null) return;
  const trimmed = txt.trim();
  if (!trimmed) { toast("Pesan tidak boleh kosong", "error"); return; }
  fetch(`/api/messages/${conversationId}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
    body: JSON.stringify({ text: trimmed }),
  }).then((r) => r.json()).then((d) => { if (d && d.success === false) toast(d.message || "Gagal edit pesan", "error"); });
};
window.deleteMsg = function (id) {
  if (!confirm("Hapus pesan ini?")) return;
  fetch(`/api/messages/${conversationId}/${id}`, { method: "DELETE", headers: { Authorization: "Bearer " + getToken() } })
    .then((r) => r.json()).then((d) => { if (d && d.success === false) toast(d.message || "Gagal hapus pesan", "error"); });
};

/* ---------- media upload ---------- */
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;
  if (!conversationId && friendId) {
    await createPrivateConversation();
    if (!conversationId) { toast("Gagal memulai percakapan", "error"); fileInput.value = ""; return; }
  }
  if (!conversationId) { toast("Buka percakapan dulu", "error"); fileInput.value = ""; return; }
  const fd = new FormData();
  fd.append("media", file);
  fd.append("conversationId", conversationId);
  uploadStatus.hidden = false;
  try {
    const res = await fetch("/api/upload/media", { method: "POST", headers: { Authorization: "Bearer " + getToken() }, body: fd });
    const data = await res.json();
    if (!res.ok || (data && data.success === false)) throw new Error(data.message || "Upload gagal");
  } catch (e) { toast(e.message, "error"); }
  finally { uploadStatus.hidden = true; fileInput.value = ""; }
});

/* ---------- emoji ---------- */
document.getElementById("emojiBtn").onclick = () => {
  if (!emojiBar.classList.contains("hidden")) return closeEmoji();
  emojiBar.innerHTML = EMOJIS.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join("");
  emojiBar.classList.remove("hidden");
  emojiBar.querySelectorAll("button").forEach((b) => b.onclick = () => { input.value += b.dataset.e; input.focus(); });
};
function closeEmoji() { emojiBar.classList.add("hidden"); }

/* ---------- header buttons ---------- */
document.getElementById("peerBox").onclick = () => {
  if (peer) location.href = "profile.html?user=" + peer.id;
  else if (conversation && conversation.group_id) location.href = "groups.html?group=" + conversation.group_id;
};
document.getElementById("infoBtn").onclick = () => { if (peer) location.href = "profile.html?user=" + peer.id; };
document.getElementById("callBtn").onclick = () => toast("Panggilan akan segera hadir", "");

function scrollDown() { messagesEl.scrollTop = messagesEl.scrollHeight; }

/* ---------- mobile keyboard handling ---------- */
function setupKeyboardAvoidance() {
  if (!window.visualViewport) return;
  const vv = window.visualViewport;
  const shell = document.getElementById("shell");
  function onResize() {
    const offset = window.innerHeight - vv.height - vv.offsetTop;
    if (offset > 0) {
      shell.style.paddingBottom = offset + "px";
      document.body.classList.add("kb-open");
      scrollDown();
    } else {
      shell.style.paddingBottom = "";
      document.body.classList.remove("kb-open");
    }
  }
  vv.addEventListener("resize", onResize);
  vv.addEventListener("scroll", onResize);
  input.addEventListener("focus", () => setTimeout(onResize, 250));
}

setupBottomNav(conversation && conversation.type === "group" ? "groups" : "chats");
bindRipple(document);
setupKeyboardAvoidance();
loadConversation();
