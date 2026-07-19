if (!requireAuth()) throw new Error("no auth");
applyTheme();
const me = getMe();
const socket = getSocket();
const listEl = document.getElementById("list");
const detailEl = document.getElementById("detail");
const params = new URLSearchParams(location.search);
const openGroupId = params.get("group");

async function loadGroups() {
  try {
    const data = await api("/api/groups");
    document.getElementById("sub").textContent = (data.groups.length || 0) + " grup";
    if (!data.groups.length) {
      listEl.innerHTML = `<div class="empty-state"><div class="em">👥</div><h3>Belum ada grup</h3><p>Buat grup untuk mengobrol bersama teman.</p><button class="btn btn-primary ripple" style="max-width:200px;margin:0 auto" id="createEmpty">+ Buat Grup</button></div>`;
      const b = document.getElementById("createEmpty"); if (b) b.onclick = openCreate;
      return;
    }
    listEl.innerHTML = data.groups.map((g) => `<div class="list-item" data-id="${g.id}" onclick="openGroup(${g.id})">
      <div class="avatar" style="${g.avatar ? `background-image:url('${g.avatar}')` : ''}">${g.avatar ? "" : initials(g.name)}</div>
      <div class="li-body"><div class="li-title">${escapeHtml(g.name)}</div><div class="li-sub">${g.member_count} anggota</div></div>
      <div class="li-right"><div class="li-time">›</div></div>
    </div>`).join("");
    bindRipple(listEl);
  } catch (e) { toast(e.message, "error"); }
}

async function openGroup(groupId) {
  try {
    const data = await api("/api/groups/" + groupId);
    const g = data.group;
    const members = data.members;
    const isAdmin = members.find((m) => m.id === me.id)?.role === "admin";
    document.getElementById("title").textContent = g.name;
    document.getElementById("sub").textContent = members.length + " anggota";
    listEl.classList.add("hidden");
    detailEl.classList.remove("hidden");
    detailEl.innerHTML = `
      <div class="profile-card">
        <div class="avatar lg" style="${g.avatar ? `background-image:url('${g.avatar}')` : ''}">${g.avatar ? "" : initials(g.name)}</div>
        <h3>${escapeHtml(g.name)}</h3>
        <p class="status">${escapeHtml(g.description || "Grup")}</p>
      </div>
        <button class="btn btn-primary ripple" style="margin:8px 16px;width:calc(100% - 32px)" onclick="location.href='chat.html?conversation=${g.conversation_id}'">💬 Buka Chat Grup</button>
      ${isAdmin ? `<button class="btn btn-ghost ripple" style="margin:0 16px 8px;width:calc(100% - 32px)" id="addMemberBtn">＋ Tambah Anggota</button>` : ""}
      <div class="section-head">Anggota (${members.length})</div>
      <div id="memberList">${members.map(memberRow).join("")}</div>
      ${isAdmin ? `<button class="btn btn-danger ripple" style="margin:14px 16px;width:calc(100% - 32px)" id="delGroup">Hapus Grup</button>` : ""}
    `;
    bindRipple(detailEl);
    if (isAdmin) {
      document.getElementById("addMemberBtn").onclick = () => openAddMember(groupId);
      const dg = document.getElementById("delGroup");
      if (dg) dg.onclick = () => confirmDialog("Hapus Grup", "Grup dan pesannya akan dihapus permanen.", async () => {
        try { await api("/api/groups/" + groupId, "DELETE"); toast("Grup dihapus", "success"); location.href = "groups.html"; } catch (e) { toast(e.message, "error"); }
      }, "Hapus");
    }
    detailEl.querySelectorAll(".kick").forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const uid = b.dataset.uid;
      confirmDialog("Keluarkan Anggota", "Keluarkan anggota ini dari grup?", async () => {
        try { await api(`/api/groups/${groupId}/members/${uid}`, "DELETE"); toast("Anggota dikeluarkan"); openGroup(groupId); } catch (e) { toast(e.message, "error"); }
      }, "Keluarkan");
    });
  } catch (e) { toast(e.message, "error"); }
}

function memberRow(m) {
  const isMe = m.id === me.id;
  return `<div class="list-item">
    <div class="avatar sm" style="${avatarStyle(m)}">${avatarText(m)}</div>
    <div class="li-body"><div class="li-title">${escapeHtml(m.username)}${isMe ? " (Anda)" : ""}</div><div class="li-sub">${m.role === "admin" ? "Admin" : "Anggota"}</div></div>
    ${!isMe ? `<button class="icon-btn ripple kick" data-uid="${m.id}" style="background:var(--surface-2)">🚫</button>` : ""}
  </div>`;
}

async function openAddMember(groupId) {
  const friends = (await api("/api/friends")).friends || [];
  const data = await api("/api/groups/" + groupId);
  const existing = data.members.map((m) => m.id);
  const candidates = friends.filter((f) => !existing.includes(f.id));
  if (!candidates.length) { toast("Semua teman sudah di grup", "error"); return; }
  const opts = candidates.map((f) => `<label class="gmem"><input type="checkbox" value="${f.id}"> ${escapeHtml(f.username)}</label>`).join("");
  const bd = openSheet(`<h3>Tambah Anggota</h3><div class="gmem-list">${opts}</div><button class="btn btn-primary ripple" id="doAdd" style="margin-top:12px">Tambah</button>`);
  bd.querySelector("#doAdd").onclick = async () => {
    const ids = [...bd.querySelectorAll(".gmem input:checked")].map((c) => Number(c.value));
    if (!ids.length) { toast("Pilih anggota", "error"); return; }
    try { await api(`/api/groups/${groupId}/members`, "POST", { memberIds: ids }); closeSheet(); toast("Anggota ditambah", "success"); openGroup(groupId); }
    catch (e) { toast(e.message, "error"); }
  };
}

function openCreate() {
  api("/api/friends").then((fr) => {
    const friends = fr.friends || [];
    if (!friends.length) { toast("Tambah teman dulu", "error"); return; }
    const opts = friends.map((f) => `<label class="gmem"><input type="checkbox" value="${f.id}"> ${escapeHtml(f.username)}</label>`).join("");
    const bd = openSheet(`<h3>Buat Grup Baru</h3>
      <div class="field"><label>Nama Grup</label><input id="grpName" maxlength="40"></div>
      <div class="field"><label>Deskripsi</label><input id="grpDesc" maxlength="200"></div>
      <div class="field"><label>Anggota</label><div class="gmem-list">${opts}</div></div>
      <button class="btn btn-primary ripple" id="grpCreate">Buat Grup</button>`);
    bd.querySelector("#grpCreate").onclick = async () => {
      const name = bd.querySelector("#grpName").value.trim();
      if (!name) { toast("Nama grup wajib", "error"); return; }
      const memberIds = [...bd.querySelectorAll(".gmem input:checked")].map((c) => Number(c.value));
      try { const res = await api("/api/groups", "POST", { name, description: bd.querySelector("#grpDesc").value.trim(), memberIds }); closeSheet(); toast("Grup dibuat", "success"); openGroup(res.group.id); }
      catch (e) { toast(e.message, "error"); }
    };
  });
}

document.getElementById("addGrp").onclick = openCreate;

if (openGroupId) openGroup(parseInt(openGroupId, 10));
else loadGroups();

setupBottomNav("groups");
bindRipple(document);
