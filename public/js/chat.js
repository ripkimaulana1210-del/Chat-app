if (!requireAuth()) throw new Error("no auth");

const me = JSON.parse(localStorage.getItem("user") || "{}");
const params = new URLSearchParams(location.search);
let friendId = parseInt(params.get("friend"), 10);
if (!friendId) location.href = "home.html";

const messagesEl = document.getElementById("messages");
const form = document.getElementById("form");
const input = document.getElementById("input");
const typingEl = document.getElementById("typing");
const fileInput = document.getElementById("fileInput");
const uploadStatus = document.getElementById("uploadStatus");

let friend = {};
let peerId = friendId;
let peerOnline = false;
const sentMessages = new Map();

const socket = io({ auth: { token: localStorage.getItem("token") } });

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function parseTs(ts) {
  if (typeof ts === "string" && ts.includes("-")) return new Date(ts.replace(" ", "T") + "Z");
  return new Date(Number(ts) * 1000);
}

function formatTime(ts) {
  return parseTs(ts).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDateLabel(ts) {
  const d = parseTs(ts);
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Hari ini";
  if (d.toDateString() === yest.toDateString()) return "Kemarin";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

let lastDate = null;
function maybeDateDivider(ts) {
  const d = parseTs(ts).toDateString();
  if (d !== lastDate) {
    lastDate = d;
    const div = document.createElement("div");
    div.className = "date-divider";
    div.textContent = formatDateLabel(iso);
    messagesEl.appendChild(div);
  }
}

function appendMessage(msg, isHistory) {
  maybeDateDivider(msg.created_at);
  const li = document.createElement("li");
  const mine = msg.sender_id === me.id;
  li.className = mine ? "me" : "other";
  li.dataset.id = msg.id;

  let html = "";
  if (msg.deleted) {
    html += `<span class="text" style="font-style:italic;opacity:.6">Pesan dihapus</span>`;
  } else {
    if (msg.media_path) {
      if (msg.media_type === "image") {
        html += `<img src="${msg.media_path}" class="media" onclick="window.open('${msg.media_path}','_blank')">`;
      } else {
        html += `<a class="file-link" href="${msg.media_path}" target="_blank">📄 File attachment</a>`;
      }
    }
    if (msg.text) html += `<span class="text">${escapeHtml(msg.text)}</span>`;
  }
  if (mine && !msg.deleted) {
    html += ` <span class="edit-btn" onclick="editMsg(${msg.id})" title="Edit">✎</span>`;
    html += ` <span class="del-btn" onclick="deleteMsg(${msg.id})" title="Hapus">🗑</span>`;
  }

  const ticks = mine
    ? `<span class="ticks ${msg.is_read ? "read" : ""}">${msg.is_read ? "✓✓" : "✓"}</span>`
    : "";
  const editedTag = msg.edited ? ` <span class="edited">(edit)</span>` : "";
  html += `<span class="meta"><span class="time">${formatTime(msg.created_at)}</span>${editedTag}${ticks}</span>`;
  li.innerHTML = html;
  messagesEl.appendChild(li);

  if (mine) sentMessages.set(msg.id, li);
}

window.editMsg = function (id) {
  const li = messagesEl.querySelector(`li[data-id="${id}"]`);
  const cur = li.querySelector(".text") ? li.querySelector(".text").textContent : "";
  const txt = prompt("Edit pesan:", cur);
  if (txt === null) return;
  fetch(`/api/messages/${friendId}/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + localStorage.getItem("token") },
    body: JSON.stringify({ text: txt }),
  })
    .then((r) => r.json())
    .then((d) => {
      if (d.message) {
        li.querySelector(".text").textContent = d.message.text;
      } else alert(d.error);
    });
};

window.deleteMsg = function (id) {
  if (!confirm("Hapus pesan ini?")) return;
  fetch(`/api/messages/${friendId}/${id}`, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + localStorage.getItem("token") },
  })
    .then((r) => r.json())
    .then((d) => {
      if (d.ok) {
        const li = messagesEl.querySelector(`li[data-id="${id}"]`);
        if (li) li.querySelector(".text").outerHTML = `<span class="text" style="font-style:italic;opacity:.6">Pesan dihapus</span>`;
      } else alert(d.error);
    });
};

function scrollDown() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function loadConversation() {
  try {
    const data = await api("/api/messages/" + friendId);
    friend = data.friend;
    document.getElementById("peerName").textContent = friend.username;
    document.getElementById("peerAvatar").textContent = (friend.username || "?")[0].toUpperCase();
    document.title = friend.username + " - Ace Chat";
    peerId = friend.id;
    data.messages.forEach((m) => appendMessage(m, true));
    scrollDown();
  } catch (e) {
    alert(e.message);
  }
}

/* Presence */
function updatePresence(online) {
  peerOnline = online;
  const el = document.getElementById("peerStatus");
  if (online) {
    el.textContent = "online";
    el.classList.add("online");
  } else {
    el.classList.remove("online");
    el.textContent = "terakhir dilihat baru saja";
  }
}

/* Realtime messages */
socket.on("private_message", (msg) => {
  if (msg.sender_id !== friendId && msg.sender_id !== me.id) return;
  const tmp = messagesEl.querySelector('li[data-id^="tmp_"]');
  if (tmp) { tmp.remove(); sentMessages.delete("tmp"); }
  appendMessage(msg);
  scrollDown();
  if (msg.sender_id === friendId) {
    socket.emit("message_read", { senderId: friendId });
  }
});

/* Read receipt -> update centang jadi biru */
socket.on("message_read", (data) => {
  if (data.readerId !== friendId) return;
  sentMessages.forEach((li, id) => {
    const t = li.querySelector(".ticks");
    if (t && !t.classList.contains("read")) {
      t.classList.add("read");
      t.textContent = "✓✓";
    }
  });
});

socket.on("message_edited", (data) => {
  if (data.senderId !== friendId && data.senderId !== me.id) return;
  const li = messagesEl.querySelector(`li[data-id="${data.messageId}"]`);
  if (li && li.querySelector(".text")) li.querySelector(".text").textContent = data.text;
});

socket.on("message_deleted", (data) => {
  const li = messagesEl.querySelector(`li[data-id="${data.messageId}"]`);
  if (li) {
    const t = li.querySelector(".text");
    if (t) t.outerHTML = `<span class="text" style="font-style:italic;opacity:.6">Pesan dihapus</span>`;
  }
});

/* Typing */
let typingTimer;
input.addEventListener("input", () => {
  socket.emit("typing", { receiverId: friendId, isTyping: true });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    socket.emit("typing", { receiverId: friendId, isTyping: false });
  }, 1500);
});

socket.on("typing", (data) => {
  if (data.senderId === friendId) {
    typingEl.hidden = !data.isTyping;
    scrollDown();
  }
});

/* Send text (optimistic UI) */
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  const tempId = "tmp_" + Date.now();
  const optimistic = {
    id: tempId,
    sender_id: me.id,
    receiver_id: friendId,
    text,
    media_path: null,
    media_type: null,
    is_read: 0,
    created_at: Math.floor(Date.now() / 1000),
  };
  appendMessage(optimistic);
  scrollDown();
  socket.emit("private_message", { receiverId: friendId, text });
});

/* Send media */
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append("media", file);
  fd.append("receiverId", friendId);
  uploadStatus.hidden = false;
  uploadStatus.textContent = "Mengunggah " + file.name + "...";
  try {
    const token = localStorage.getItem("token");
    const res = await fetch("/api/upload/upload", {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload gagal");
  } catch (e) {
    alert(e.message);
  } finally {
    uploadStatus.hidden = true;
    fileInput.value = "";
  }
});

socket.on("connect", () => {
  loadConversation();
  socket.emit("request_presence", { userId: friendId });
});

socket.on("presence", (data) => {
  if (data.userId === friendId) updatePresence(data.online);
});
