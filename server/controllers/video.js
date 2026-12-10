import fs from "fs/promises";
import path from "path";
import video from "../Modals/video.js";
import { processUpload } from "../services/media.js";

export const uploadvideo = async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "A video file is required" });
  const videotitle = String(req.body?.videotitle || "").trim();
  if (!videotitle || videotitle.length > 180) {
    await fs.rm(req.file.path, { force: true }).catch(() => {});
    return res.status(400).json({ message: "Video title must contain 1 to 180 characters" });
  }

  try {
    const { filepath } = await processUpload(req.file.path);
    const relativeFilepath = path.relative(process.cwd(), filepath);
    if (relativeFilepath.startsWith("..") || path.isAbsolute(relativeFilepath)) {
      throw new Error("Processed media path escaped the upload directory");
    }
    const file = new video({
      videotitle,
      filename: path.basename(req.file.originalname || req.file.filename).slice(0, 255),
      filepath: relativeFilepath,
      filetype: req.file.mimetype,
      filesize: String(req.file.size),
      videochanel: String(req.authUser.channelname || req.authUser.name || "My channel").slice(0, 120),
      uploader: req.authUser._id.toString(),
    });
    await file.save();
    return res.status(201).json({ message: "Video uploaded successfully", videoId: file._id });
  } catch (error) {
    await fs.rm(req.file.path, { force: true }).catch(() => {});
    console.error("Video upload failed:", error.message);
    return res.status(500).json({ message: "Video upload could not be completed" });
  }
};

export const getallvideo = async (_req, res) => {
  try {
    const files = await video.find().limit(200).sort({ createdAt: -1 });
    return res.status(200).send(files);
  } catch (error) {
    console.error("Video list failure:", error.message);
    return res.status(500).json({ message: "Videos could not be loaded" });
  }
};
