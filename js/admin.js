import { auth, db, esc, fmt, toast } from "./firebase.js";
import { onAuthStateChanged, signInWithEmailAndPassword, sendEmailVerification, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, onValue, push, set, update, remove, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
const $ = s => document.querySelector(s), app = $("#app"), arr = o => Object.entries(o || {}).map(([id, v]) => ({ id, ...v }));
const D = {}; let tab = "users";
$("#out").onclick = () => signOut(auth);

const loginView = (msg = "") => { $("#out").hidden = true; app.innerHTML = `<form class="card" id="lf" style="margin:40px auto"><h3>Admin Login</h3><input name="e" type="email" placeholder="Admin email" required><input name="p" type="password" placeholder="Password" required><button>Login</button><p>${msg}</p></form>`;
  $("#lf").onsubmit = async e => { e.preventDefault(); try { await signInWithEmailAndPassword(auth, e.target.e.value, e.target.p.value); } catch { loginView("Email au password si sahihi."); } }; };

onAuthStateChanged(auth, async u => {
  if (!u) return loginView();
  if (!u.emailVerified) { await sendEmailVerification(u).catch(() => { }); await signOut(auth); return loginView("Email haijathibitishwa. Tumekutumia link kwenye Gmail — ibonyeze kisha ingia tena."); }
  if (u.email !== "josvexatechnology@gmail.com") { await signOut(auth); return loginView("Huna ruhusa ya Admin."); }
  $("#out").hidden = false;
  ["users", "friendlyMatches", "tournaments", "reports", "complaints", "announcements", "siteInfo"].forEach(k => onValue(ref(db, k), s => { D[k] = s.val() || {}; draw(); }));
});

function draw() {
  const T = ["users", "friendlyMatches", "tournaments", "reports", "complaints", "announcements", "siteInfo"];
  const tbl = (h, rows) => `<div style="overflow:auto"><table><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  const del = (p, id) => `<button class="red" data-del="${p}/${id}">Delete</button>`;
  let body = "";
  if (tab === "users") body = tbl(["User", "eFootball ID", "Status", ""], arr(D.users).map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.efootballId)}</td><td>${u.banned ? "BANNED" : "ok"}</td><td><button data-ban="${u.id}" data-v="${u.banned ? 0 : 1}">${u.banned ? "Unban" : "Ban"}</button></td></tr>`));
  if (tab === "friendlyMatches") body = tbl(["Host", "Opponent", "Status", "Score", ""], arr(D.friendlyMatches).map(m => `<tr><td>${esc(m.hostName)}</td><td>${esc(m.opponentName)}</td><td>${esc(m.status)}</td><td>${+m.hostScore || 0}-${+m.oppScore || 0}</td><td>${del("friendlyMatches", m.id)}</td></tr>`));
  if (tab === "tournaments") body = tbl(["Name", "Owner", "Status", ""], arr(D.tournaments).map(t => `<tr><td>${esc(t.name)}</td><td>${esc(t.ownerName)}</td><td>${esc(t.status)}</td><td>${del("tournaments", t.id)}</td></tr>`));
  if (tab === "reports") body = tbl(["Type", "Target", "Reason", "When", ""], arr(D.reports).map(r => `<tr><td>${esc(r.targetType)}</td><td>${esc(r.targetId)}</td><td>${esc(r.reason)}</td><td>${fmt(r.at)}</td><td>${del("reports", r.id)}</td></tr>`));
  if (tab === "complaints") body = tbl(["User", "Message", "When", ""], arr(D.complaints).map(c => `<tr><td>${esc(c.userId)}</td><td>${esc(c.message)}</td><td>${fmt(c.at)}</td><td>${del("complaints", c.id)}</td></tr>`));
  if (tab === "announcements") body = `<form class="card" id="af"><input name="t" placeholder="Tangazo jipya" maxlength="300" required><button>Publish</button></form>` + tbl(["Text", ""], arr(D.announcements).map(a => `<tr><td>${esc(a.text)}</td><td>${del("announcements", a.id)}</td></tr>`));
  if (tab === "siteInfo") { const s = D.siteInfo || {}, ad = s.ads || {}; body = `<form class="card" id="sf"><h3>Site info</h3><textarea name="about" placeholder="About">${esc(s.about)}</textarea><input name="contact" placeholder="Contact" value="${esc(s.contact)}"><h3>Advertisement</h3><input name="title" placeholder="Ad title (acha wazi kuzima)" value="${esc(ad.title)}"><input name="url" placeholder="Ad link https://" value="${esc(ad.url)}"><input name="img" placeholder="Ad image URL" value="${esc(ad.img)}"><button>Save</button></form>`; }
  if (document.activeElement?.closest("form")) return;
  app.innerHTML = `<div class="tabs">${T.map(t => `<button class="${t === tab ? "" : "alt"}" data-tab="${t}">${t}</button>`).join("")}</div>${body}`;
  const af = $("#af"); if (af) af.onsubmit = e => { e.preventDefault(); push(ref(db, "announcements"), { text: af.t.value, at: Date.now() }); af.reset(); };
  const sf = $("#sf"); if (sf) sf.onsubmit = e => { e.preventDefault(); set(ref(db, "siteInfo"), { about: sf.about.value, contact: sf.contact.value, ads: { title: sf.title.value, url: /^https:\/\//.test(sf.url.value) ? sf.url.value : "", img: /^https:\/\//.test(sf.img.value) ? sf.img.value : "" } }).then(() => toast("Saved")); };
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-tab]"); if (t) { tab = t.dataset.tab; draw(); }
  const d = e.target.closest("[data-del]"); if (d && confirm("Futa?")) remove(ref(db, d.dataset.del)).catch(x => toast(x.code));
  const b = e.target.closest("[data-ban]"); if (b) update(ref(db, "users/" + b.dataset.ban), { banned: b.dataset.v === "1" ? true : null }).catch(x => toast(x.code));
});
