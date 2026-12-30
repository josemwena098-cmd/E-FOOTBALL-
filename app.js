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
    onValue(ref(db, "movies"), s => { movies = s.val() || {}; renderMovies(); }, fail),
    onValue(ref(db, "categories"), s => {
      cats = s.val() || {};
      if (!s.exists() && !seeded) {
        seeded = true;
        run(() => update(ref(db, "categories"), Object.fromEntries(DEFAULT_CATS.map(n => [n.toLowerCase(), n]))));
      }
      renderCats();
    }, fail)
  ];
});

function renderCats() {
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
  const toggle = key => run(() => update(ref(db, "movies/" + id), { [key]: !m[key] }), "Imebadilishwa");
  actions.append(
    el("button", "Edit", () => edit(id)),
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
    el("p", `${m.category}, ${m.releaseYear}. ${m.published ? "Published" : "Unpublished"}. Download ${m.downloadEnabled ? "imewashwa" : "imezimwa"}.`),
    actions
  );
  box.append(img, info);
  return box;
}

function edit(id) {
  editId = id;
  FIELDS.forEach(f => $(f).value = movies[id][f] ?? "");
  $("published").checked = movies[id].published;
  $("downloadEnabled").checked = movies[id].downloadEnabled;
  $("formTitle").textContent = "Hariri movie";
  $("cancel").hidden = false;
  $("movieForm").scrollIntoView({ behavior: "smooth" });
}
function resetForm() {
  editId = null;
  $("movieForm").reset();
  $("formTitle").textContent = "Ongeza movie";
  $("cancel").hidden = true;
}
$("cancel").onclick = resetForm;

$("movieForm").onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map(f => [f, $(f).value.trim()]));
  data.releaseYear = Number(data.releaseYear);
  data.published = $("published").checked;
  data.downloadEnabled = $("downloadEnabled").checked;
  if (!data.title) return toast("Andika jina la movie");
  if (![data.posterUrl, data.driveUrl, data.bannerUrl].every(u => !u || u.startsWith("https://")))
    return toast("Link zote zianze na https://");
  if (data.driveUrl.includes("drive.google.com") && !/\/file\/d\/[\w-]+|[?&]id=[\w-]+/.test(data.driveUrl))
    return toast("Weka link ya faili la Drive, si ya folder");
  const id = editId || push(ref(db, "movies")).key;
  data.id = id;
  data.createdAt = editId ? movies[id].createdAt : serverTimestamp();
  $("saveBtn").disabled = true;
  if (await run(() => set(ref(db, "movies/" + id), data), "Movie imehifadhiwa")) resetForm();
  $("saveBtn").disabled = false;
};
