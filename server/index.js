import { createServer } from "http";
import "./config/env.js";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { Server } from "socket.io";
import userroutes from "./routes/auth.js";
import videoroutes from "./routes/video.js";
import likeroutes from "./routes/like.js";
import watchlaterroutes from "./routes/watchlater.js";
import historyrroutes from "./routes/history.js";
import commentroutes from "./routes/comment.js";
import downloadroutes from "./routes/download.js";
import downloadshistoryroutes from "./routes/downloads.js";
import paymentroutes from "./routes/payment.js";
import otproutes from "./routes/otp.js";
import apiauthroutes from "./routes/apiAuth.js";
import videocallroutes from "./routes/videoCall.js";
import friendroutes from "./routes/friend.js";
import { logRazorpayStartupStatus } from "./config/razorpay.js";
import { setupCallSignaling } from "./socket/callSignaling.js";
import users from "./Modals/Auth.js";
import Otp from "./Modals/Otp.js";
import Download from "./Modals/download.js";
import Payment from "./Modals/Payment.js";
import { verifyJwt } from "./services/jwt.js";
import { verifyFirebaseIdToken } from "./services/firebaseAuth.js";

const app = express();
if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY);

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  ...(process.env.CLIENT_URLS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);
const corsOptions = {
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.has(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
};

app.use(cors(corsOptions));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ limit: "1mb", extended: true }));
app.use(
  "/uploads",
  (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Accept-Ranges", "bytes");
    next();
  },
  express.static("uploads", {
    etag: false,
    lastModified: false,
    maxAge: 0,
  })
);

app.get("/", (req, res) => {
  res.send("You tube backend is working");
});

app.use("/user", userroutes);
app.use("/video", videoroutes);
app.use("/like", likeroutes);
app.use("/watch", watchlaterroutes);
app.use("/history", historyrroutes);
app.use("/comment", commentroutes);
app.use("/api/download", downloadroutes);
app.use("/api/downloads", downloadshistoryroutes);
app.use("/api/payment", paymentroutes);
app.use("/api/otp", otproutes);
app.use("/api/auth", apiauthroutes);
app.use("/api/video-call", videocallroutes);
app.use("/api/friends", friendroutes);

app.use((error, req, res, _next) => {
  const status = error?.code === "LIMIT_FILE_SIZE" ? 413 : Number(error?.status || error?.statusCode) || 500;
  const message = status === 413 ? "Video exceeds the 500 MB upload limit" : status < 500 ? "Invalid request" : "Request could not be completed";
  if (status >= 500) console.error("API request failed:", req.method, req.path, error?.message || "unknown error");
  if (res.headersSent) return;
  return res.status(status).json({ message });
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: corsOptions,
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    let dbUser = null;

    try {
      const payload = verifyJwt(token);
      dbUser = await users.findById(payload.userId);
    } catch {
      const firebaseUser = await verifyFirebaseIdToken(token);
      dbUser = await users.findOne({
        $or: [
          { firebaseUid: firebaseUser.firebaseUid },
          { email: firebaseUser.email },
        ],
      });
    }

    if (!dbUser) {
      return next(new Error("User not found for token"));
    }

    socket.data.userId = dbUser._id.toString();
    return next();
  } catch (error) {
    console.error("Socket auth error:", error.message);
    return next(new Error("Invalid or expired token"));
  }
});

setupCallSignaling(io);

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 32 || /replace|placeholder|yourtube-dev/i.test(process.env.JWT_SECRET)) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters");
}
const validMongoUrl = process.env.DB_URL?.startsWith("mongodb://") || process.env.DB_URL?.startsWith("mongodb+srv://");
if (!validMongoUrl || /your_user|your_password|placeholder/i.test(process.env.DB_URL || "")) {
  throw new Error("DB_URL must be configured with a valid MongoDB connection string before starting the backend");
}
if (!process.env.OTP_PEPPER || process.env.OTP_PEPPER.trim().length < 32 || /replace|placeholder/i.test(process.env.OTP_PEPPER)) {
  throw new Error("OTP_PEPPER must be configured with at least 32 random characters");
}

const PORT = process.env.PORT || 5000;

const DBURL = process.env.DB_URL;

const startBackend = async () => {
  await mongoose.connect(DBURL);
  // Ensure uniqueness/TTL constraints are actually present before accepting API traffic.
  await Promise.all([Otp.init(), Download.init(), Payment.init()]);
  // Invalidate and remove legacy plaintext OTP values without deleting user/account data.
  await Otp.updateMany({ otp: { $exists: true } }, { $unset: { otp: 1 }, $set: { used: true } });

  httpServer.once("error", (error) => {
    console.error("HTTP server failed to listen:", error.code || error.name);
    process.exitCode = 1;
  });
  httpServer.listen(PORT, () => {
    console.log(`server running on port ${PORT}`);
    console.log("MongoDB connected and required indexes are ready");
    logRazorpayStartupStatus();
  });
};

startBackend().catch((error) => {
  // Never print a Mongo connection string or other credential-bearing URI.
  console.error("Backend startup failed:", error.name || "DatabaseError", error.code || "");
  process.exitCode = 1;
});
