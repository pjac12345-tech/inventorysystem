(async function(){
  const show = qs("#showPass");
  const pass = qs("#password");
  const user = qs("#username");
  const err = qs("#error");
  const btn = qs("#btnLogin");

  show.addEventListener("change", () => {
    pass.type = show.checked ? "text" : "password";
  });

  async function doLogin(){
    err.textContent = "";
    btn.disabled = true;
    try{
      await api("/api/login", { method:"POST", body: JSON.stringify({ username: user.value, password: pass.value }) });
      location.href = "/dashboard.html";
    }catch(e){
      err.textContent = e.message;
    }finally{
      btn.disabled = false;
    }
  }

  btn.addEventListener("click", doLogin);
  pass.addEventListener("keydown", (e)=>{ if(e.key==="Enter") doLogin(); });
  user.addEventListener("keydown", (e)=>{ if(e.key==="Enter") doLogin(); });

  // If already logged-in, go dashboard
  try{
    const me = await api("/api/me");
    if(me.user) location.href = "/dashboard.html";
  }catch(_){}
})();
