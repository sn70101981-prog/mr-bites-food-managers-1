const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
const os = require("os");

const app = express();
app.set("trust proxy", 1);
const db = new Database(process.env.DB_FILE || "mrbites.db");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'staff');
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT DEFAULT 'Food', price REAL NOT NULL, stock REAL NOT NULL DEFAULT 0, unit TEXT DEFAULT 'pcs', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, invoice TEXT UNIQUE NOT NULL, total REAL NOT NULL, payment TEXT NOT NULL, staff TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sale_items(id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, product_id INTEGER, name TEXT NOT NULL, qty REAL NOT NULL, price REAL NOT NULL, amount REAL NOT NULL);
`);
const count = db.prepare("SELECT COUNT(*) n FROM users").get().n;
if (!count) {
  db.prepare("INSERT INTO users(name,username,password,role) VALUES(?,?,?,?)")
    .run("Administrator", "admin", bcrypt.hashSync("ChangeMe123!", 10), "admin");
  const seed = db.prepare("INSERT INTO products(name,category,price,stock,unit) VALUES(?,?,?,?,?)");
  [["Veg Burger","Burger",80,40,"pcs"],["Chicken Burger","Burger",120,30,"pcs"],["French Fries","Sides",70,25,"pcs"],["Tea","Drinks",15,100,"cups"],["Fresh Lime","Drinks",40,40,"cups"]].forEach(p=>seed.run(...p));
}
app.use(express.json({limit:"1mb"}));
app.use(session({
  secret: process.env.SESSION_SECRET || "replace-this-secret-before-deployment",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8*60*60*1000 }
}));
app.use(express.static(path.join(__dirname,"public")));
const auth = (req,res,next) => req.session.user ? next() : res.status(401).json({error:"Login required"});
const admin = (req,res,next) => req.session.user?.role === "admin" ? next() : res.status(403).json({error:"Admin access required"});

app.post("/api/login",(req,res)=>{
  const {username,password} = req.body || {};
  const user = db.prepare("SELECT * FROM users WHERE username=?").get(username || "");
  if (!user || !bcrypt.compareSync(password || "",user.password)) return res.status(401).json({error:"தவறான username அல்லது password"});
  req.session.user = {id:user.id,name:user.name,username:user.username,role:user.role};
  res.json({user:req.session.user});
});
app.post("/api/account",auth,(req,res)=>{
  const {currentPassword,newUsername,newPassword}=req.body || {};
  if(!currentPassword || !newUsername || !/^[a-zA-Z0-9_.-]{3,30}$/.test(newUsername) || !newPassword || newPassword.length<8) return res.status(400).json({error:"தற்போதைய password, சரியான username (3-30 எழுத்து), புதிய password (8+ எழுத்து) தேவை"});
  const user=db.prepare("SELECT * FROM users WHERE id=?").get(req.session.user.id);
  if(!user || !bcrypt.compareSync(currentPassword,user.password)) return res.status(401).json({error:"தற்போதைய password தவறு"});
  if(db.prepare("SELECT id FROM users WHERE username=? AND id<>?").get(newUsername,user.id)) return res.status(409).json({error:"இந்த username ஏற்கனவே பயன்படுத்தப்படுகிறது"});
  db.prepare("UPDATE users SET username=?,password=? WHERE id=?").run(newUsername,bcrypt.hashSync(newPassword,10),user.id);
  req.session.user.username=newUsername;
  res.json({ok:true,message:"Login விவரங்கள் மாற்றப்பட்டன.",user:req.session.user});
});
app.post("/api/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me",(req,res)=>res.json({user:req.session.user || null}));
app.get("/api/products",auth,(req,res)=>res.json(db.prepare("SELECT * FROM products WHERE active=1 ORDER BY category,name").all()));
app.post("/api/products",auth,admin,(req,res)=>{
  const {name,category="Food",price,stock=0,unit="pcs"}=req.body || {};
  if(!name || !Number.isFinite(Number(price)) || Number(price)<0) return res.status(400).json({error:"பெயர் மற்றும் சரியான விலை தேவை"});
  const info=db.prepare("INSERT INTO products(name,category,price,stock,unit) VALUES(?,?,?,?,?)").run(name,category,Number(price),Number(stock),unit);
  res.json(db.prepare("SELECT * FROM products WHERE id=?").get(info.lastInsertRowid));
});
app.patch("/api/products/:id",auth,admin,(req,res)=>{
  const p=db.prepare("SELECT * FROM products WHERE id=?").get(req.params.id);
  if(!p) return res.status(404).json({error:"Product இல்லை"});
  const v={name:req.body.name ?? p.name,category:req.body.category ?? p.category,price:Number(req.body.price ?? p.price),stock:Number(req.body.stock ?? p.stock),unit:req.body.unit ?? p.unit};
  db.prepare("UPDATE products SET name=?,category=?,price=?,stock=?,unit=? WHERE id=?").run(v.name,v.category,v.price,v.stock,v.unit,p.id);
  res.json(db.prepare("SELECT * FROM products WHERE id=?").get(p.id));
});
app.delete("/api/products/:id",auth,admin,(req,res)=>{db.prepare("UPDATE products SET active=0 WHERE id=?").run(req.params.id);res.json({ok:true});});
app.post("/api/sales",auth,(req,res)=>{
  const {items,payment="Cash"}=req.body || {};
  if(!Array.isArray(items)||!items.length) return res.status(400).json({error:"குறைந்தது ஒரு உணவையாவது சேர்க்கவும்"});
  const get=db.prepare("SELECT * FROM products WHERE id=? AND active=1");
  let total=0, lines=[];
  for(const item of items){
    const p=get.get(Number(item.productId)), qty=Number(item.qty);
    if(!p || !Number.isFinite(qty) || qty<=0) return res.status(400).json({error:"தவறான product அல்லது quantity"});
    if(p.stock<qty) return res.status(400).json({error:`${p.name}: stock போதவில்லை`});
    lines.push({p,qty,amount:p.price*qty}); total+=p.price*qty;
  }
  const invoice="MB-"+Date.now();
  const create=db.transaction(()=>{
    const sale=db.prepare("INSERT INTO sales(invoice,total,payment,staff,created_at) VALUES(?,?,?,?,?)")
      .run(invoice,total,payment,req.session.user.name,new Date().toISOString());
    const add=db.prepare("INSERT INTO sale_items(sale_id,product_id,name,qty,price,amount) VALUES(?,?,?,?,?,?)");
    const update=db.prepare("UPDATE products SET stock=stock-? WHERE id=?");
    lines.forEach(l=>{add.run(sale.lastInsertRowid,l.p.id,l.p.name,l.qty,l.p.price,l.amount);update.run(l.qty,l.p.id);});
    return sale.lastInsertRowid;
  });
  const id=create();
  res.json({id,invoice,total,payment,items:lines.map(l=>({name:l.p.name,qty:l.qty,price:l.p.price,amount:l.amount}))});
});
app.get("/api/sales",auth,(req,res)=>{
  const rows=db.prepare("SELECT * FROM sales ORDER BY id DESC LIMIT 200").all();
  res.json(rows);
});
app.get("/api/reports",auth,admin,(req,res)=>{
  const today=new Date().toISOString().slice(0,10);
  const daily=db.prepare("SELECT COALESCE(SUM(total),0) total,COUNT(*) bills FROM sales WHERE substr(created_at,1,10)=?").get(today);
  const all=db.prepare("SELECT COALESCE(SUM(total),0) total,COUNT(*) bills FROM sales").get();
  const low=db.prepare("SELECT COUNT(*) n FROM products WHERE active=1 AND stock<=5").get().n;
  const recent=db.prepare("SELECT invoice,total,payment,staff,created_at FROM sales ORDER BY id DESC LIMIT 10").all();
  res.json({today, daily, all, low, recent});
});
app.get("/api/staff",auth,admin,(req,res)=>res.json(db.prepare("SELECT id,name,username,role FROM users ORDER BY id").all()));
app.post("/api/staff",auth,admin,(req,res)=>{
  const {name,username,password,role="staff"}=req.body || {};
  if(!name||!username||!password||password.length<8) return res.status(400).json({error:"பெயர், username, குறைந்தது 8 எழுத்து password தேவை"});
  try {
    const info=db.prepare("INSERT INTO users(name,username,password,role) VALUES(?,?,?,?)").run(name,username,bcrypt.hashSync(password,10),role==="admin"?"admin":"staff");
    res.json({id:info.lastInsertRowid,name,username,role});
  } catch(e){res.status(400).json({error:"இந்த username ஏற்கனவே உள்ளது"});}
});
app.post("/api/admin/restore",auth,admin,express.raw({type:"application/octet-stream",limit:"100mb"}),(req,res)=>{
  const tempPath=path.join(os.tmpdir(),`mrbites-restore-${Date.now()}.db`);
  const livePath=path.resolve(process.env.DB_FILE || "mrbites.db");
  let check;
  try {
    if(!Buffer.isBuffer(req.body) || req.body.length<100) return res.status(400).json({error:"சரியான backup file தேர்வு செய்யவும்"});
    fs.writeFileSync(tempPath,req.body);
    check=new Database(tempPath,{readonly:true,fileMustExist:true});
    const integrity=check.pragma("integrity_check",{simple:true});
    const tables=check.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
    const required=["users","products","sales","sale_items"];
    if(integrity!=="ok" || !required.every(t=>tables.includes(t))) throw new Error("Backup file சரியான Mr.Bites database இல்லை");
    check.close(); check=null;
    db.pragma("wal_checkpoint(TRUNCATE)");
    db.close();
    fs.copyFileSync(tempPath,livePath);
    fs.unlink(tempPath,()=>{});
    res.json({ok:true,message:"Restore வெற்றிகரமாக முடிந்தது. Website மீண்டும் தொடங்குகிறது."});
    setTimeout(()=>process.exit(0),1200);
  } catch(error) {
    try { if(check) check.close(); } catch(_) {}
    fs.unlink(tempPath,()=>{});
    console.error("Database restore failed:",error);
    if(!res.headersSent) res.status(400).json({error:error.message || "Restore செய்ய முடியவில்லை"});
  }
});
app.get("/api/admin/backup",auth,admin,async(req,res)=>{
  const backupPath=path.join(os.tmpdir(),`mrbites-backup-${Date.now()}.db`);
  try {
    await db.backup(backupPath);
    res.download(backupPath,"MrBites-backup.db",()=>fs.unlink(backupPath,()=>{}));
  } catch(error) {
    fs.unlink(backupPath,()=>{});
    console.error("Database backup failed:",error);
    if(!res.headersSent) res.status(500).json({error:"Backup எடுக்க முடியவில்லை"});
  }
});
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`Mr.Bites running on http://localhost:${port}`));
