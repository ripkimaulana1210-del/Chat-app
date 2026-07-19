if (!requireAuth()) throw new Error("no auth");
applyTheme();

const params = new URLSearchParams(location.search);
const viewUserId = params.get("user");
const me = getMe();

async function loadSelf() {
  try {
    const data = await api("/api/auth/me");
    const u = data.user;
    renderProfile(u, true);
    drawQR(document.getElementById("qrCanvas"), u.user_id);
  } catch (e) {
    if (e.message.includes("Token")) logout(); else toast(e.message, "error");
  }
}

async function loadOther(userId) {
  try {
    const data = await api("/api/users/" + userId);
    const u = data.user;
    document.getElementById("hdrTitle").textContent = "Profil";
    document.getElementById("hdrSub").textContent = u.is_online ? "online" : "offline";
    document.getElementById("qrSection").classList.add("hidden");
    document.getElementById("editSection").classList.add("hidden");
    document.getElementById("menuList").classList.add("hidden");
    document.getElementById("changeAvatar").classList.add("hidden");
    renderProfile(u, false);
    const info = document.getElementById("otherInfo");
    info.classList.remove("hidden");
    info.innerHTML = `
      <div class="field"><label>User ID</label><div style="font-weight:700;letter-spacing:1px;color:var(--primary-2)">${escapeHtml(u.user_id)}</div></div>
      <div class="field"><label>Status</label><div>${escapeHtml(u.status || "-")}</div></div>
      <button class="btn btn-primary ripple" id="startChat" style="margin-top:8px">💬 Mulai Chat</button>`;
    document.getElementById("startChat").onclick = () => location.href = "chat.html?friend=" + u.id;
  } catch (e) { toast(e.message, "error"); }
}

function renderProfile(u, isSelf) {
  const av = document.getElementById("avatarBox");
  av.style.cssText = avatarStyle(u) + ";width:88px;height:88px";
  av.textContent = avatarText(u);
  document.getElementById("username").textContent = u.username;
  document.getElementById("status").textContent = u.status || "-";
  document.getElementById("userId").textContent = u.user_id;
  if (isSelf) {
    document.getElementById("editName").value = u.username;
    document.getElementById("editStatus").value = u.status || "";
  }
}

function showQR() {
  document.getElementById("qrSection").classList.remove("hidden");
  const u = me;
  drawQR(document.getElementById("qrCanvas"), u.user_id);
  document.getElementById("qrSection").scrollIntoView({ behavior: "smooth" });
}

function toggleEdit() {
  const s = document.getElementById("editSection");
  const show = s.classList.contains("hidden");
  s.classList.toggle("hidden");
  if (show) { document.getElementById("qrSection").classList.add("hidden"); s.scrollIntoView({ behavior: "smooth" }); }
}

document.getElementById("saveBtn").onclick = async () => {
  const name = document.getElementById("editName").value.trim();
  const status = document.getElementById("editStatus").value.trim();
  if (!name) { toast("Nama wajib diisi", "error"); return; }
  try {
    const data = await api("/api/users/me", "PUT", { username: name, status });
    setMe(data.user);
    renderProfile(data.user, true);
    toast("Profil diperbarui", "success");
  } catch (e) { toast(e.message, "error"); }
};

document.getElementById("changeAvatar").onclick = () => document.getElementById("avatarInput").click();
document.getElementById("avatarInput").onchange = async () => {
  const file = document.getElementById("avatarInput").files[0];
  if (!file) return;
  const fd = new FormData();
  fd.append("media", file);
  try {
    const res = await fetch("/api/users/me/avatar", { method: "POST", headers: { Authorization: "Bearer " + getToken() }, body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload gagal");
    setMe(data.user);
    renderProfile(data.user, true);
    toast("Avatar diperbarui", "success");
  } catch (e) { toast(e.message, "error"); }
};

function copyId() {
  const id = document.getElementById("userId").textContent;
  navigator.clipboard.writeText(id).then(() => toast("User ID disalin", "success"));
}
document.getElementById("copyBtn").onclick = copyId;

document.getElementById("themeBtn").onclick = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  if (cur === "dark") { document.documentElement.removeAttribute("data-theme"); localStorage.setItem("theme", "light"); }
  else { document.documentElement.setAttribute("data-theme", "dark"); localStorage.setItem("theme", "dark"); }
  toast("Tema diubah");
};

if (viewUserId) loadOther(viewUserId);
else loadSelf();

setupBottomNav("profile");
bindRipple(document);
