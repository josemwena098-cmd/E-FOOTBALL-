import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
// Firebase web config is public by design; security comes from Database Rules.
const app = initializeApp({
  apiKey: "AIzaSyBBxoWODxEVasA8fZmPECXW9nYNzWb1rsk",
  authDomain: "josvexa.firebaseapp.com",
  databaseURL: "https://josvexa-default-rtdb.firebaseio.com",
  projectId: "josvexa",
  storageBucket: "josvexa.firebasestorage.app",
  messagingSenderId: "39054488898",
  appId: "1:39054488898:web:7f2b596d285661fcfb04db"
});
export const auth = getAuth(app);
export const db = getDatabase(app);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = t => t ? new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "TBA";
export const ytId = s => { const m = String(s || "").trim().match(/(?:v=|youtu\.be\/|live\/|embed\/)([\w-]{11})|^([\w-]{11})$/); return m ? (m[1] || m[2]) : ""; };
export const toast = t => { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3200); };
