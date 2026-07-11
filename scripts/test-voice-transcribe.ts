import { readFileSync } from "fs";
import { resolve } from "path";
import "dotenv/config";
import { isVoiceNotesEnabled } from "../src/config/env.js";
import { transcribeVoiceNote } from "../src/services/speech.js";

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Usage: npm run test:voice -- <path-to-audio.ogg>");
    console.error("Example: npm run test:voice -- samples/voice-menu.ogg");
    process.exit(1);
  }

  const filePath = resolve(fileArg);
  const audio = readFileSync(filePath);
  const mimeType = filePath.endsWith(".wav")
    ? "audio/wav"
    : filePath.endsWith(".mp3")
      ? "audio/mpeg"
      : "audio/ogg";

  console.log("Voice notes enabled:", isVoiceNotesEnabled());
  console.log("File:", filePath, `(${audio.length} bytes, ${mimeType})`);

  const result = await transcribeVoiceNote(audio, { mimeType, language: "en" });
  if (!result) {
    console.error("Transcription failed — check GEMINI_API_KEY or OPENAI_API_KEY");
    process.exit(1);
  }

  console.log("\nProvider:", result.provider);
  console.log("Confidence:", result.confidence ?? "n/a");
  console.log("Text:", result.text || "(empty)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
