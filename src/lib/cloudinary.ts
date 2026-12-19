import imageCompression from "browser-image-compression";

const CLOUDINARY_UPLOAD_URL = "https://api.cloudinary.com/v1_1/dnjg95fe7/image/upload";
const CLOUDINARY_UPLOAD_PRESET = "twoframes_upload";

const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB pre-compression limit
const MAX_AUDIO_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB audio limit

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
]);

async function hasValidImageSignature(file: File): Promise<boolean> {
  try {
    const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (buf.length < 4) return false;
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
    // PNG: 89 50 4E 47
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
    // GIF: 47 49 46 38
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
    // WebP: RIFF....WEBP
    if (
      buf.length >= 12 &&
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Validates file MIME, size, and magic-byte signature, compresses to max 0.3MB/1200px,
 * and uploads it to Cloudinary. Returns the secure_url of the uploaded image.
 */
export async function uploadToCloudinary(file: File, signal?: AbortSignal): Promise<string> {
  const mime = (file?.type || "").split(";")[0].trim().toLowerCase();
  if (!file || !ALLOWED_IMAGE_TYPES.has(mime)) {
    throw new Error("Only JPG, PNG, WebP, or GIF image files are allowed.");
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Image file must be between 1 byte and 10 MB.");
  }
  const validSig = await hasValidImageSignature(file);
  if (!validSig) {
    throw new Error("File contents do not match a valid image format.");
  }

  // Compress image to 0.3MB limit before upload
  const options = {
    maxSizeMB: 0.3,
    maxWidthOrHeight: 1200,
    useWebWorker: true,
  };

  let compressedFile: File = file;
  try {
    compressedFile = await imageCompression(file, options);
  } catch (error) {
    console.warn("Compression failed; using original image:", error);
  }

  const formData = new FormData();
  formData.append("file", compressedFile);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  try {
    const response = await fetch(CLOUDINARY_UPLOAD_URL, {
      method: "POST",
      body: formData,
      signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData?.error?.message || "Cloudinary API returned an error status.");
    }

    const data = await response.json();
    if (!data.secure_url) {
      throw new Error("Cloudinary response did not contain secure_url.");
    }

    return data.secure_url;
  } catch (error) {
    console.error("Cloudinary upload failure:", error);
    throw error instanceof Error ? error : new Error("Network error occurred during upload.");
  }
}

/**
 * Uploads an audio file (voice memory or custom track) to Cloudinary.
 * Returns the secure_url of the uploaded audio.
 */
export async function uploadAudioToCloudinary(file: File): Promise<string> {
  const mime = (file?.type || "").split(";")[0].trim().toLowerCase();
  if (!file || (!ALLOWED_AUDIO_TYPES.has(mime) && !mime.startsWith("audio/"))) {
    throw new Error("Invalid audio file provided.");
  }
  if (file.size <= 0 || file.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error("Audio file must be between 1 byte and 8 MB.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

  try {
    // Cloudinary manages audio files under the 'video' resource type
    const audioUploadUrl = CLOUDINARY_UPLOAD_URL.replace("/image/upload", "/video/upload");
    const response = await fetch(audioUploadUrl, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData?.error?.message || "Cloudinary API returned an error status.");
    }

    const data = await response.json();
    if (!data.secure_url) {
      throw new Error("Cloudinary response did not contain secure_url.");
    }

    return data.secure_url;
  } catch (error) {
    console.error("Cloudinary audio upload failure:", error);
    throw error instanceof Error ? error : new Error("Network error occurred during upload.");
  }
}
