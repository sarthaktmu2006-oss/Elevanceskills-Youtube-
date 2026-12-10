import watchlater from "../Modals/watchlater.js";
import mongoose from "mongoose";
import video from "../Modals/video.js";

export const handlewatchlater = async (req, res) => {
  const userId = req.authUser._id;
  const { videoId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video id" });
  try {
    if (!await video.exists({ _id: videoId })) return res.status(404).json({ message: "Video not found" });
    const exisitingwatchlater = await watchlater.findOne({
      viewer: userId,
      videoid: videoId,
    });
    if (exisitingwatchlater) {
      await watchlater.findByIdAndDelete(exisitingwatchlater._id);
      return res.status(200).json({ watchlater: false });
    } else {
      await watchlater.create({ viewer: userId, videoid: videoId });
      return res.status(200).json({ watchlater: true });
    }
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getallwatchlater = async (req, res) => {
  const userId = req.authUser._id;
  try {
    const watchlatervideo = await watchlater
      .find({ viewer: userId })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .exec();
    return res.status(200).json(watchlatervideo);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};
