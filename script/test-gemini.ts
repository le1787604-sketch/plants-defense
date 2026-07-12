import { GoogleGenAI } from "@google/genai";
import * as fs from "fs";

const apiKey = process.env.GEMINI_API_KEY || "YOUR_KEY_HERE";
const genAI = new GoogleGenAI({ apiKey });

async function test() {
  try {
    const parts: any[] = [
      { text: "Bạn là ai? Trả về JSON: {\"name\": \"tên\"}" }
    ];

    const response = await genAI.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [{ role: "user", parts }],
    });

    console.log(response.text);
  } catch (e) {
    console.error("Error:", e);
  }
}

test();
