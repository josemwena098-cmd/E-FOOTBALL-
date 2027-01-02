import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, set, push, update, remove, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = id => document.getElementById(id);
const FIELDS = ["title", "description", "category", "releaseYear", "posterUrl", "bannerUrl", "driveUrl"];
const DEFAULT_CATS = ["Action", "Comedy", "Horror", "Drama"];
let movies = {}, cats = {}, editId = null, stops = [];

function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $("toast").hidden = true, 4000);
}
async function run(task, done) {
  try { await task(); if (done) toast(done); return true; }
  catch (e) { toast("Imeshindikana: " + e.message); return false; }
}
function el(tag, text, onClick) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (onClick) { node.type = "button"; node.onclick = onClick; }
  return node;
}

$("loginForm").onsubmit = async e => {
  e.preventDefault();
  $("loginMsg").textContent = "Inaingia...";
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (err) {
    $("loginMsg").textContent = "Imeshindikana kuingia: " + err.code;
  }
};
$("logout").onclick = () => { $("loginForm").reset(); $("loginMsg").textContent = ""; signOut(auth); };

onAuthStateChanged(auth, async user => {
  stops.forEach(stop => stop());
  stops = [];
  $("app").hidden = true;
  $("loginForm").hidden = false;
  if (!user) return;
  if (user.email !== "josvexatechnology@gmail.com") {
    $("loginMsg").textContent = "Akaunti hii si ya admin.";
    signOut(auth);
    return;
  }
  $("loginForm").hidden = true;
  $("app").hidden = false;
  const fail = e => toast("Imeshindikana kusoma data: " + e.message);
  let seeded = false;
  stops = [
    onValue(ref(db, "registrations"), s => {
      const list = Object.values(s.val() || {});
      $("regCount").textContent = list.length;
      $("regs").replaceChildren(...list.reverse().slice(0, 100).map(r => el("p", `${r.name}: ${r.phone}`)));
    }, fail),
    onValue(ref(db, "movies"), s => { movies = s.val() || {}; renderMovies(); }, fail),
    onValue(ref(db, "categories"), s => {
      cats = s.val() || {};
      if (!s.exists() && !seeded) {
        seeded = true;
        run(() => update(ref(db, "categories"), Object.fromEntries(DEFAULT_CATS.map(n => [n.toLowerCase(), n]))));
      }
      renderCats();
      renderMovies();
    }, fail)
  ];
});

const FLAGS = ["fresh", "shorts", "trending", "popular", "published", "downloadEnabled"];

function showImages() {
  for (const [input, img] of [["posterUrl", "posterPreview"], ["bannerUrl", "bannerPreview"]]) {
    const url = $(input).value.trim();
    $(img).hidden = !url.startsWith("https://");
    if (!$(img).hidden && $(img).getAttribute("src") !== url) {
      $(img).onerror = () => { $(img).hidden = true; toast("Picha haifunguki. Angalia link."); };
      $(img).src = url;
    }
  }
}
$("posterUrl").onchange = $("bannerUrl").onchange = showImages;

function clearPlayer() { $("player").replaceChildren(); $("videoMsg").textContent = ""; }
$("driveUrl").oninput = clearPlayer;
$("testVideo").onclick = () => {
  clearPlayer();
  const url = $("driveUrl").value.trim();
  if (!url.startsWith("https://")) return toast("Bandika link ya https kwanza");
  const drive = url.includes("drive.google.com") && url.match(/(?:\/file\/d\/|[?&]id=)([\w-]+)/);
  const node = el(drive ? "iframe" : "video");
  if (drive) {
    node.allowFullscreen = true;
    $("videoMsg").textContent = "Bonyeza play. Hii ni preview ya Drive, haithibitishi kuwa app itaicheza.";
  } else {
    node.controls = true;
    $("videoMsg").textContent = "Inapakia video...";
    node.onloadedmetadata = () => $("videoMsg").textContent = "Video inafunguka.";
    node.onerror = () => $("videoMsg").textContent = "Video haifunguki kwenye browser hii.";
  }
  node.src = drive ? `https://drive.google.com/file/d/${drive[1]}/preview` : url;
  $("player").append(node);
};

// Featured ni movie moja tu
const unfeatureOthers = id => Object.fromEntries(
  Object.entries(movies).filter(([k, m]) => k !== id && m.featured).map(([k]) => [k + "/featured", false]));
const toggleFlag = (id, key) => run(() => update(ref(db, "movies"), {
  ...(key === "featured" && !movies[id].featured ? unfeatureOthers(id) : {}),
  [id + "/" + key]: !movies[id][key]
}), "Imebadilishwa").then(ok => { if (ok && key === "published" && movies[id]?.published) notify(id); });
$("catFilter").onchange = $("statusFilter").onchange = () => renderMovies();

async function notify(id) {
  try {
    const r = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + await auth.currentUser.getIdToken() },
      body: JSON.stringify({ id })
    });
    toast(r.ok ? await r.text() : "Notification imeshindikana: " + r.status);
  } catch (e) { toast("Notification imeshindikana: " + e.message); }
}

function renderCats() {
  const chosen = $("catFilter").value;
  $("catFilter").replaceChildren(new Option("Category zote", ""), ...Object.values(cats).map(n => new Option(n, n)));
  $("catFilter").value = Object.values(cats).includes(chosen) ? chosen : "";
  const selected = $("category").value;
  $("category").replaceChildren(...Object.values(cats).map(n => new Option(n, n)));
  if (selected) $("category").value = selected;
  $("cats").replaceChildren(...Object.entries(cats).map(([id, name]) => el("button", name + " ✕", () => {
    if (Object.values(movies).some(m => m.category === name)) return toast("Category hii ina movie. Zihamishe kwanza.");
    if (confirm("Futa category " + name + "?")) run(() => remove(ref(db, "categories/" + id)), "Imefutwa");
  })));
}

$("catForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("catName").value.trim();
  if (!name) return;
  if (Object.values(cats).some(c => c.toLowerCase() === name.toLowerCase())) return toast("Category ipo tayari");
  if (await run(() => set(push(ref(db, "categories")), name), "Category imeongezwa")) $("catName").value = "";
};

function renderMovies() {
  const all = Object.entries(movies);
  const published = all.filter(([, m]) => m.published).length;
  $("total").textContent = all.length;
  $("pub").textContent = published;
  $("unpub").textContent = all.length - published;
  const q = $("search").value.toLowerCase();
  const found = all
    .filter(([, m]) => `${m.title} ${m.category} ${m.releaseYear}`.toLowerCase().includes(q))
    .filter(([, m]) => !$("catFilter").value || m.category === $("catFilter").value)
    .filter(([, m]) => !$("statusFilter").value || !!m.published === ($("statusFilter").value === "yes"))
    .sort((a, b) => b[1].createdAt - a[1].createdAt);
  $("list").replaceChildren(...found.map(([id, m]) => card(id, m)));
  if (!found.length) $("list").textContent = all.length ? "Hakuna movie inayolingana." : "Bado hakuna movie. Ongeza ya kwanza.";
}
$("search").oninput = renderMovies;

function card(id, m) {
  const box = el("article"), info = el("div"), actions = el("div"), img = el("img");
  box.className = "movie";
  actions.className = "actions";
  img.src = m.posterUrl;
  img.alt = m.title;
  const toggle = key => toggleFlag(id, key);
  actions.append(
    el("button", "Edit", () => edit(id)),
    el("button", m.fresh ? "Off Mpya" : "Weka Mpya", () => {
      if (!m.fresh) return toggle("fresh");
      edit(id);
      $("fresh").checked = false;
      $("category").focus();
      toast("Chagua category, kisha bonyeza Hifadhi movie");
    }),
    el("button", m.trending ? "Ondoa Trending" : "Weka Trending", () => toggle("trending")),
    el("button", m.popular ? "Ondoa Popular" : "Weka Popular", () => toggle("popular")),
    el("button", m.published ? "Unpublish" : "Publish", () => toggle("published")),
    el("button", m.downloadEnabled ? "Zima download" : "Washa download", () => toggle("downloadEnabled")),
    el("button", "Futa", () => {
      if (confirm("Futa " + m.title + " kabisa?")) run(async () => {
        await remove(ref(db, "movies/" + id));
        if (editId === id) resetForm();
      }, "Movie imefutwa");
    })
  );
  info.append(
    el("h3", m.title),
    el("p", `${m.parts ? "Vipande " + (m.parts.length + 1) + ". " : ""}${m.category}, ${m.releaseYear}. ${m.published ? "Published" : "Unpublished"}. Download ${m.downloadEnabled ? "imewashwa" : "imezimwa"}.`),
    actions
  );
  box.append(img, info);
  return box;
}

function edit(id) {
  editId = id;
  FIELDS.forEach(f => $(f).value = movies[id][f] ?? "");
  FLAGS.forEach(f => $(f).checked = !!movies[id][f]);
  $("parts").value = (movies[id].parts || []).join("\n");
  clearPlayer();
  showImages();
  $("formTitle").textContent = "Hariri movie";
  $("cancel").hidden = false;
  $("movieForm").scrollIntoView({ behavior: "smooth" });
}
function resetForm() {
  editId = null;
  $("movieForm").reset();
  clearPlayer();
  showImages();
  $("formTitle").textContent = "Ongeza movie";
  $("cancel").hidden = true;
}
$("cancel").onclick = resetForm;

$("movieForm").onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map(f => [f, $(f).value.trim()]));
  data.releaseYear = Number(data.releaseYear);
  data.parts = $("parts").value.split("\n").map(u => u.trim()).filter(Boolean);
  const bad = data.parts.findIndex(u => !u.startsWith("https://") || u.includes("/folders/"));
  if (bad >= 0) return toast(`Link ya Kipande ${bad + 2} si sahihi`);
  FLAGS.forEach(f => data[f] = $(f).checked);
  if (!data.title) return toast("Andika jina la movie");
  const driveId = data.driveUrl.match(/(?:\/file\/d\/|[?&]id=)([\w-]+)/);
  if (!data.posterUrl && driveId) data.posterUrl = `https://drive.google.com/thumbnail?id=${driveId[1]}&sz=w600`;
  if (!data.posterUrl) return toast("Weka Poster URL");
  if (![data.posterUrl, data.driveUrl, data.bannerUrl].every(u => !u || u.startsWith("https://")))
    return toast("Link zote zianze na https://");
  if (data.driveUrl.includes("drive.google.com") && !/\/file\/d\/[\w-]+|[?&]id=[\w-]+/.test(data.driveUrl))
    return toast("Weka link ya faili la Drive, si ya folder");
  const id = editId || push(ref(db, "movies")).key;
  data.id = id;
  data.createdAt = editId ? movies[id].createdAt : serverTimestamp();
  $("saveBtn").disabled = true;
  if (await run(() => update(ref(db, "movies"), { ...(data.featured ? unfeatureOthers(id) : {}), [id]: data }), "Movie imehifadhiwa")) { resetForm(); if (data.published) notify(id); }
  $("saveBtn").disabled = false;
};

// ===== Nyongeza: loading ya login na shimmer ya list =====
const loginButton = $("loginForm").querySelector("button");
$("loginForm").addEventListener("submit", () => loginButton.classList.add("loading"));
new MutationObserver(() => {
  if ($("loginMsg").textContent !== "Inaingia...") loginButton.classList.remove("loading");
}).observe($("loginMsg"), { childList: true });
onAuthStateChanged(auth, () => loginButton.classList.remove("loading"));
$("list").classList.add("shimmer");
new MutationObserver(() => $("list").classList.remove("shimmer")).observe($("list"), { childList: true });

// ===== Update ya app =====
$("updateForm").onsubmit = async e => {
  e.preventDefault();
  const url = $("apkUrl").value.trim();
  if (!url.startsWith("https://")) return toast("Link ianze na https://");
  if (await run(() => set(ref(db, "appUpdate"), { versionCode: 100 + Number($("buildNo").value), url }), "Update imetumwa")) $("updateForm").reset();
};
