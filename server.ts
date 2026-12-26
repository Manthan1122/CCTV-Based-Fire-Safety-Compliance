import "dotenv/config";
import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "20mb" }));

// Lazy init for Gemini AI Client
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Health endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "FireSafe-AI Engine" });
});

// AI Thermal & Visual Hazard Analysis Endpoint
app.post("/api/gemini/analyze-fire-hazard", async (req, res) => {
  try {
    const { imageBase64, mimeType, zoneName, notes } = req.body;

    const ai = getGeminiClient();

    const systemInstruction = `You are FireSafe-AI, an expert AI Fire Inspector, Thermal Analyst, and NFPA Compliance Specialist.
Analyze the provided visual/thermal footage or facility scene details for fire hazards.
Provide structured JSON with the following schema:
{
  "riskScore": number (0 to 100),
  "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE",
  "hazardSummary": string (2-3 concise sentences),
  "detectedHazards": Array<{ "category": string, "description": string, "location": string, "severity": string }>,
  "thermalAnomalies": Array<{ "location": string, "estimatedTemp": string, "risk": string }>,
  "complianceFlags": Array<{ "code": string, "issue": string, "recommendation": string }>,
  "immediateActions": Array<string>,
  "evacuationAdvice": string
}`;

    let contents: any;

    if (imageBase64 && mimeType) {
      contents = {
        parts: [
          {
            inlineData: {
              data: imageBase64.replace(/^data:(image|video)\/\w+;base64,/, ""),
              mimeType: mimeType || "image/jpeg",
            },
          },
          {
            text: `Inspect this zone footage or video recording frame for Zone: "${zoneName || "Main Facility Sector"}". Additional context/notes: "${notes || "Routine CCTV / Video hazard inspection"}". Scan for active flames, thermal radiation, smoke propagation vectors, electrical arcs/sparking, hazardous gas buildup, blocked emergency exit doors, or safety violations.`,
          },
        ],
      };
    } else {
      contents = `Inspect the following described facility conditions for fire safety hazards. Zone: "${zoneName || "General Area"}". Conditions/Notes: "${notes || "Heavy electrical load on server racks with obstructed sprinkler clearance"}".`;
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      },
    });

    const resultText = response.text || "{}";
    const parsedData = JSON.parse(resultText);

    return res.json({ success: true, analysis: parsedData });
  } catch (error: any) {
    console.error("Error in Fire Hazard Analysis:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Failed to analyze fire hazard scene",
    });
  }
});

// Fire Safety AI Assistant Chat Endpoint
app.post("/api/gemini/chat", async (req, res) => {
  try {
    const { message, history } = req.body;

    const ai = getGeminiClient();

    const systemInstruction = `You are FireSafe AI Assistant, an authoritative expert on fire safety engineering, NFPA codes, OSHA standards, industrial hazard mitigation, fire extinguisher operation (PASS method), building evacuation SOPs, and emergency response.
Keep your answers clear, actionable, structured, and easy to read with bullet points where appropriate. Always prioritize life safety in emergency situations.`;

    const chat = ai.chats.create({
      model: "gemini-3.6-flash",
      config: {
        systemInstruction,
      },
    });

    // Send history if provided
    if (Array.isArray(history) && history.length > 0) {
      for (const item of history) {
        if (item.user) {
          await chat.sendMessage({ message: item.user });
        }
      }
    }

    const response = await chat.sendMessage({ message: message || "Hello" });

    return res.json({ success: true, text: response.text });
  } catch (error: any) {
    console.error("Error in FireSafe Chat:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Failed to communicate with AI Safety Assistant",
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FireSafe-AI Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
