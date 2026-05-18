/**
 * AUDITLY backend — Express entrypoint.
 *
 * Environment: copy .env.example -> .env first, then run `npm install`,
 * `npm run init-db`, and `npm run dev`.
 */
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const app = express();

// ---------- middleware ----------
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (_, res) => {
  res.send("AUDITLY Backend Running");
});

// Serve uploaded answer-sheet images so the React side can preview them.
app.use(
  "/uploads",
  express.static(path.resolve(__dirname, process.env.UPLOAD_DIR || "uploads")),
);

// ---------- routes ----------
app.get("/api/health", (_, res) =>
  res.json({ status: "ok", service: "auditly-server" }),
);

app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/dashboard", require("./routes/dashboard"));
app.use("/api/classes", require("./routes/classes"));
app.use("/api/exams", require("./routes/exams"));
app.use("/api/answer-sheets", require("./routes/answerSheets"));
app.use("/api/results", require("./routes/results"));
app.use("/api/notifications", require("./routes/notifications"));
app.use("/api/downloads", require("./routes/downloads"));
app.use("/api/questionnaires", require("./routes/questionnaires"));

// ---------- catch-alls ----------
app.use((req, res) =>
  res.status(404).json({ error: "Not found", path: req.originalUrl }),
);
app.use((err, _, res, __) => {
  console.error(err);
  res
    .status(err.status || 500)
    .json({ error: err.message || "Internal Server Error" });
});

// ---------- start ----------
const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, () => {
  console.log(`AUDITLY backend listening on http://localhost:${PORT}`);
});
