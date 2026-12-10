import express from "express";
import { getallvideo, uploadvideo } from "../controllers/video.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import upload from "../filehelper/filehelper.js";

const routes = express.Router();

routes.post("/upload", authenticate, rateLimit({ windowMs: 60 * 60 * 1000, max: 5 }), upload.single("file"), uploadvideo);
routes.get("/getall", rateLimit({ windowMs: 60 * 1000, max: 60 }), getallvideo);
export default routes;
