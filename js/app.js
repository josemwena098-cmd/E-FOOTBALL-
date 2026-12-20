import { auth, db, esc, fmt, ytId, toast } from "./firebase.js";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, onValue, push, set, update, remove, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const S = { user: null, me: null, matches: {}, tours: {}, ann: {}, info: {} };
const $ = s => document.querySelector(s);
const arr = o => Object.entries(o || {}).map(([id, v]) => ({ id, ...v }));
const NAV = [["#/", "🏠", "Home"], ["#/matches", "⚽", "Matches"], ["#/live", "🔴", "Live"], ["#/tours", "🏆", "Tournaments"], ["#/dash", "👤", "Dashboard"]];

// ---------- data listeners ----------
const listen = (path, key) => onValue(ref(db, path), s => { S[key] = s.val() || {}; render(); }, () => { });
listen("friendlyMatches", "matches"); listen("tournaments", "tours"); listen("announcements", "ann"); listen("siteInfo", "info");
onAuthStateChanged(auth, u => {
  S.user = u; S.me = null;
  if (u) onValue(ref(db, "users/" + u.uid), s => { S.me = s.val(); render(); });
  render();
});

// ---------- helpers ----------
const can = () => {
  if (!S.user) { location.hash = "#/auth"; toast("Ingia kwanza"); return false; }
  if (S.me?.banned) { toast("Akaunti yako imezuiwa"); return false; }
  return true;
};
const name = () => S.me?.username || S.user.email.split("@")[0];
const stats = uid => { let w = 0, l = 0; arr(S.matches).forEach(m => { if (m.status !== "finished" || (m.hostId !== uid && m.opponentId !== uid)) return; const mine = m.hostId === uid ? m.hostScore : m.oppScore, theirs = m.hostId === uid ? m.oppScore : m.hostScore; if (mine > theirs) w++; else if (mine < theirs) l++; }); return { w, l }; };
const player = (id, n) => `<a href="#/profile/${esc(id)}">${esc(n)}</a>`;

// ---------- components ----------
const matchCard = m => {
  const u = S.user, req = u && m.requests?.[u.uid];
  let a = "";
  if (m.status === "open" && u && u.uid !== m.hostId) a += req ? `<button class="alt" disabled>Ombi limetumwa</button>` : `<button data-a="challenge" data-id="${m.id}">Challenge</button>`;
  if (m.status === "live" && m.yt) a += `<a class="btn" href="#/live">▶ Watch LIVE</a>`;
  if (u) a += `<button class="alt" data-a="report" data-id="${m.id}" data-t="match">Report</button>`;
  return `<div class="card"><div class="row"><span class="badge ${m.status}">${esc(m.status)}</span><small>${fmt(m.when)}</small></div>
  <h3>${player(m.hostId, m.hostName)} <b class="vs">VS</b> ${m.opponentId ? player(m.opponentId, m.opponentName) : "?"}</h3>
  <div class="score">${+m.hostScore || 0} - ${+m.oppScore || 0}</div><p>${esc(m.note)}</p><div class="acts">${a}</div></div>`;
};
const tourCard = t => {
  const ps = arr(t.players), joined = S.user && t.players?.[S.user.uid], full = ps.length >= t.max;
  let a = "";
  if (S.user && !joined && !full && t.status === "open") a = `<button data-a="join" data-id="${t.id}">Join</button>`;
  if (joined && S.user.uid !== t.ownerId) a = `<button class="alt" data-a="leave" data-id="${t.id}">Leave</button>`;
  if (S.user) a += `<button class="alt" data-a="report" data-id="${t.id}" data-t="tournament">Report</button>`;
  return `<div class="card"><div class="row"><span class="badge ${t.status}">${esc(t.status)}</span><small>${fmt(t.startAt)}</small></div>
  <h3>${esc(t.name)}</h3><small>By ${esc(t.ownerName)} · ${ps.length}/${+t.max} players</small><p>${esc(t.description)}</p>
  <details><summary>Rules & Players</summary><p>${esc(t.rules)}</p><p>${ps.map(p => esc(p.name)).join(", ") || "No players yet"}</p></details><div class="acts">${a}</div></div>`;
};
const empty = t => `<p style="padding:20px">${t}</p>`;

// ---------- views ----------
const views = {
  home() {
    const ads = S.info.ads;
    return `<section class="hero"><h1>eFOOTBALL <span>LIVE ARENA</span></h1><p>Cheza Friendly Matches, tazama LIVE, tengeneza mashindano yako.</p>
    <div class="acts" style="justify-content:center"><a class="btn" href="#/matches">Friendly Matches</a><a class="btn" href="#/tours" style="background:#fff">Tournaments</a></div></section>
    ${arr(S.ann).sort((a, b) => b.at - a.at).slice(0, 3).map(a => `<div class="ann">📢 ${esc(a.text)}</div>`).join("")}
    ${ads?.title ? `<a class="card ad" href="${esc(ads.url)}" target="_blank" rel="noopener sponsored"><small>Sponsored</small><h3>${esc(ads.title)}</h3>${ads.img ? `<img src="${esc(ads.img)}" style="max-width:100%;border-radius:10px">` : ""}</a>` : ""}
    <h2>Live Now</h2><div class="grid">${arr(S.matches).filter(m => m.status === "live").map(matchCard).join("") || empty("Hakuna mechi LIVE kwa sasa.")}</div>
    <h2>Open Challenges</h2><div class="grid">${arr(S.matches).filter(m => m.status === "open").slice(0, 6).map(matchCard).join("") || empty("Hakuna challenges.")}</div>
    <h2>About</h2><p>${esc(S.info.about || "Jukwaa la wachezaji wa eFootball Mobile.")}</p>`;
  },
  matches() { return `<h2>Friendly Matches (1 vs 1)</h2><div class="grid">${arr(S.matches).sort((a, b) => b.createdAt - a.createdAt).map(matchCard).join("") || empty("Hakuna mechi bado.")}</div>`; },
  live() {
    const l = arr(S.matches).filter(m => m.status === "live" && ytId(m.yt));
    return `<h2>🔴 Live Matches</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${l.map(m => `<div class="card"><iframe class="video" src="https://www.youtube-nocookie.com/embed/${ytId(m.yt)}" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen loading="lazy"></iframe>
    <h3>${esc(m.hostName)} <b class="vs">VS</b> ${esc(m.opponentName || "?")}</h3><div class="score">${+m.hostScore || 0} - ${+m.oppScore || 0}</div></div>`).join("") || empty("Hakuna LIVE kwa sasa.")}</div>`;
  },
  tours() { return `<h2>Tournament Rooms</h2><div class="grid">${arr(S.tours).sort((a, b) => b.createdAt - a.createdAt).map(tourCard).join("") || empty("Hakuna rooms bado.")}</div>`; },
  auth() {
    return `<div class="grid"><form class="card" data-f="login"><h3>Ingia</h3><input name="email" type="email" placeholder="Email" required><input name="password" type="password" placeholder="Password" required><button>Login</button> <button type="button" class="alt" data-a="reset">Forgot password</button></form>
    <form class="card" data-f="register"><h3>Jisajili</h3><input name="username" placeholder="Username (3-20)" minlength="3" maxlength="20" required><input name="efootballId" placeholder="eFootball ID" maxlength="30"><input name="photo" placeholder="Profile picture URL (https://...)"><input name="email" type="email" placeholder="Email" required><input name="password" type="password" minlength="6" placeholder="Password" required><button>Register</button><p>Utatumiwa link ya kuthibitisha kwenye email yako.</p></form></div>`;
  },
  dash() {
    if (!S.user) return views.auth();
    const u = S.user.uid, ms = arr(S.matches).filter(m => m.hostId === u || m.opponentId === u), mt = arr(S.tours).filter(t => t.ownerId === u), jt = arr(S.tours).filter(t => t.players?.[u] && t.ownerId !== u), st = stats(u);
    const mine = m => {
      const host = m.hostId === u, reqs = arr(m.requests);
      return `<div class="card">${matchCard(m).replace(/^<div class="card">|<\/div>$/g, "")}${host ? `<div class="acts">
      ${reqs.map(r => `<span>${esc(r.name)} <button data-a="accept" data-id="${m.id}" data-u="${r.id}" data-n="${esc(r.name)}">✔</button><button class="red" data-a="reject" data-id="${m.id}" data-u="${r.id}">✖</button></span>`).join("")}
      <button class="alt" data-a="yt" data-id="${m.id}">YouTube link</button><button class="alt" data-a="setst" data-id="${m.id}" data-s="live">Go LIVE</button>
      <button class="alt" data-a="score" data-id="${m.id}">Score</button><button class="alt" data-a="setst" data-id="${m.id}" data-s="finished">Finish</button><button class="red" data-a="delm" data-id="${m.id}">Delete</button></div>` : ""}</div>`;
    };
    return `<h2>Dashboard — ${esc(name())}</h2>${S.user.emailVerified ? "" : `<div class="ann">⚠ Email haijathibitishwa. <button data-a="resend">Tuma tena link</button></div>`}
    <p>Wins: <b style="color:var(--g)">${st.w}</b> · Losses: <b>${st.l}</b></p>
    <div class="grid"><form class="card" data-f="match"><h3>Create Friendly Match</h3><label>Date & time</label><input type="datetime-local" name="when" required><textarea name="note" maxlength="200" placeholder="Maelezo / rules"></textarea><button>Create</button></form>
    <form class="card" data-f="tour"><h3>Create Tournament Room</h3><input name="name" placeholder="Name" maxlength="60" required><textarea name="description" maxlength="300" placeholder="Description"></textarea><input type="datetime-local" name="startAt" required><input type="number" name="max" min="2" max="128" placeholder="Max participants" required><textarea name="rules" maxlength="600" placeholder="Rules"></textarea><button>Create Room</button></form></div>
    <h2>My Matches</h2><div class="grid">${ms.map(mine).join("") || empty("Hujaunda mechi.")}</div>
    <h2>My Tournament Rooms</h2><div class="grid">${mt.map(t => `<div class="card">${tourCard(t).replace(/^<div class="card">|<\/div>$/g, "")}<div class="acts"><button class="alt" data-a="tst" data-id="${t.id}" data-s="ongoing">Start</button><button class="alt" data-a="tst" data-id="${t.id}" data-s="finished">Finish</button><button class="red" data-a="delt" data-id="${t.id}">Delete</button></div></div>`).join("") || empty("Hakuna.")}</div>
    <h2>Joined Rooms</h2><div class="grid">${jt.map(tourCard).join("") || empty("Hujajiunga na room.")}</div>
    <h2>Edit Profile</h2><form class="card" data-f="profile"><input name="username" value="${esc(S.me?.username)}" minlength="3" maxlength="20"><input name="efootballId" value="${esc(S.me?.efootballId)}" placeholder="eFootball ID"><input name="photo" value="${esc(S.me?.photo)}" placeholder="Photo URL"><button>Save</button></form>`;
  }
};
async function profile(uid) {
  $("#view").innerHTML = empty("Loading...");
  try {
    const p = (await get(ref(db, "users/" + uid))).val() || {}, st = stats(uid);
    $("#view").innerHTML = `<div class="card" style="text-align:center"><img class="avatar" src="${/^https:\/\//.test(p.photo || "") ? esc(p.photo) : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"}" alt=""><h2 style="border:0">${esc(p.username || "Player")}</h2><p>eFootball ID: ${esc(p.efootballId || "-")}</p><div class="score">${st.w}W - ${st.l}L</div></div>
    <h2>Match History</h2><div class="grid">${arr(S.matches).filter(m => m.status === "finished" && (m.hostId === uid || m.opponentId === uid)).map(matchCard).join("") || empty("Hakuna historia.")}</div>`;
  } catch { $("#view").innerHTML = empty("Hujaweza kuona profile hii. Ingia kwanza."); }
}

// ---------- render ----------
function render() {
  const h = location.hash || "#/", [, r, arg] = h.split("/");
  const key = r || "home";
  $("#navT").innerHTML = NAV.map(n => `<a href="${n[0]}" class="${h === n[0] ? "on" : ""}">${n[2]}</a>`).join("");
  $("#navB").innerHTML = NAV.map(n => `<a href="${n[0]}" class="${h === n[0] ? "on" : ""}">${n[1]}<br>${n[2]}</a>`).join("");
  $("#authBtn").innerHTML = S.user ? `<button class="alt" data-a="logout">Logout</button>` : `<a class="btn" href="#/auth">Login</a>`;
  if (S.me?.banned && S.user) { $("#view").innerHTML = `<div class="ann">Akaunti yako imezuiwa na Admin.</div>`; return; }
  if (key === "profile") return profile(arg);
  const focused = document.activeElement?.closest("form"); if (focused) return; // don't wipe forms while typing
  $("#view").innerHTML = (views[key] || views.home)();
}
window.addEventListener("hashchange", () => { document.activeElement?.blur(); render(); });

// ---------- actions ----------
const mref = id => ref(db, "friendlyMatches/" + id), tref = id => ref(db, "tournaments/" + id);
const A = {
  logout: () => signOut(auth),
  resend: () => sendEmailVerification(S.user).then(() => toast("Link imetumwa")),
  reset: () => { const e = prompt("Weka email yako"); if (e) sendPasswordResetEmail(auth, e).then(() => toast("Angalia email yako")).catch(x => toast(x.code)); },
  challenge: id => can() && set(ref(db, `friendlyMatches/${id}/requests/${S.user.uid}`), { name: name(), at: Date.now() }).then(() => toast("Ombi limetumwa")),
  accept: (id, b) => update(mref(id), { opponentId: b.dataset.u, opponentName: b.dataset.n, status: "accepted", requests: null }),
  reject: (id, b) => remove(ref(db, `friendlyMatches/${id}/requests/${b.dataset.u}`)),
  yt: id => { const v = prompt("YouTube Live link au video ID"); if (v === null) return; if (!ytId(v)) return toast("Link si sahihi"); update(mref(id), { yt: ytId(v) }); },
  setst: (id, b) => { const m = S.matches[id]; if (b.dataset.s === "live" && !ytId(m.yt)) return toast("Weka YouTube link kwanza"); update(mref(id), { status: b.dataset.s }); },
  score: id => { const a = prompt("Host score"), o = prompt("Opponent score"); if (a === null || o === null) return; update(mref(id), { hostScore: Math.max(0, +a || 0), oppScore: Math.max(0, +o || 0) }); },
  delm: id => confirm("Futa mechi?") && remove(mref(id)),
  join: id => can() && set(ref(db, `tournaments/${id}/players/${S.user.uid}`), { name: name(), at: Date.now() }),
  leave: id => remove(ref(db, `tournaments/${id}/players/${S.user.uid}`)),
  tst: (id, b) => update(tref(id), { status: b.dataset.s }),
  delt: id => confirm("Futa room?") && remove(tref(id)),
  report: (id, b) => { const r = prompt("Sababu ya report?"); if (r) push(ref(db, "reports"), { reporterId: S.user.uid, targetType: b.dataset.t, targetId: id, reason: r.slice(0, 300), at: Date.now() }).then(() => toast("Report imetumwa")); }
};
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) { e.preventDefault(); A[b.dataset.a]?.(b.dataset.id, b)?.catch?.(x => toast(x.code || x.message)); } });
$("#complain").onclick = e => { e.preventDefault(); if (!S.user) return toast("Ingia kwanza"); const m = prompt("Andika malalamiko yako"); if (m) push(ref(db, "complaints"), { userId: S.user.uid, message: m.slice(0, 1000), at: Date.now() }).then(() => toast("Imetumwa")); };

const F = {
  async login(d) { try { await signInWithEmailAndPassword(auth, d.email, d.password); location.hash = "#/dash"; } catch { toast("Email au password si sahihi"); } },
  async register(d) {
    try {
      const c = await createUserWithEmailAndPassword(auth, d.email, d.password);
      await set(ref(db, "users/" + c.user.uid), { username: d.username, efootballId: d.efootballId || "", photo: /^https:\/\//.test(d.photo) ? d.photo : "", createdAt: Date.now() });
      await sendEmailVerification(c.user); toast("Imefanikiwa! Thibitisha email yako."); location.hash = "#/dash";
    } catch (x) { toast(x.code || x.message); }
  },
  match(d) { if (!can()) return; push(ref(db, "friendlyMatches"), { hostId: S.user.uid, hostName: name(), status: "open", when: Date.parse(d.when), note: d.note, hostScore: 0, oppScore: 0, createdAt: Date.now() }).then(() => toast("Mechi imeundwa")); },
  tour(d) { if (!can()) return; push(ref(db, "tournaments"), { ownerId: S.user.uid, ownerName: name(), name: d.name, description: d.description, startAt: Date.parse(d.startAt), max: Math.min(128, Math.max(2, +d.max)), rules: d.rules, status: "open", createdAt: Date.now() }).then(() => toast("Room imeundwa")); },
  profile(d) { update(ref(db, "users/" + S.user.uid), { username: d.username, efootballId: d.efootballId, photo: /^https:\/\//.test(d.photo) ? d.photo : "" }).then(() => toast("Imehifadhiwa")); }
};
document.addEventListener("submit", e => { const f = e.target.dataset.f; if (!f) return; e.preventDefault(); F[f](Object.fromEntries(new FormData(e.target))); if (f === "match" || f === "tour") e.target.reset(); document.activeElement?.blur(); });
document.addEventListener("focusout", () => setTimeout(() => { if (!document.activeElement?.closest("form")) render(); }, 200));
// ================= v2 IMPROVEMENTS =================
const strip = h => h.replace(/^<div class="card">|<\/div>$/g, "");
S.f = "all";
const BTN = `<div class="acts" style="margin:12px 0"><a class="btn" href="#/create-match">⚽ Create Friendly Match</a><a class="btn" href="#/create-tour" style="background:#fff">🏆 Create Tournament Room</a></div>`;
const liveCard = m => `<div class="card"><iframe class="video" src="https://www.youtube-nocookie.com/embed/${ytId(m.yt)}" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen loading="lazy"></iframe>
  <div class="row"><span class="badge live">LIVE</span><small>${fmt(m.when)}</small></div>
  <h3>${player(m.hostId, m.hostName)} <b class="vs">VS</b> ${m.opponentId ? player(m.opponentId, m.opponentName) : "?"}</h3><div class="score">${+m.hostScore || 0} - ${+m.oppScore || 0}</div></div>`;
const lives = () => arr(S.matches).filter(m => m.status === "live" && ytId(m.yt));
const section = (t, body, link) => `<div class="row"><h2>${t}</h2>${link || ""}</div><div class="grid">${body}</div>`;

views.home = () => {
  const ads = S.info.ads, now = Date.now() - 36e5;
  const open = arr(S.matches).filter(m => m.status === "open").sort((a, b) => a.when - b.when).slice(0, 6);
  const tours = arr(S.tours).filter(t => t.status === "open" && t.startAt >= now).sort((a, b) => a.startAt - b.startAt).slice(0, 6);
  return `<section class="hero"><h1>eFOOTBALL <span>LIVE ARENA</span></h1><p>Cheza Friendly Matches 1v1, tazama LIVE, na tengeneza mashindano yako.</p>
  <div class="acts" style="justify-content:center">${BTN.replace(/^<div[^>]*>|<\/div>$/g, "")}</div></section>
  ${arr(S.ann).sort((a, b) => b.at - a.at).slice(0, 3).map(a => `<div class="ann">📢 ${esc(a.text)}</div>`).join("")}
  ${section("🔴 Live Friendly Matches", lives().slice(0, 4).map(liveCard).join("") || empty("Hakuna mechi LIVE sasa."), `<a href="#/live">See all →</a>`)}
  ${section("⚔ Open Friendly Challenges", open.map(matchCard).join("") || empty("Hakuna challenges. Kuwa wa kwanza!"), `<a href="#/matches">See all →</a>`)}
  ${section("🏆 Upcoming Tournament Rooms", tours.map(tourCard).join("") || empty("Hakuna rooms zinazokuja."), `<a href="#/tours">See all →</a>`)}
  ${ads?.title ? `<a class="card ad" href="${esc(ads.url)}" target="_blank" rel="noopener sponsored"><small>Sponsored</small><h3>${esc(ads.title)}</h3>${ads.img ? `<img src="${esc(ads.img)}" alt="" style="max-width:100%;border-radius:10px">` : ""}</a>` : ""}
  <h2>About</h2><p>${esc(S.info.about || "Jukwaa la wachezaji wa eFootball Mobile.")}</p>`;
};
views.matches = () => {
  const F = [["all", "All"], ["open", "Open"], ["accepted", "Matched"], ["live", "Live"], ["finished", "Finished"]];
  const l = arr(S.matches).filter(m => m.status !== "cancelled" && (S.f === "all" || m.status === S.f)).sort((a, b) => b.createdAt - a.createdAt);
  return `<h2>Friendly Matches (1 vs 1)</h2>${BTN.replace(/<a class="btn" href="#\/create-tour".*?<\/a>/, "")}
  <div class="tabs">${F.map(f => `<button class="${S.f === f[0] ? "" : "alt"}" data-a="filter" data-s="${f[0]}">${f[1]}</button>`).join("")}</div>
  <div class="grid">${l.map(matchCard).join("") || empty("Hakuna mechi hapa.")}</div>`;
};
views.tours = () => `<h2>Tournament Rooms</h2>${BTN.replace(/<a class="btn" href="#\/create-match".*?<\/a>/, "")}<p>Tournament rooms ni za kupanga mashindano tu — hazina LIVE.</p>
  <div class="grid">${arr(S.tours).sort((a, b) => a.startAt - b.startAt).map(tourCard).join("") || empty("Hakuna rooms bado.")}</div>`;
views.live = () => `<h2>🔴 Live Matches</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(320px,1fr))">${lives().map(liveCard).join("") || empty("Hakuna LIVE kwa sasa. Unda mechi, weka link ya YouTube Live kisha bonyeza Go LIVE.")}</div>`;
views["create-match"] = () => !S.user ? views.auth() : `<h2>Create Friendly Match</h2><form class="card" data-f="match">
  <label>Date</label><input type="date" name="date" required><label>Time</label><input type="time" name="time" required>
  <label>YouTube Live link au ID (hiari)</label><input name="yt" placeholder="https://youtube.com/live/..."><textarea name="note" maxlength="200" placeholder="Maelezo, rules, kiwango cha team..."></textarea><button>Publish Challenge</button></form>`;
views["create-tour"] = () => !S.user ? views.auth() : `<h2>Create Tournament Room</h2><form class="card" data-f="tour">
  <input name="name" placeholder="Tournament name" maxlength="60" required><textarea name="description" maxlength="300" placeholder="Description"></textarea>
  <label>Starting date</label><input type="date" name="date" required><label>Starting time</label><input type="time" name="time" required>
  <label>Maximum participants</label><input type="number" name="max" min="2" max="128" value="16" required><textarea name="rules" maxlength="600" placeholder="Tournament rules" required></textarea><button>Create Room</button></form>`;
views.dash = () => {
  if (!S.user) return views.auth();
  const u = S.user.uid, M = arr(S.matches), st = stats(u);
  const my = M.filter(m => (m.hostId === u || m.opponentId === u) && m.status !== "cancelled"), sent = M.filter(m => m.requests?.[u] && m.hostId !== u && m.status === "open");
  const pend = M.filter(m => m.hostId === u && m.status === "open" && m.requests).reduce((n, m) => n + arr(m.requests).length, 0);
  const mt = arr(S.tours).filter(t => t.ownerId === u), jt = arr(S.tours).filter(t => t.players?.[u] && t.ownerId !== u);
  const mine = m => { const host = m.hostId === u; return `<div class="card">${strip(matchCard(m))}<div class="acts">${host ? `
    ${arr(m.requests).map(r => `<span>${esc(r.name)} <button data-a="accept" data-id="${m.id}" data-u="${r.id}" data-n="${esc(r.name)}">Accept</button> <button class="red" data-a="reject" data-id="${m.id}" data-u="${r.id}">Reject</button></span>`).join("")}
    <button class="alt" data-a="yt" data-id="${m.id}">YouTube link</button><button data-a="setst" data-id="${m.id}" data-s="live">Go LIVE</button><button class="alt" data-a="score" data-id="${m.id}">Update score</button>
    <button class="alt" data-a="setst" data-id="${m.id}" data-s="finished">Finish</button><button class="alt" data-a="setst" data-id="${m.id}" data-s="cancelled">Cancel</button><button class="red" data-a="delm" data-id="${m.id}">Delete</button>`
    : `<button class="red" data-a="setst" data-id="${m.id}" data-s="cancelled">Withdraw</button>`}</div></div>`; };
  const tmg = t => `<div class="card">${strip(tourCard(t))}<div class="acts">${arr(t.players).filter(p => p.id !== u).map(p => `<button class="alt" data-a="kick" data-id="${t.id}" data-u="${p.id}">Remove ${esc(p.name)}</button>`).join("")}
    <button class="alt" data-a="tst" data-id="${t.id}" data-s="open">Open</button><button class="alt" data-a="tst" data-id="${t.id}" data-s="closed">Close</button><button class="alt" data-a="tst" data-id="${t.id}" data-s="ongoing">Start</button><button class="alt" data-a="tst" data-id="${t.id}" data-s="finished">Finish</button><button class="red" data-a="delt" data-id="${t.id}">Delete</button></div></div>`;
  return `<h2>Dashboard — ${esc(name())}</h2>${BTN}<p>Wins: <b style="color:var(--g)">${st.w}</b> · Losses: <b>${st.l}</b> · Pending challenges: <b style="color:var(--g)">${pend}</b></p>
  ${section("My Friendly Matches", my.map(mine).join("") || empty("Hujaunda mechi bado."))}
  ${section("Challenges I Sent", sent.map(m => `<div class="card">${strip(matchCard(m))}<div class="acts"><button class="red" data-a="reject" data-id="${m.id}" data-u="${u}">Cancel request</button></div></div>`).join("") || empty("Hujatuma challenge."))}
  ${section("My Tournament Rooms", mt.map(tmg).join("") || empty("Hujaunda room."))}
  ${section("Joined Rooms", jt.map(tourCard).join("") || empty("Hujajiunga na room."))}
  <h2>Edit Profile</h2><form class="card" data-f="profile"><input name="username" value="${esc(S.me?.username)}" minlength="3" maxlength="20" required><input name="efootballId" value="${esc(S.me?.efootballId)}" placeholder="eFootball ID"><input name="photo" value="${esc(S.me?.photo)}" placeholder="Photo URL (https://)"><button>Save</button></form>`;
};
A.filter = (id, b) => { S.f = b.dataset.s; render(); };
A.kick = (id, b) => remove(ref(db, `tournaments/${id}/players/${b.dataset.u}`));
// users register WITHOUT email verification
F.register = async d => {
  try {
    const c = await createUserWithEmailAndPassword(auth, d.email, d.password);
    await set(ref(db, "users/" + c.user.uid), { username: d.username, efootballId: d.efootballId || "", photo: /^https:\/\//.test(d.photo) ? d.photo : "", createdAt: Date.now() });
    toast("Karibu! Akaunti imetengenezwa."); location.hash = "#/dash";
  } catch (x) { toast(x.code === "auth/email-already-in-use" ? "Email tayari inatumika" : x.code || x.message); }
};
F.match = d => { if (!can()) return; const t = Date.parse(d.date + "T" + d.time); if (d.yt && !ytId(d.yt)) return toast("YouTube link si sahihi");
  push(ref(db, "friendlyMatches"), { hostId: S.user.uid, hostName: name(), status: "open", when: t, note: d.note, yt: ytId(d.yt), hostScore: 0, oppScore: 0, createdAt: Date.now() }).then(() => { toast("Challenge imechapishwa"); location.hash = "#/dash"; }).catch(x => toast(x.code)); };
F.tour = d => { if (!can()) return;
  push(ref(db, "tournaments"), { ownerId: S.user.uid, ownerName: name(), name: d.name, description: d.description, startAt: Date.parse(d.date + "T" + d.time), max: Math.min(128, Math.max(2, +d.max)), rules: d.rules, status: "open", createdAt: Date.now() }).then(() => { toast("Room imeundwa"); location.hash = "#/dash"; }).catch(x => toast(x.code)); };
document.querySelector(".logo")?.setAttribute("href", "#/");

render();
