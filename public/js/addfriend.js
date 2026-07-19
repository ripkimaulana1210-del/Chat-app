if (!requireAuth()) throw new Error("no auth");
applyTheme();

const me = getMe();
document.getElementById("myId").textContent = me.user_id || "-";
document.getElementById("copyMine").onclick = () => {
  navigator.clipboard.writeText(me.user_id || "").then(() => toast("User ID disalin", "success"));
};

const resultEl = document.getElementById("result");
const input = document.getElementById("userid");
const siWrap = document.getElementById("siWrap");
const clearBtn = document.getElementById("clearBtn");

input.addEventListener("input", () => siWrap.classList.toggle("has-value", input.value.length > 0));
clearBtn.onclick = () => { input.value = ""; siWrap.classList.remove("has-value"); resultEl.innerHTML = ""; input.focus(); };

async function doSearch() {
  const id = input.value.trim();
  if (!id) { resultEl.innerHTML = `<div class="af-error">Masukkan User ID terlebih dahulu.</div>`; return; }
  if (!/^\d{8}$/.test(id)) {
    resultEl.innerHTML = `<div class="af-error">User ID harus terdiri dari 8 angka.</div>`; return;
  }
  if (id === (me.user_id || "")) {
    resultEl.innerHTML = `<div class="af-error">Tidak bisa menambahkan diri sendiri.</div>`; return;
  }
  resultEl.innerHTML = `<div class="af-empty">Mencari "${escapeHtml(id)}"…</div>`;
  try {
    const data = await api("/api/friend-requests/search/" + encodeURIComponent(id));
    renderPreview(data.user, data.relation);
  } catch (e) {
    resultEl.innerHTML = `<div class="af-error">${escapeHtml(e.message)}</div>`;
  }
}

function renderPreview(user, relation) {
  const av = avatarStyle(user);
  let btn = "";
  if (relation.isFriend) btn = `<button class="af-added" disabled>✓ Berteman</button>`;
  else if (relation.hasOutgoingRequest) btn = `<button class="af-pending" disabled>⏳ Menunggu</button>`;
  else if (relation.hasIncomingRequest) btn = `<button class="af-received" disabled>📩 Diterima</button>`;
  else btn = `<button class="af-add ripple" id="sendReq">+ Tambah</button>`;

  resultEl.innerHTML = `
    <div class="af-card">
      <div class="avatar" style="${av}">${avatarText(user)}</div>
      <div class="rc-body">
        <h4>${escapeHtml(user.username)}</h4>
        <div class="uid">${escapeHtml(user.user_id)}</div>
        <div class="bio">${escapeHtml(user.status || "Teman baru")}</div>
      </div>
      <div class="actions">${btn}</div>
    </div>`;

  const sendBtn = document.getElementById("sendReq");
  if (sendBtn) sendBtn.onclick = async () => {
    sendBtn.disabled = true; sendBtn.textContent = "Mengirim…";
    try {
      await api("/api/friend-requests/send", "POST", { friend_id: user.user_id });
      toast("Permintaan terkirim 🎉", "success");
      sendBtn.className = "af-added"; sendBtn.textContent = "✓ Terkirim";
      setTimeout(() => location.href = "home.html", 900);
    } catch (e) {
      sendBtn.disabled = false; sendBtn.textContent = "+ Tambah";
      toast(e.message, "error");
    }
  };
}

document.getElementById("searchBtn").onclick = doSearch;
input.addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });

setupBottomNav("friends");
bindRipple(document);
