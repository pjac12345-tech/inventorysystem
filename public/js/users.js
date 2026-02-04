(async function(){
  let selectedId = null;

  const q = qs("#q");
  const username = qs("#username");
  const password = qs("#password");
  const role = qs("#role");
  const status = qs("#status");

  const btnUpdate = qs("#btnUpdate");
  const btnDelete = qs("#btnDelete");

  function clearForm(){
    selectedId = null;
    username.value = ""; password.value = ""; role.value="user"; status.value="Active";
    btnUpdate.disabled = true;
    btnDelete.disabled = true;
  }

  async function load(){
    const data = await api("/api/users" + (q.value.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ""));
    const tb = qs("#userTable tbody");
    tb.innerHTML = "";
    data.rows.forEach(r=>{
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${r.id}</td><td>${esc(r.username)}</td><td>${esc(r.role)}</td><td>${esc(r.status)}</td>`;
      tr.addEventListener("click", ()=>{
        selectedId = r.id;
        username.value = r.username;
        password.value = "";
        role.value = r.role;
        status.value = r.status;
        btnUpdate.disabled = false;
        btnDelete.disabled = (String(r.username).toLowerCase() === "admin"); // protect admin
      });
      tb.appendChild(tr);
    });
  }

  qs("#btnSearch").addEventListener("click", load);
  qs("#btnRefresh").addEventListener("click", ()=>{ q.value=""; load(); });
  qs("#btnClear").addEventListener("click", clearForm);

  qs("#btnAdd").addEventListener("click", async ()=>{
    if(!username.value.trim() || !password.value.trim()){
      alert("Username and Password are required.");
      return;
    }
    await api("/api/users", {
      method:"POST",
      body: JSON.stringify({
        username: username.value.trim(),
        password: password.value.trim(),
        role: role.value,
        status: status.value
      })
    });
    clearForm();
    await load();
  });

  btnUpdate.addEventListener("click", async ()=>{
    if(!selectedId) return;
    await api(`/api/users/${selectedId}`, {
      method:"PUT",
      body: JSON.stringify({
        username: username.value.trim(),
        password: password.value.trim(), // optional
        role: role.value,
        status: status.value
      })
    });
    clearForm();
    await load();
  });

  btnDelete.addEventListener("click", async ()=>{
    if(!selectedId) return;
    if(!confirm("Delete this user?")) return;
    await api(`/api/users/${selectedId}`, { method:"DELETE" });
    clearForm();
    await load();
  });

  // if not admin, server will block - redirect to dashboard
  try{
    await load();
  }catch(e){
    alert(e.message);
    location.href = "/dashboard.html";
  }
})();
