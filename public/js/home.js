if (!requireAuth()) throw new Error("no auth");

const me = JSON.parse(localStorage.getItem("user") || "{}");
document.getElementById("me").textContent = me.username || "Realtime Messenger";

document.getElementById("addFriend").onclick = () => (location.href = "addfriend.html");
document.getElementById("logoutBtn").onclick = logout;

const chatList = document.getElementById("chatList");
const emptyEl = document.getElementById("empty");
const search = document.getElementById("search");
if (document.getElementById("startChatBtn")) {
  document.getElementById("startChatBtn").onclick = () => (location.href = "addfriend.html");
}

const socket = io({ auth: { token: localStorage.getItem("token") } });
const onlineSet = new Set();

let friends = [];

function timeAgo(ts) {
  if (!ts) return "";
  if (typeof ts === "string" && ts.includes("-")) ts = Math.floor(new Date(ts.replace(" ", "T") + "Z").getTime() / 1000);
  const diff = Date.now() / 1000 - Number(ts);
  if (diff < 60) return "Baru saja";
  if (diff < 3600) return Math.floor(diff / 60) + " mnt";
  if (diff < 86400) return Math.floor(diff / 3600) + " jam";
  return Math.floor(diff / 86400) + " hr";
}

function render(list) {
  chatList.innerHTML = "";
  if (!list.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  list.forEach((f) => {
    const div = document.createElement("div");
    div.className = "chat";
    div.dataset.id = f.id;
    div.onclick = () => (location.href = "chat.html?friend=" + f.id);
    const online = onlineSet.has(f.id);
    div.innerHTML = `
      <div class="avatar" style="${online ? "background:#1e63d0" : "background:#94a3b8"}">${(f.username || "?")[0].toUpperCase()}</div>
      <div class="info">
        <h3>${f.username}</h3>
        <p>${f.last_message || "Mulai chat"}</p>
      </div>
      <div class="right">
        <div class="time">${timeAgo(f.last_time)}</div>
        ${f.unread > 0 ? `<div class="badge">${f.unread}</div>` : ""}
      </div>`;
  });
}

socket.on("presence", (data) => {
  if (data.online) onlineSet.add(data.userId);
  else onlineSet.delete(data.userId);
  friends.forEach((f) => {
    if (f.id === data.userId) {
      const div = chatList.querySelector(`.chat[data-id="${f.id}"]`);
      if (div) {
        const av = div.querySelector(".avatar");
        av.style.background = data.online ? "#1e63d0" : "#94a3b8";
      }
    }
  });
});

socket.on("new_message", (data) => {
  if (data.senderId !== me.id) {
    const f = friends.find((x) => x.id === data.senderId);
    if (f) {
      f.last_message = data.message.text || "📎 Media";
      f.last_time = data.message.created_at;
      f.unread = (f.unread || 0) + 1;
      render(friends);
    }
  }
});

socket.on("unread_update", (data) => {
  const f = friends.find((x) => x.id === data.friendId);
  if (f) {
    f.unread = data.unread;
    render(friends);
  }
});

async function load() {
  try {
    const data = await api("/api/friends");
    friends = data.friends;
    render(friends);
  } catch (e) {
    if (e.message.includes("Token")) logout();
  }
}

search.addEventListener("input", () => {
  const q = search.value.toLowerCase();
  render(friends.filter((f) => f.username.toLowerCase().includes(q)));
});

load();

