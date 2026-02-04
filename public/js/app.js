(async function(){
  // auth check
  let me;
  try{
    me = await api("/api/me");
  }catch(e){
    location.href = "/login.html";
    return;
  }
  if(!me.user){
    location.href = "/login.html";
    return;
  }

  qs("#me").textContent = `${me.user.username} (${me.user.role})`;

  // show/hide admin links
  document.querySelectorAll(".adminOnly").forEach(el=>{
    if(me.user.role !== "admin") el.style.display = "none";
  });

  // logout
  qs("#btnLogout").addEventListener("click", async ()=>{
    if(!confirm(`Logout user: ${me.user.username}?`)) return;
    await api("/api/logout", { method:"POST" });
    location.href = "/login.html";
  });
})();
