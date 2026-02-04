(async function(){
  const q = qs("#q");

  async function load(){
    const data = await api("/api/logs" + (q.value.trim() ? `?q=${encodeURIComponent(q.value.trim())}` : ""));
    const tb = qs("#logTable tbody");
    tb.innerHTML = "";
    data.rows.forEach(r=>{
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${r.id}</td><td>${esc(r.dt)}</td><td>${esc(r.username)}</td><td>${esc(r.action)}</td><td>${esc(r.details||"")}</td>`;
      tb.appendChild(tr);
    });
  }

  qs("#btnSearch").addEventListener("click", load);
  qs("#btnRefresh").addEventListener("click", ()=>{ q.value=""; load(); });

  load();
})();
