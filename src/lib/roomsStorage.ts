import { uploadAudioToCloudinary, uploadToCloudinary } from "./cloudinary";
import { validateRoomMediaFile } from "./roomsPure";

export interface UploadedChatMedia {
  url: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Validates and uploads a chat room image (room avatar, photo attachment, or custom background).
 * Compresses via existing Cloudinary helper and never writes binary data to Firestore.
 */
export async function uploadChatImage(file: File): Promise<UploadedChatMedia> {
  const check = validateRoomMediaFile(
    { type: file.type, size: file.size },
    "image"
  );
  if (!check.valid) {
    throw new Error(check.error || "Invalid image file.");
  }
  const url = await uploadToCloudinary(file);
  return {
    url,
    mimeType: file.type,
    sizeBytes: file.size,
  };
}

/**
 * Validates and uploads a recorded voice message clip using existing Cloudinary audio upload.
 */
export async function uploadChatVoiceClip(
  blob: Blob,
  mimeType = "audio/webm"
): Promise<UploadedChatMedia> {
  const cleanType = mimeType.split(";")[0].trim() || "audio/webm";
  const check = validateRoomMediaFile(
    { type: cleanType, size: blob.size },
    "voice"
  );
  if (!check.valid) {
    throw new Error(check.error || "Invalid audio recording.");
  }

  const ext = cleanType.includes("mp4")
    ? "m4a"
    : cleanType.includes("ogg")
    ? "ogg"
    : cleanType.includes("mpeg")
    ? "mp3"
    : "webm";

  const file = new File([blob], `voice-${Date.now()}.${ext}`, {
    type: cleanType,
  });
  const url = await uploadAudioToCloudinary(file);
  return {
    url,
    mimeType: cleanType,
    sizeBytes: blob.size,
  };
}
