import mongoose from "mongoose";

const downloadSchema = mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    videoId: { type: mongoose.Schema.Types.ObjectId, ref: "videofiles", required: true },
    downloadedAt: { type: Date, default: Date.now },
    freeQuotaDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { timestamps: true }
);

downloadSchema.index({ userId: 1, downloadedAt: -1 });
downloadSchema.index(
  { userId: 1, freeQuotaDate: 1 },
  { unique: true, partialFilterExpression: { freeQuotaDate: { $type: "string" } } }
);

export default mongoose.model("download", downloadSchema);
