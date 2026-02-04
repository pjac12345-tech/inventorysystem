(async function(){
  let selectedId = null;

  const q = qs("#q");
  const dt = qs("#dt");
  const item = qs("#item");
  const qty = qs("#qty");
  const cluster = qs("#cluster");
  const issued_to = qs("#issued_to");
  const remarks = qs("#remarks");

  const btnUpdate = qs("#btnUpdate");
  const btnDelete = qs("#btnDelete");

  function clearForm(){
    selectedId = null;
    dt.value = new Date().toISOString().slice(0,10);
    item.value = ""; qty.value = ""; cluster.value = ""; issued_to.value = ""; remarks.value = "";
    btnUpdate.disabled = true;
    btnDelete.disabled = true;
  }

  async function load(){
    const data = await api("/api/inventory" + (q.value.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ""));
    const tb = qs("#invTable tbody");
    tb.innerHTML = "";
    data.rows.forEach(r=>{
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${r.id}</td>
        <td>${esc(r.dt)}</td>
        <td>${esc(r.item)}</td>
        <td>${r.qty}</td>
        <td>${esc(r.cluster)}</td>
        <td>${esc(r.issued_to||"")}</td>
        <td>${esc(r.remarks||"")}</td>
      `;
      tr.addEventListener("click", ()=>{
        selectedId = r.id;
        dt.value = r.dt;
        item.value = r.item;
        qty.value = r.qty;
        cluster.value = r.cluster;
        issued_to.value = r.issued_to || "";
        remarks.value = r.remarks || "";
        btnUpdate.disabled = false;
        btnDelete.disabled = false;
      });
      tb.appendChild(tr);
    });
  }

  qs("#btnSearch").addEventListener("click", load);
  qs("#btnRefresh").addEventListener("click", ()=>{ q.value=""; load(); });
  qs("#btnClear").addEventListener("click", clearForm);

  qs("#btnAdd").addEventListener("click", async ()=>{
    if(!dt.value || !item.value.trim() || !cluster.value.trim() || qty.value === ""){
      alert("Date, Item, Qty, Cluster are required.");
      return;
    }
    await api("/api/inventory", {
      method:"POST",
      body: JSON.stringify({
        dt: dt.value,
        item: item.value.trim(),
        qty: parseInt(qty.value,10),
        cluster: cluster.value.trim(),
        issued_to: issued_to.value.trim(),
        remarks: remarks.value.trim()
      })
    });
    clearForm();
    await load();
  });

  btnUpdate.addEventListener("click", async ()=>{
    if(!selectedId) return;
    await api(`/api/inventory/${selectedId}`, {
      method:"PUT",
      body: JSON.stringify({
        dt: dt.value,
        item: item.value.trim(),
        qty: parseInt(qty.value,10),
        cluster: cluster.value.trim(),
        issued_to: issued_to.value.trim(),
        remarks: remarks.value.trim()
      })
    });
    clearForm();
    await load();
  });

  btnDelete.addEventListener("click", async ()=>{
    if(!selectedId) return;
    if(!confirm("Delete this transaction? (Stock will be adjusted)")) return;
    await api(`/api/inventory/${selectedId}`, { method:"DELETE" });
    clearForm();
    await load();
  });

  clearForm();
  load();
})();
