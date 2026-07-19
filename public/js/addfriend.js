if (!requireAuth()) throw new Error("no auth");

const result = document.getElementById("result");

document.getElementById("search").onclick = async () => {
  const id = document.getElementById("userid").value.trim().toUpperCase();
  if (!id) return;
  result.innerHTML = `<div class="empty">Mencari...</div>`;
  try {
    const data = await api("/api/friends/search/" + encodeURIComponent(id));
    const u = data.user;
    result.innerHTML = `
      <div class="card">
        <div class="avatar">${(u.username || "?")[0].toUpperCase()}</div>
        <div class="info">
          <h3>${u.username}</h3>
          <p>${u.user_id}</p>
        </div>
        <button class="add" id="addBtn">Tambah</button>
      </div>`;
    document.getElementById("addBtn").onclick = async () => {
      try {
        await api("/api/friends/add", "POST", { user_id: id });
        document.getElementById("addBtn").textContent = "✓ Ditambahkan";
        document.getElementById("addBtn").disabled = true;
        setTimeout(() => (location.href = "home.html"), 800);
      } catch (e) {
        alert(e.message);
      }
    };
  } catch (e) {
    result.innerHTML = `<div class="empty">${e.message}</div>`;
  }
};
