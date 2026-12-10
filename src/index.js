const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const id = () => crypto.randomUUID();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const bytes = s => new TextEncoder().encode(String(s));
const hash = async s => hex(await crypto.subtle.digest("SHA-256", bytes(s)));
const pinHash = async (pin, salt) => {
  const material = await crypto.subtle.importKey("raw", bytes(pin), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: bytes(salt), iterations: 180000, hash: "SHA-256" }, material, 256));
};
const body = async req => { try { return await req.json(); } catch { return {}; } };
const phoneNorm = v => String(v || "").replace(/[^\d+]/g, "").replace(/^0/, "254");
const corsHeaders = req => {
  const origin = req.headers.get("Origin") || "";
  const allowed = origin && (origin.startsWith("https://") || origin.startsWith("http://localhost"));
  return allowed ? { "access-control-allow-origin": origin, "access-control-allow-headers": "Content-Type, Authorization", "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS", "vary": "Origin" } : {};
};
async function currentUser(req, env) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const tokenHash = await hash(token);
  return await env.DB.prepare(`SELECT u.id,u.full_name,u.phone,u.role,u.account_type,u.business_name,u.status
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'`)
    .bind(tokenHash, new Date().toISOString()).first();
}
const isOwner = u => u && ["owner","admin"].includes(String(u.role).toLowerCase());
async function newSession(env, userId) {
  const token = `${id()}${id()}`;
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
    .bind(await hash(token), userId, new Date(Date.now()+30*864e5).toISOString()).run();
  return token;
}
async function handleApi(req, env) {
  const url = new URL(req.url), path = url.pathname, method = req.method;
  if (method === "OPTIONS") return new Response(null, {status:204, headers:corsHeaders(req)});
  if (method === "GET" && path === "/api/health") {
    let db = "connected"; try { await env.DB.prepare("SELECT 1").first(); } catch { db = "not_configured"; }
    return json({success:true,service:"GODIA PRIME CONNECT ENTERPRISE",database:db,status:db==="connected"?"healthy":"needs_setup"});
  }
  if (!env.DB) return json({error:"D1 database binding DB is not configured."},503);
  if (method === "GET" && path === "/api/setup/status") {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('owner','admin')").first();
    return json({ownerSetupAvailable: Number(row?.n||0)===0, bootstrapEnabled: Boolean(env.BOOTSTRAP_SECRET)});
  }
  if (method === "POST" && path === "/api/auth/bootstrap-owner") {
    const b = await body(req);
    if (!env.BOOTSTRAP_SECRET || !b.bootstrapSecret || b.bootstrapSecret !== env.BOOTSTRAP_SECRET) return json({error:"Owner setup secret is invalid."},403);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('owner','admin')").first();
    if (Number(count?.n||0)>0) return json({error:"An owner account already exists."},409);
    const phone=phoneNorm(b.phone), pin=String(b.pin||"");
    if (!b.fullName || !phone || !/^\d{4,8}$/.test(pin)) return json({error:"Enter a name, phone number and 4–8 digit PIN."},400);
    const salt=id(), uid=id(), passwordHash=await pinHash(pin,salt);
    await env.DB.prepare("INSERT INTO users(id,full_name,phone,email,role,account_type,password_hash,password_salt) VALUES(?,?,?,?,?,?,?,?)")
      .bind(uid,String(b.fullName).trim(),phone,b.email||null,"owner","owner",passwordHash,salt).run();
    const token=await newSession(env,uid);
    return json({success:true,token,user:{id:uid,full_name:b.fullName,phone,role:"owner"}},201);
  }
  if (method === "POST" && path === "/api/auth/register") {
    const b=await body(req), phone=phoneNorm(b.phone), pin=String(b.pin||"");
    if (!b.fullName || !phone || !/^\d{4,8}$/.test(pin)) return json({error:"Registration details are incomplete or PIN is invalid."},400);
    const role = ["supplier","distributor","agent"].includes(b.role) ? b.role : "customer";
    const salt=id(), uid=id(), passwordHash=await pinHash(pin,salt);
    try {
      await env.DB.prepare(`INSERT INTO users(id,full_name,phone,email,role,account_type,password_hash,password_salt,business_name,business_type,county,constituency,ward,locality)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(uid,String(b.fullName).trim(),phone,b.email||null,role,b.accountType||role,passwordHash,salt,b.businessName||null,b.businessType||null,b.county||null,b.constituency||null,b.ward||null,b.locality||null).run();
    } catch { return json({error:"This phone number may already be registered."},409); }
    return json({success:true,message:role==="customer"?"Account created. Please sign in.":"Business application submitted for verification."},201);
  }
  if (method === "POST" && path === "/api/auth/login") {
    const b=await body(req), phone=phoneNorm(b.identifier||b.phone), pin=String(b.secret||b.pin||"");
    const user=await env.DB.prepare("SELECT * FROM users WHERE phone=? AND status='active'").bind(phone).first();
    if (!user || !/^\d{4,8}$/.test(pin)) return json({error:"Phone number or PIN is incorrect."},401);
    const actual=await pinHash(pin,user.password_salt);
    if (actual!==user.password_hash) return json({error:"Phone number or PIN is incorrect."},401);
    const token=await newSession(env,user.id);
    return json({success:true,token,user:{id:user.id,full_name:user.full_name,phone:user.phone,role:user.role}});
  }
  const user=await currentUser(req,env);
  if (method==="GET" && path==="/api/me") return user ? json({user}) : json({error:"Please sign in."},401);
  if (method==="GET" && path==="/api/products") {
    const r=await env.DB.prepare("SELECT id,name,category,sku,description,image_url,price_minor,stock,unit,supplier_id,supplier_name FROM products WHERE active=1 ORDER BY name").all();
    return json({products:r.results||[]});
  }
  if (method==="GET" && path==="/api/settings") {
    const r=await env.DB.prepare("SELECT key,value_json FROM settings").all(), out={};
    for (const x of (r.results||[])) { try { out[x.key]=JSON.parse(x.value_json); } catch {} }
    return json({settings:out});
  }
  if (method==="GET" && path==="/api/orders") {
    if (!user) return json({error:"Please sign in."},401);
    const r=isOwner(user)
      ? await env.DB.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200").all()
      : await env.DB.prepare("SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(user.id).all();
    return json({orders:(r.results||[]).map(o=>({...o,items:safeJson(o.items_json,[]),delivery:safeJson(o.delivery_json,null)}))});
  }
  if (method==="POST" && path==="/api/orders") {
    if (!user) return json({error:"Please sign in."},401);
    const b=await body(req), items=Array.isArray(b.items)?b.items:[];
    if (!items.length) return json({error:"Add at least one item."},400);
    return json({error:"Order creation requires the full order-validation and stock-reservation module. This starter does not accept unverified orders."},501);
  }
  if (method==="POST" && path==="/api/settings") {
    if (!isOwner(user)) return json({error:"Owner access required."},403);
    const b=await body(req);
    for (const [key,value] of Object.entries(b)) await env.DB.prepare("INSERT INTO settings(key,value_json,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP").bind(key,JSON.stringify(value)).run();
    return json({success:true});
  }
  if (method==="POST" && path==="/api/supplier/products") {
    if (!user || !["owner","admin","supplier"].includes(user.role)) return json({error:"Supplier or owner access required."},403);
    const b=await body(req);
    if (!b.name) return json({error:"Product name is required."},400);
    const pid=id();
    await env.DB.prepare("INSERT INTO products(id,name,category,price_minor,stock,supplier_id,supplier_name) VALUES(?,?,?,?,?,?,?)").bind(pid,b.name,b.category||"General",Math.max(0,Number(b.price_minor)||0),Math.max(0,Number(b.stock)||0),user.id,user.business_name||user.full_name).run();
    return json({success:true,id:pid},201);
  }
  if (method==="GET" && path==="/api/feed") {
    const r=await env.DB.prepare("SELECT p.id,p.body,p.created_at,u.full_name AS author FROM feed_posts p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100").all();
    return json({posts:r.results||[]});
  }
  if (method==="POST" && path==="/api/feed") {
    if (!user) return json({error:"Please sign in."},401);
    const b=await body(req); if (!String(b.body||b.text||"").trim()) return json({error:"Post text is required."},400);
    await env.DB.prepare("INSERT INTO feed_posts(id,user_id,body) VALUES(?,?,?)").bind(id(),user.id,String(b.body||b.text).trim().slice(0,4000)).run();
    return json({success:true});
  }
  if (path.startsWith("/api/")) return json({error:"This API module is not implemented in the starter deployment yet.",path,method,help:"See README.md — do not use this route for real transactions until implemented and tested."},501);
  return null;
}
function safeJson(s, fallback) { try { return JSON.parse(s); } catch { return fallback; } }

export default {
  async fetch(req, env) {
    const api = new URL(req.url).pathname.startsWith("/api/");
    if (api) {
      try {
        const response=await handleApi(req,env);
        if (response) {
          const h=new Headers(response.headers);
          for (const [k,v] of Object.entries(corsHeaders(req))) h.set(k,v);
          return new Response(response.body,{status:response.status,headers:h});
        }
      } catch (e) { return json({error:"Server error",detail:env.ENVIRONMENT==="development"?String(e):"Check Worker logs."},500); }
    }
    return env.ASSETS.fetch(req);
  }
};
