const express=require('express'),cors=require('cors'),jwt=require('jsonwebtoken'),bcrypt=require('bcryptjs'),{Pool}=require('pg');
const DB=process.env.DATABASE_URL||'postgres://localhost/navbat';
const pool=new Pool({connectionString:DB,ssl:/localhost|127\.0\.0\.1/.test(DB)?false:{rejectUnauthorized:false}});
const q=(t,p)=>pool.query(t,p).then(r=>r.rows);
const SECRET=process.env.JWT_SECRET||'dev-secret-change-me';
const app=express();
app.use(cors({origin:process.env.FRONTEND_ORIGINS?process.env.FRONTEND_ORIGINS.split(',').map(s=>s.trim()):true}));
app.use(express.json());
const wrap=f=>(req,res)=>f(req,res).catch(e=>{console.error(e);res.status(500).json({error:'Server xatosi'})});
const auth=role=>(req,res,next)=>{
  try{const u=jwt.verify((req.headers.authorization||'').slice(7),SECRET);
    if(u.role!==role)return res.status(403).json({error:'Bu amal sizning rolingiz uchun emas'});req.u=u;next()}
  catch(e){res.status(401).json({error:'Qayta kiring'})}};
const tok=u=>({token:jwt.sign({id:u.id,role:u.role},SECRET,{expiresIn:'7d'}),user:{id:u.id,name:u.name,role:u.role}});
async function createUser(login,pass,name,role,phone){
  const h=await bcrypt.hash(pass,10);
  const[u]=await q('INSERT INTO users(login,pass,name,role,phone) VALUES($1,$2,$3,$4,$5) RETURNING *',[login,h,name,role,phone||null]);return u}
const dup=(e,res)=>e.code==='23505'?res.status(409).json({error:'Bu login band'}):Promise.reject(e);
const SL=`SELECT s.id,s.service_id,s.time,s.status,s.user_id,s.rec,sv.name sname,sv.price,sv.disc,sv.admin_id,u.name uname,u.phone uphone
 FROM slots s JOIN services sv ON sv.id=s.service_id LEFT JOIN users u ON u.id=s.user_id`;

app.get('/',(_,res)=>res.send('Navbat API ishlayapti'));
app.post('/api/login',wrap(async(req,res)=>{
  const{login,pass}=req.body||{};
  const[u]=await q('SELECT * FROM users WHERE login=$1',[String(login||'')]);
  if(!u||!await bcrypt.compare(String(pass||''),u.pass))return res.status(401).json({error:'Login yoki parol noto‘g‘ri'});
  res.json(tok(u))}));
app.post('/api/register',wrap(async(req,res)=>{
  const{login,pass,name,phone}=req.body||{};
  const ph=String(phone||'').replace(/[^\d+]/g,'');
  if(!login||String(pass||'').length<4)return res.status(400).json({error:'Login va kamida 4 belgili parol kerak'});
  if(ph.replace(/\D/g,'').length<9)return res.status(400).json({error:'Telefon raqamini to‘g‘ri kiriting (masalan +998901234567)'});
  try{res.json(tok(await createUser(String(login).trim(),String(pass),String(name||login).trim(),'user',ph)))}catch(e){return dup(e,res)}}));

/* super admin */
app.get('/api/super/admins',auth('super'),wrap(async(_,res)=>res.json(await q(
  `SELECT u.id,u.login,u.name,(SELECT count(*) FROM services WHERE admin_id=u.id)::int n FROM users u WHERE role='admin' ORDER BY id`))));
app.post('/api/super/admins',auth('super'),wrap(async(req,res)=>{
  const{login,pass,name}=req.body||{};
  if(!login||!name||String(pass||'').length<4)return res.status(400).json({error:'Hamma maydonni to‘ldiring (parol 4+ belgi)'});
  try{await createUser(String(login).trim(),String(pass),String(name).trim(),'admin');res.json({ok:1})}catch(e){return dup(e,res)}}));
app.delete('/api/super/admins/:id',auth('super'),wrap(async(req,res)=>{
  await q(`DELETE FROM users WHERE id=$1 AND role='admin'`,[req.params.id]);res.json({ok:1})}));

/* admin */
const mine=`service_id IN (SELECT id FROM services WHERE admin_id=$2)`;
app.get('/api/admin/data',auth('admin'),wrap(async(req,res)=>res.json({
  services:await q('SELECT * FROM services WHERE admin_id=$1 ORDER BY id',[req.u.id]),
  slots:await q(SL+' WHERE sv.admin_id=$1 ORDER BY s.time',[req.u.id])})));
app.post('/api/admin/services',auth('admin'),wrap(async(req,res)=>{
  const{name,price,disc}=req.body||{};
  if(!name||!(+price>0))return res.status(400).json({error:'Nom va narxni kiriting'});
  await q('INSERT INTO services(admin_id,name,price,disc) VALUES($1,$2,$3,$4)',[req.u.id,name,Math.round(price),Math.min(90,Math.max(0,+disc||0))]);res.json({ok:1})}));
app.delete('/api/admin/services/:id',auth('admin'),wrap(async(req,res)=>{
  await q('DELETE FROM services WHERE id=$1 AND admin_id=$2',[req.params.id,req.u.id]);res.json({ok:1})}));
app.post('/api/admin/services/:id/slots',auth('admin'),wrap(async(req,res)=>{
  const t=String((req.body||{}).time||'');
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t))return res.status(400).json({error:'Sana va vaqtni tanlang'});
  await q('INSERT INTO slots(service_id,time) SELECT id,$2 FROM services WHERE id=$1 AND admin_id=$3',[req.params.id,t.slice(0,16),req.u.id]);res.json({ok:1})}));
app.delete('/api/admin/slots/:id',auth('admin'),wrap(async(req,res)=>{
  await q(`DELETE FROM slots WHERE id=$1 AND status<>'booked' AND ${mine}`,[req.params.id,req.u.id]);res.json({ok:1})}));
app.post('/api/admin/slots/:id/cancel',auth('admin'),wrap(async(req,res)=>{
  const r=await q(`UPDATE slots SET status='open',user_id=NULL,rec=false WHERE id=$1 AND status='booked' AND ${mine} RETURNING id`,[req.params.id,req.u.id]);
  res.json({ok:r.length})}));

/* foydalanuvchi */
app.get('/api/data',auth('user'),wrap(async(req,res)=>res.json({
  services:await q('SELECT sv.id,sv.name,sv.price,sv.disc,u.name aname FROM services sv JOIN users u ON u.id=sv.admin_id ORDER BY sv.id'),
  slots:await q(SL+` WHERE s.status IN ('free','open') OR s.user_id=$1 ORDER BY s.time`,[req.u.id])})));
app.post('/api/slots/:id/book',auth('user'),wrap(async(req,res)=>{
  // atomik: faqat birinchi so‘rov muvaffaqiyatli bo‘ladi
  const r=await q(`UPDATE slots SET rec=(status='open'),status='booked',user_id=$1 WHERE id=$2 AND status IN ('free','open') RETURNING id`,[req.u.id,req.params.id]);
  if(!r.length)return res.status(409).json({error:'Kechikdingiz — bu vaqtni boshqa mijoz band qildi'});res.json({ok:1})}));
app.post('/api/slots/:id/cancel',auth('user'),wrap(async(req,res)=>{
  const r=await q(`UPDATE slots SET status='open',user_id=NULL,rec=false WHERE id=$1 AND user_id=$2 AND status='booked' RETURNING id`,[req.params.id,req.u.id]);
  res.json({ok:r.length})}));

(async()=>{
  await q(`CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,login TEXT UNIQUE NOT NULL,pass TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL)`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT`);
  await q(`CREATE TABLE IF NOT EXISTS services(id SERIAL PRIMARY KEY,admin_id INT REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,price INT NOT NULL,disc INT NOT NULL DEFAULT 20)`);
  await q(`CREATE TABLE IF NOT EXISTS slots(id SERIAL PRIMARY KEY,service_id INT REFERENCES services(id) ON DELETE CASCADE,time TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'free',user_id INT REFERENCES users(id) ON DELETE SET NULL,rec BOOLEAN NOT NULL DEFAULT false)`);
  if(process.env.SUPER_LOGIN&&process.env.SUPER_PASS){
    const h=await bcrypt.hash(process.env.SUPER_PASS,10);
    await q(`INSERT INTO users(login,pass,name,role) VALUES($1,$2,'Server egasi','super') ON CONFLICT(login) DO UPDATE SET pass=$2,role='super'`,[process.env.SUPER_LOGIN,h]);}
  app.listen(process.env.PORT||3000,()=>console.log('Navbat API ishga tushdi'));
})().catch(e=>{console.error('BOSHLASHDA XATO:',e.code,e.message||(e.errors&&e.errors[0]&&e.errors[0].message),'| host:',(DB.split('@')[1]||'MAVJUD EMAS').split('/')[0]);process.exit(1)});
