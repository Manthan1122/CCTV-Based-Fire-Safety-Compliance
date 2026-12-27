import React, { useState, useRef, useEffect } from "react";
import { Bot, Send, User, Sparkles, Loader2, BookOpen, AlertTriangle } from "lucide-react";
import { ChatMessage } from "../types";
import { apiUrl } from "../config/api";

export const AIChatbot: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg-1",
      sender: "ai",
      text: "Hello! I am FireSafe AI, your authoritative assistant for Fire Safety Protocols, NFPA Codes, OSHA compliance, Extinguisher PASS operation, and Evacuation SOPs. How can I assist you today?",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    "How do I operate a fire extinguisher using the PASS method?",
    "What are NFPA 72 requirements for smoke detector clearance?",
    "First aid steps for severe electrical burn injuries?",
    "How to handle a lithium-ion battery fire in a server room?",
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (promptToSend?: string) => {
    const text = promptToSend || inputText;
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!promptToSend) setInputText("");
    setIsLoading(true);

    const controller = new AbortController();
    const requestTimer = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const history = messages.slice(-12).map((m) => ({
        sender: m.sender,
        text: m.text,
      }));

      const response = await fetch(apiUrl("/api/gemini/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ message: text, history }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success || !data?.text) {
        throw new Error(
          data?.error || `AI assistant request failed (HTTP ${response.status}).`
        );
      }

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        sender: "ai",
        text: data.text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (error: any) {
      console.error("Chat error:", error);
      let friendly =
        "Unable to reach the FireSafe AI backend. Ensure the server is running and try again.";
      if (error?.name === "AbortError") {
        friendly = "The request timed out while waiting for the AI assistant. Please try again.";
      } else if (error instanceof TypeError && /fetch|network/i.test(error.message || "")) {
        friendly =
          "Could not connect to the FireSafe AI backend server. Make sure the server is running on http://localhost:3000.";
      } else if (error?.message) {
        friendly = error.message;
      }

      const errorMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        sender: "ai",
        text: friendly,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      window.clearTimeout(requestTimer);
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="bg-[#0e1117] border border-slate-800 rounded p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Bot className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-bold text-white tracking-wide font-sans">
              Ignis AI Fire Safety Assistant
            </h2>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm bg-red-950/80 text-red-400 border border-red-500/40 uppercase">
              NFPA KNOWLEDGE ENGINE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Instant AI guidance on fire codes, hazard containment, extinguisher classes, and life safety protocols.
          </p>
        </div>
      </div>

      {/* Quick Prompts Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none font-mono">
        <span className="text-xs text-slate-500 flex items-center gap-1 font-semibold whitespace-nowrap uppercase">
          <BookOpen className="w-3.5 h-3.5 text-red-400" /> Quick Queries:
        </span>
        {quickPrompts.map((prompt, idx) => (
          <button
            key={idx}
            onClick={() => handleSendMessage(prompt)}
            disabled={isLoading}
            className="px-3 py-1.5 bg-[#0e1117] hover:bg-[#11141b] border border-slate-800 text-slate-300 rounded text-xs font-medium whitespace-nowrap transition active:scale-95 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Window */}
      <div className="bg-[#0e1117] border border-slate-800 rounded shadow-xl flex flex-col h-[520px]">
        {/* Messages List */}
        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <div
                className={`w-8 h-8 rounded flex items-center justify-center flex-shrink-0 font-mono ${
                  msg.sender === "user"
                    ? "bg-red-600 text-white"
                    : "bg-[#11141b] border border-slate-800 text-red-400"
                }`}
              >
                {msg.sender === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[80%] rounded p-3.5 text-xs shadow-md ${
                  msg.sender === "user"
                    ? "bg-red-600 text-white rounded-tr-none font-medium"
                    : "bg-[#11141b] border border-slate-800 text-slate-200 rounded-tl-none leading-relaxed"
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>
                <span
                  className={`text-[9px] mt-1.5 block text-right font-mono ${
                    msg.sender === "user" ? "text-red-200" : "text-slate-500"
                  }`}
                >
                  {msg.timestamp}
                </span>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center space-x-2 text-xs text-slate-400 p-2 bg-[#11141b] rounded w-fit border border-slate-800 font-mono">
              <Loader2 className="w-4 h-4 text-red-400 animate-spin" />
              <span>Ignis AI engine is processing...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-slate-800 bg-[#0c0e12] rounded-b">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask anything about fire safety, NFPA standards, or emergency procedures..."
              disabled={isLoading}
              className="flex-1 bg-[#11141b] border border-slate-800 rounded px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500 transition font-mono"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold uppercase tracking-wider shadow-md flex items-center space-x-1 transition disabled:opacity-50 active:scale-95"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
