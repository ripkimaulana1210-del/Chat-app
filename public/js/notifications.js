if (!requireAuth()) throw new Error("no auth");
applyTheme();

const listEl = document.getElementById("notifList");

const ICONS = {
  friend_request: "👋",
  friend_accepted: "🤝",
  message: "💬",
  group_invite: "👥",
  call_missed: "📞",
};

async function load() {
  try {
    const data = await api("/api/notifications");
    if (!data.notifications.length) {
      listEl.innerHTML = "";
      document.getElementById("notifEmpty").classList.remove("hidden");
      return;
    }
    document.getElementById("notifEmpty").classList.add("hidden");
    listEl.innerHTML = data.notifications.map((n) => `
      <div class="list-item ${n.is_read ? "" : "unread"}" data-id="${n.id}" data-ref="${n.reference_id || ""}" data-type="${n.type}">
        <div class="avatar sm" style="background:var(--surface-2);font-size:20px">${ICONS[n.type] || "🔔"}</div>
        <div class="li-body">
          <div class="li-title">${escapeHtml(n.title)}</div>
          <div class="li-sub">${escapeHtml(n.body)}</div>
        </div>
        <div class="li-right"><div class="li-time">${timeAgo(n.created_at)}</div></div>
      </div>`).join("");
    bindRipple(listEl);
    listEl.querySelectorAll(".list-item").forEach((item) => {
      item.onclick = () => handleClick(item);
    });
  } catch (e) { toast(e.message, "error"); }
}

async function handleClick(item) {
  const id = item.dataset.id;
  const type = item.dataset.type;
  const ref = item.dataset.ref;
  try { await api(`/api/notifications/${id}/read`, "POST"); } catch (e) {}
  if (type === "friend_request") location.href = "home.html?tab=requests";
  else if (type === "friend_accepted" && ref) location.href = "chat.html?conversation=" + ref;
  else if (type === "group_invite" && ref) location.href = "chat.html?conversation=" + ref;
  else if (type === "message" && ref) location.href = "chat.html?conversation=" + ref;
  else load();
}

document.getElementById("readAll").onclick = async () => {
  try { await api("/api/notifications/read-all", "POST"); toast("Semua dibaca", "success"); load(); }
  catch (e) { toast(e.message, "error"); }
};

const socket = getSocket();
socket.on("notification_count", () => {});

setupBottomNav("notif");
bindRipple(document);
load();
