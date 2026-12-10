import comment from "../Modals/comment.js";
import mongoose from "mongoose";
import { validateCommentText } from "../utils/commentValidation.js";
import { translateText } from "../services/translation.js";
import { resolveIpLocationForIp } from "../services/ipGeolocation.js";

export const postcomment = async (req, res) => {
  const { videoid, commentbody } = req.body || {};
  const authUser = req.authUser;

  if (typeof commentbody !== "string" || commentbody.length > 2000) {
    return res.status(400).json({ message: "Comment must contain 1 to 2000 characters" });
  }
  const validationError = validateCommentText(commentbody);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  if (!videoid || !mongoose.Types.ObjectId.isValid(videoid)) {
    return res.status(400).json({ message: "Valid videoid is required" });
  }

  let location;
  try {
    location = await resolveIpLocationForIp(req.ip);
  } catch (error) {
    console.warn("Comment city lookup unavailable:", error.name || "provider error");
    return res.status(503).json({ message: "City detection is unavailable; please try again later" });
  }
  if (!location.city) return res.status(503).json({ message: "City detection is unavailable for this connection" });

  try {
    const savedComment = await comment.create({
      videoid,
      userid: authUser._id,
      commentbody: commentbody.trim(),
      usercommented: authUser.name || authUser.email,
      city: location.city,
    });
    return res.status(201).json({ comment: savedComment });
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getallcomment = async (req, res) => {
  const { videoid } = req.params;
  if (!mongoose.Types.ObjectId.isValid(videoid)) return res.status(400).json({ message: "Invalid video id" });
  try {
    const commentvideo = await comment.find({ videoid }).sort({ createdAt: -1 }).limit(200);
    return res.status(200).json(commentvideo);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const deletecomment = async (req, res) => {
  const { id: _id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "comment unavailable" });
  }

  try {
    const commentDoc = await comment.findById(_id);
    if (!commentDoc) {
      return res.status(404).json({ message: "Comment not found" });
    }

    if (commentDoc.userid.toString() !== req.authUser._id.toString()) {
      return res.status(403).json({ message: "Not authorized to delete this comment" });
    }

    await comment.findByIdAndDelete(_id);
    return res.status(200).json({ comment: true });
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const editcomment = async (req, res) => {
  const { id: _id } = req.params;
  const { commentbody } = req.body || {};

  if (typeof commentbody !== "string" || commentbody.length > 2000) {
    return res.status(400).json({ message: "Comment must contain 1 to 2000 characters" });
  }
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "comment unavailable" });
  }

  const validationError = validateCommentText(commentbody);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  try {
    const commentDoc = await comment.findById(_id);
    if (!commentDoc) {
      return res.status(404).json({ message: "Comment not found" });
    }

    if (commentDoc.userid.toString() !== req.authUser._id.toString()) {
      return res.status(403).json({ message: "Not authorized to edit this comment" });
    }

    const updatedComment = await comment.findByIdAndUpdate(
      _id,
      { $set: { commentbody: commentbody.trim() } },
      { new: true }
    );
    return res.status(200).json(updatedComment);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const translateComment = async (req, res) => {
  const { text, targetLanguage } = req.body || {};

  if (typeof text !== "string" || text.length < 1 || text.length > 3000 || typeof targetLanguage !== "string" || !/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(targetLanguage)) {
    return res.status(400).json({ message: "text (up to 3000 characters) and a valid targetLanguage are required" });
  }

  try {
    const translation = await translateText(text, targetLanguage);

    return res.status(200).json({
      translatedText: translation.translatedText,
      detectedLanguage: translation.detectedLanguage,
    });
  } catch (error) {
    console.error("Translation error:", error);
    return res.status(500).json({ message: "Translation failed" });
  }
};

export const likeComment = async (req, res) => {
  const { commentId } = req.params;
  const userId = req.authUser._id.toString();

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({ message: "Invalid comment id" });
  }

  try {
    const commentDoc = await comment.findById(commentId);
    if (!commentDoc) {
      return res.status(404).json({ message: "Comment not found" });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const alreadyLiked = commentDoc.likedBy.some((id) =>
      id.equals(userObjectId)
    );

    if (alreadyLiked) {
      commentDoc.likedBy = commentDoc.likedBy.filter(
        (id) => !id.equals(userObjectId)
      );
      commentDoc.likes = Math.max(0, commentDoc.likes - 1);
    } else {
      const hadDislike = commentDoc.dislikedBy.some((id) =>
        id.equals(userObjectId)
      );
      if (hadDislike) {
        commentDoc.dislikedBy = commentDoc.dislikedBy.filter(
          (id) => !id.equals(userObjectId)
        );
        commentDoc.dislikes = Math.max(0, commentDoc.dislikes - 1);
      }
      commentDoc.likedBy.push(userObjectId);
      commentDoc.likes += 1;
    }

    await commentDoc.save();

    return res.status(200).json({
      likes: commentDoc.likes,
      dislikes: commentDoc.dislikes,
      liked: !alreadyLiked,
      likedBy: commentDoc.likedBy,
      dislikedBy: commentDoc.dislikedBy,
    });
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const dislikeComment = async (req, res) => {
  const { commentId } = req.params;
  const userId = req.authUser._id.toString();

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({ message: "Invalid comment id" });
  }

  try {
    const commentDoc = await comment.findById(commentId);
    if (!commentDoc) {
      return res.status(404).json({ message: "Comment not found" });
    }

    // Auto-removal at 2 dislikes must come from OTHER users, so the author
    // cannot dislike (and thereby help remove) their own comment.
    if (commentDoc.userid && commentDoc.userid.toString() === userId) {
      return res
        .status(403)
        .json({ message: "You cannot dislike your own comment" });
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const alreadyDisliked = commentDoc.dislikedBy.some((id) =>
      id.equals(userObjectId)
    );

    if (alreadyDisliked) {
      commentDoc.dislikedBy = commentDoc.dislikedBy.filter(
        (id) => !id.equals(userObjectId)
      );
      commentDoc.dislikes = Math.max(0, commentDoc.dislikes - 1);
    } else {
      const hadLike = commentDoc.likedBy.some((id) => id.equals(userObjectId));
      if (hadLike) {
        commentDoc.likedBy = commentDoc.likedBy.filter(
          (id) => !id.equals(userObjectId)
        );
        commentDoc.likes = Math.max(0, commentDoc.likes - 1);
      }
      commentDoc.dislikedBy.push(userObjectId);
      commentDoc.dislikes += 1;
    }

    await commentDoc.save();

    if (commentDoc.dislikes >= 2) {
      await comment.findByIdAndDelete(commentId);
      return res.status(200).json({
        deleted: true,
        likes: commentDoc.likes,
        dislikes: commentDoc.dislikes,
        disliked: !alreadyDisliked,
      });
    }

    return res.status(200).json({
      deleted: false,
      likes: commentDoc.likes,
      dislikes: commentDoc.dislikes,
      disliked: !alreadyDisliked,
      likedBy: commentDoc.likedBy,
      dislikedBy: commentDoc.dislikedBy,
    });
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};
