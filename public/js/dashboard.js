(async function(){
  try{
    const data = await api("/api/dashboard");
    qs("#kpiItems").textContent = data.kpis.totalStockItems;
    qs("#kpiQty").textContent = data.kpis.totalStockQty;
    qs("#kpiLow").textContent = data.kpis.lowStock;

    const tb = qs("#topTable tbody");
    tb.innerHTML = "";
    (data.topItems || []).forEach(r=>{
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${esc(r.item)}</td><td>${esc(r.total)}</td>`;
      tb.appendChild(tr);
    });
  }catch(e){
    alert(e.message);
  }
})();
