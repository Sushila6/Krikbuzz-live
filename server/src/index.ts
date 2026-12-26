import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import authRoutes from "./routes/auth";
import matchRoutes from "./routes/matches";
import predictionRoutes from "./routes/predictions";
import chatRoutes from "./routes/chat";
import askRoutes from "./routes/ask";
import { startSimulator } from "./services/simulator";
import { startPredictionScoring } from "./services/predictions";
import { startCommentary } from "./services/commentary";
import { attachHub } from "./ws/hub";
import newsRoutes from "./routes/news";
import adminRoutes from "./routes/admin";
import tournamentsRouter from "./routes/tournaments";
import teamsRouter from "./routes/teams";
import summaryRouter from "./routes/summary";
import { startNewsFetcher } from "./services/newsFeed";
import helmet from "helmet";
import { startDemoCleanup } from "./services/cleanup";
import googleAuthRouter from "./routes/googleAuth";
import highlightsRouter from "./routes/highlights";
import recoveryRouter from "./routes/recovery.js";
import matchInfoRouter from "./routes/matchInfo.js";
import inningsSummaryRouter from "./routes/inningsSummary.js"; 

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing in .env");
  process.exit(1);
}

const app = express();
app.use(helmet());
app.set("trust proxy", 1); // behind Render/Railway: req.ip is the real client, not the proxy
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : true }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", askRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/tournaments", tournamentsRouter);
app.use("/api/teams", teamsRouter);
app.use("/api/matches", summaryRouter);
app.use("/api/auth/google", googleAuthRouter);
app.use("/api/matches", highlightsRouter);
app.use("/api/auth", recoveryRouter);
app.use("/api/matches", matchInfoRouter);
app.use("/api/matches", inningsSummaryRouter);

const server = http.createServer(app);
attachHub(server); // must come BEFORE startCommentary so balls are broadcast first
startPredictionScoring();
startCommentary();

const port = Number(process.env.PORT) || 4000;
server.listen(port, () => {
  startNewsFetcher();
  startDemoCleanup();
  console.log(`Server running on http://localhost:${port}`);
  if (process.env.SIMULATOR !== "off") startSimulator("demo");
});