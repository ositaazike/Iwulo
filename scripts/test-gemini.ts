import "dotenv/config";
import { ConversationState } from "@prisma/client";
import { interpretMessage } from "../src/services/ai.js";

async function main() {
  const samples = [
    "Buy 5000 naira prepaid for IKEDC meter 04212345678",
    "Check my balance",
    "I need light for Ibadan",
  ];

  for (const text of samples) {
    console.log("\n--- Input:", text);
    const result = await interpretMessage(text, ConversationState.IDLE, {});
    console.log("Result:", JSON.stringify(result, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
