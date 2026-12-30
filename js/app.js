import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, get, set, push, update, remove, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = id => document.getElementById(id);
const form = $("movie");
const DEFAULT_CATS = ["Action", "Comedy", "Horror", "Drama"];
let movies = {}, cats = {}, editId = null, stops = [], timer;

function say(text) {
  $("msg").textContent = text;
  $("msg").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => $("msg").hidden = true, 4000);
}
async function run(task, done) {
  try { await task(); if (done) say(done); return true; }
  catch (e) { say("Imeshindikana: " + (e.code || e.message)); return false; }
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, onClick) {
  const b = el("button", text);
  b.type = "button";
  b.onclick = onClick;
  return b;
}

onAuthStateChanged(auth, async user => {
  stops.forEach(stop => stop());
  stops = [];
  $("app").hidden = true;
  if (!user) { $("login").hidden = false; return; }
  let isAdmin = false;
  await run(async () => isAdmin = (await get(ref(db, "admins/" + user.uid))).val() === true);
  if (!isAdmin) {
    say("Akaunti hii si admin. UID: " + user.uid);
    $("login").hidden = false;
    await signOut(auth);
    return;
  }
  $("login").hidden = true;
  $("app").hidden = false;
  const fail = e => say("Imeshindikana kusoma: " + e.code);
  stops = [
    onValue(ref(db, "movies"), s => { movies = s.val() || {}; render(); }, fail),
    onValue(ref(db, "categories"), s => { cats = s.val() || {}; renderCats(); }, fail)
  ];
});

$("login").onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  run(() => signInWithEmailAndPassword(auth, f.email.value.trim(), f.password.value));
};
$("logout").onclick = () => run(() => signOut(auth));

function render() {
  const all = Object.entries(movies);
  const published = all.filter(([, m]) => m.published).length;
  $("total").textContent = all.length;
  $("pub").textContent = published;
  $("unpub").textContent = all.length - published;
  const q = $("search").value.trim().toLowerCase();
  const shown = all
    .filter(([, m]) => `${m.title} ${m.category}`.toLowerCase().includes(q))
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  $("list").replaceChildren(...shown.map(([id, m]) => {
    const li = el("li"), img = el("img"), info = el("div"), actions = el("div", "", "actions");
    img.src = m.posterUrl;
    img.alt = "";
    const toggle = (key, message) => run(() => update(ref(db, "movies/" + id), { [key]: !m[key] }), message);
    actions.append(
      button("Hariri", () => openForm(id)),
      button(m.published ? "Ondoa hewani" : "Chapisha", () => toggle("published", "Imebadilishwa")),
      button(m.downloadEnabled ? "Zima download" : "Washa download", () => toggle("downloadEnabled", "Imebadilishwa")),
      button("Futa", () => confirm(`Futa "${m.title}" kabisa?`) && run(() => remove(ref(db, "movies/" + id)), "Imefutwa"))
    );
    info.append(el("strong", m.title),
      el("small", `${m.category}, ${m.releaseYear}. ${m.published ? "Imechapishwa" : "Haijachapishwa"}`), actions);
    li.append(img, info);
    return li;
  }));
  if (!shown.length) $("list").append(el("li", all.length ? "Hakuna movie inayolingana." : "Bado hakuna movie. Bonyeza Ongeza movie."));
}
$("search").oninput = render;

const catNames = () => [...new Set([...DEFAULT_CATS, ...Object.values(cats)])].sort();

function renderCats() {
  $("cats").replaceChildren(...catNames().map(name => {
    const li = el("li", name);
    const key = Object.keys(cats).find(k => cats[k] === name);
    if (key && !DEFAULT_CATS.includes(name)) li.append(button("Futa", () => {
      if (Object.values(movies).some(m => m.category === name)) return say("Kuna movie zinazotumia category hii.");
      run(() => remove(ref(db, "categories/" + key)), "Imefutwa");
    }));
    return li;
  }));
}
$("catForm").onsubmit = async e => {
  e.preventDefault();
  const f = e.target, name = f.elements.name.value.trim();
  if (!name || catNames().some(c => c.toLowerCase() === name.toLowerCase())) return say("Category tayari ipo au ni tupu.");
  if (await run(() => set(push(ref(db, "categories")), name), "Imeongezwa")) f.reset();
};

function openForm(id) {
  editId = id;
  const m = id ? movies[id] : {};
  form.reset();
  form.category.replaceChildren(...catNames().map(c => new Option(c)));
  for (const key of ["title", "description", "category", "releaseYear", "posterUrl", "bannerUrl", "driveUrl"])
    if (m[key]) form.elements[key].value = m[key];
  form.published.checked = !!m.published;
  form.downloadEnabled.checked = !!m.downloadEnabled;
  $("dlgTitle").textContent = id ? "Hariri movie" : "Ongeza movie";
  $("dlg").showModal();
}
$("add").onclick = () => openForm(null);
$("cancel").onclick = () => $("dlg").close();

// Link ya Drive hubadilishwa kuwa link ya faili; folder hukataliwa.
function videoUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("Tumia link ya https");
  if (url.hostname !== "drive.google.com") return url.href;
  const id = url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get("id");
  if (!id || url.pathname.includes("/folders/")) throw new Error("Weka link ya faili la Drive, si folder");
  return "https://drive.google.com/uc?export=download&id=" + id;
}

form.onsubmit = async e => {
  e.preventDefault();
  const submit = form.querySelector(".red");
  submit.disabled = true;
  const ok = await run(async () => {
    const target = editId ? ref(db, "movies/" + editId) : push(ref(db, "movies"));
    const value = key => form.elements[key].value.trim();
    await update(target, {
      id: target.key,
      title: value("title"),
      description: value("description"),
      category: value("category"),
      releaseYear: Number(value("releaseYear")),
      posterUrl: value("posterUrl"),
      bannerUrl: value("bannerUrl"),
      driveUrl: videoUrl(value("driveUrl")),
      published: form.published.checked,
      downloadEnabled: form.downloadEnabled.checked,
      createdAt: movies[editId]?.createdAt || serverTimestamp()
    });
  }, "Imehifadhiwa");
  submit.disabled = false;
  if (ok) $("dlg").close();
};
