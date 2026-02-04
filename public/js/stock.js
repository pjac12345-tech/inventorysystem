(async function(){
  let selectedId = null;

  const q = qs("#q");
  const item = qs("#item");
  const cluster = qs("#cluster");
  const qty = qs("#qty");
  const reorder = qs("#reorder");
  const btnDelete = qs("#btnDelete");

  function clearForm(){
    selectedId = null;
    item.value = ""; cluster.value = ""; qty.value = ""; reorder.value = "";
    btnDelete.disabled = true;
  }

  async function load(){
    const data = await api("/api/stock" + (q.value.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ""));
    const tb = qs("#stockTable tbody");
    tb.innerHTML = "";
    data.rows.forEach(r=>{
      const status = (r.reorder > 0 && r.qty <= r.reorder) ? `<span class="badge low">LOW</span>` : `<span class="badge ok">OK</span>`;
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${r.id}</td>
        <td>${esc(r.item)}</td>
        <td>${esc(r.cluster)}</td>
        <td>${r.qty}</td>
        <td>${r.reorder}</td>
        <td>${status}</td>
      `;
      tr.addEventListener("click", ()=>{
        selectedId = r.id;
        item.value = r.item;
        cluster.value = r.cluster;
        qty.value = r.qty;
        reorder.value = r.reorder;
        btnDelete.disabled = false;
      });
      tb.appendChild(tr);
    });
  }

  qs("#btnSearch").addEventListener("click", load);
  qs("#btnRefresh").addEventListener("click", ()=>{ q.value=""; load(); });
  qs("#btnClear").addEventListener("click", clearForm);

  qs("#btnSave").addEventListener("click", async ()=>{
    if(!item.value.trim() || !cluster.value.trim() || qty.value === ""){
      alert("Item, Cluster and Qty are required.");
      return;
    }
    await api("/api/stock", {
      method:"POST",
      body: JSON.stringify({
        item: item.value.trim(),
        cluster: cluster.value.trim(),
        qty: parseInt(qty.value,10),
        reorder: parseInt(reorder.value || "0",10)
      })
    });
    clearForm();
    await load();
  });

  btnDelete.addEventListener("click", async ()=>{
    if(!selectedId) return;
    if(!confirm("Delete this stock item?")) return;
    await api(`/api/stock/${selectedId}`, { method:"DELETE" });
    clearForm();
    await load();
  });

  load();
})();
