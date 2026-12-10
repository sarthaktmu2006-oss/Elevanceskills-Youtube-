import video from "../Modals/video.js";
import like from "../Modals/like.js";
import mongoose from "mongoose";

export const handlelike = async (req, res) => {
  const userId = req.authUser._id;
  const { videoId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video id" });
  try {
    if (!await video.exists({ _id: videoId })) return res.status(404).json({ message: "Video not found" });
    const exisitinglike = await like.findOne({
      viewer: userId,
      videoid: videoId,
    });
    if (exisitinglike) {
      await like.findByIdAndDelete(exisitinglike._id);
      await video.findByIdAndUpdate(videoId, { $inc: { Like: -1 } });
      return res.status(200).json({ liked: false });
    } else {
      await like.create({ viewer: userId, videoid: videoId });
      await video.findByIdAndUpdate(videoId, { $inc: { Like: 1 } });
      return res.status(200).json({ liked: true });
    }
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getallLikedVideo = async (req, res) => {
  const userId = req.authUser._id;
  try {
    const likevideo = await like
      .find({ viewer: userId })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();
    return res.status(200).json(likevideo);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};
