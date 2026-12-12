const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const som=n=>Math.round(n).toLocaleString('ru-RU')+' so‘m';
const fmt=s=>{const m=String(s).match(/(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/);return m?m[3]+'.'+m[2]+' '+m[4]:s};
const effPrice=x=>x.status==='open'?x.price*(100-x.disc)/100:x.price;
let tT;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tT);tT=setTimeout(()=>t.classList.remove('on'),2600)}
async function api(path,method='GET',body){
  const tk=localStorage.getItem('navbat_token');
  const r=await fetch((window.API_URL||'').replace(/\/$/,'')+'/api'+path,{method,headers:{'Content-Type':'application/json',...(tk?{Authorization:'Bearer '+tk}:{})},body:body?JSON.stringify(body):undefined});
  const d=await r.json().catch(()=>({}));
  if(r.status===401&&tk){logout();throw new Error('Qayta kiring')}
  if(!r.ok)throw new Error(d.error||'Xatolik');return d}
async function act(fn){try{await fn()}catch(e){toast(e.message)}}
function logout(){localStorage.removeItem('navbat_token');localStorage.removeItem('navbat_me');location.reload()}
function head(me,title){return `<div class="top"><h1>${title}</h1><div class="row"><span class="mu">${esc(me.name)}</span><button onclick="logout()">Chiqish</button></div></div>`}
function slotLine(x,actions){
  const open=x.status==='open';
  return `<div class="card row ${open?'open':''}"><div><b>${fmt(x.time)}</b> · ${esc(x.sname)}${open?`<span class="tag o">Bo‘sh vaqt −${x.disc}%</span>`:''}${x.status==='booked'?'<span class="tag b">Band</span>':''}
  <div class="mu">${open?`<s>${som(x.price)}</s> `:''}${som(effPrice(x))}${x.uname&&x.status==='booked'?' · '+esc(x.uname):''}${x.status==='booked'&&x.uphone?` · <a href="tel:${esc(x.uphone)}">${esc(x.uphone)}</a>`:''}</div></div><div>${actions||''}</div></div>`}
function boot(role,title,render){
  try{const me=JSON.parse(localStorage.getItem('navbat_me'));if(me&&me.role===role&&localStorage.getItem('navbat_token'))return render(me)}catch(e){}
  $('#app').innerHTML=`<div class="login"><h1>${title}</h1><div class="card"><div class="f" style="flex-direction:column">
  <input id="l" placeholder="Login" autocomplete="username"><input id="p" type="password" placeholder="Parol" autocomplete="current-password">
  ${role==='user'?'<input id="n" placeholder="Ismingiz (ro‘yxatdan o‘tish uchun)"><input id="ph" type="tel" placeholder="Telefon: +998901234567 (ro‘yxatdan o‘tish uchun)">':''}
  <div class="f"><button class="p" id="go">Kirish</button>${role==='user'?'<button id="reg">Ro‘yxatdan o‘tish</button>':''}</div></div></div></div>`;
  const send=path=>act(async()=>{
    const d=await api(path,'POST',{login:$('#l').value.trim(),pass:$('#p').value,name:$('#n')?$('#n').value.trim():undefined,phone:$('#ph')?$('#ph').value.trim():undefined});
    if(d.user.role!==role)throw new Error('Bu sahifa sizning rolingiz uchun emas');
    localStorage.setItem('navbat_token',d.token);localStorage.setItem('navbat_me',JSON.stringify(d.user));render(d.user)});
  $('#go').onclick=()=>send('/login');if($('#reg'))$('#reg').onclick=()=>send('/register');
  $('#p').onkeydown=e=>{if(e.key==='Enter')send('/login')};
}
