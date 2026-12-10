import multer from "multer";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

const uploadDirectory = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDirectory, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDirectory),
  filename: (_req, file, cb) => {
    const ext = path.extname(path.basename(file.originalname || "")).slice(0, 12).replace(/[^.a-zA-Z0-9]/g, "");
    cb(null, `${randomUUID()}${ext}`);
  },
});
const filefilter = (_req, file, cb) => {
  if (file.mimetype && file.mimetype.startsWith("video/")) cb(null, true);
  else cb(Object.assign(new Error("Only video files are accepted"), { status: 400 }));
};
const upload = multer({ storage, fileFilter: filefilter, limits: { fileSize: 500 * 1024 * 1024, files: 1 } });
export default upload;
