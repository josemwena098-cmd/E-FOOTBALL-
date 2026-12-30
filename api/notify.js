const admin = require("firebase-admin");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).send("POST tu");
  try {
    if (!admin.apps.length) admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
      databaseURL: "https://josvexa-default-rtdb.firebaseio.com"
    });
    const user = await admin.auth().verifyIdToken((req.headers.authorization || "").slice(7));
    if (user.email !== "josvexatechnology@gmail.com") return res.status(403).send("Si admin");
    const id = String(req.body.id);
    const movie = (await admin.database().ref("movies/" + id).get()).val();
    if (!movie || !movie.published) return res.status(400).send("Movie haijawa published");
    const sent = admin.database().ref("notified/" + id);
    if ((await sent.get()).exists()) return res.send("Notification ilishatumwa");
    await admin.messaging().send({
      topic: "movies",
      notification: { title: "Movie mpya: " + movie.title, body: "Fungua JOSVEXA MOVIES utazame." },
      android: { priority: "high" }
    });
    await sent.set(true);
    res.send("Notification imetumwa");
  } catch (e) {
    console.error(e);
    res.status(500).send("Kosa");
  }
};
