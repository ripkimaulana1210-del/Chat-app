if (!requireAuth()) throw new Error("no auth");

async function load() {
  try {
    const data = await api("/api/auth/me");
    const u = data.user;
    document.getElementById("username").textContent = u.username;
    document.getElementById("status").textContent = u.status || "-";
    document.getElementById("userId").textContent = u.user_id;
    document.getElementById("avatar").textContent = (u.username || "?")[0].toUpperCase();
  } catch (e) {
    if (e.message.includes("Token")) logout();
    else alert(e.message);
  }
}

function copyId() {
  const id = document.getElementById("userId").textContent;
  navigator.clipboard.writeText(id).then(() => {
    const c = document.getElementById("copied");
    c.hidden = false;
    setTimeout(() => (c.hidden = true), 1500);
  }).catch(() => {
    const t = document.getElementById("userId");
    const r = document.createRange();
    r.selectNode(t);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand("copy");
    sel.removeAllRanges();
    const c = document.getElementById("copied");
    c.hidden = false;
    setTimeout(() => (c.hidden = true), 1500);
  });
}

load();
