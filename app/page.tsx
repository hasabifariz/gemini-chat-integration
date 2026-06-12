// app/page.tsx
"use client";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import {
  subscribeSession,
  getSessionSnapshot,
  getServerSessionSnapshot,
  resetSession,
} from "@/lib/session";

interface Message {
  id?: string;
  sender: "user" | "ai";
  message_text: string;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // Sinkronisasi awal browser untuk membaca LocalStorage & Menghindari Hydration Error.
  // useSyncExternalStore membaca session id tanpa setState di dalam effect, dan snapshot
  // server (null) mencegah hydration mismatch.
  const sessionId = useSyncExternalStore(
    subscribeSession,
    getSessionSnapshot,
    getServerSessionSnapshot
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 2. Mengambil riwayat obrolan dari database berdasarkan Session ID yang aktif
  useEffect(() => {
    if (!sessionId) return;

    const fetchChatHistory = async () => {
      const { data, error } = await supabase
        .from("chat_messages")
        .select("*")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true });

      if (data && !error) {
        setMessages(data);
      }
    };
    
    fetchChatHistory();
  }, [sessionId]);

  // 3. Efek otomatis scroll layar ke bawah saat ada pesan masuk/keluar
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // 4. Fungsi penanganan kirim pesan
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading || !sessionId) return;

    const userText = input;
    setInput("");

    // Optimistic Update: Tampilkan teks di layar secara instan sebelum server menjawab
    setMessages((prev) => [...prev, { sender: "user", message_text: userText }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          prompt: userText, 
          sessionId: sessionId,
          history: messages 
        }),
      });
      
      const data = await res.json();
      if (data.text) {
        setMessages((prev) => [...prev, { sender: "ai", message_text: data.text }]);
      } else {
        setMessages((prev) => [...prev, { sender: "ai", message_text: data.error || "Gagal memproses pesan." }]);
      }
    } catch (err) {
      console.error("Gagal terhubung ke API:", err);
      setMessages((prev) => [...prev, { sender: "ai", message_text: "Terjadi kesalahan jaringan." }]);
    } finally {
      setLoading(false);
    }
  };

  // 5. Fungsi untuk mereset obrolan dan membuat sesi baru
  const handleNewChat = () => {
    resetSession();
    setMessages([]);
  };

  return (
    <div className="flex h-screen bg-[#0d0e10] text-zinc-200 font-sans antialiased overflow-hidden">

      {/* SIDEBAR */}
      <aside className="w-56 bg-[#161719] hidden md:flex flex-col p-3 justify-between border-r border-zinc-800/70">
        <div className="space-y-3">
          <div className="flex items-center gap-2 px-1 pt-1 pb-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-sm shadow-md shadow-indigo-500/20">
              G
            </div>
            <span className="text-sm font-semibold text-white tracking-tight">Gemini Chat</span>
          </div>

          <button
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium transition-colors text-white shadow-sm shadow-indigo-500/20"
          >
            <span className="text-base leading-none">+</span> Percakapan Baru
          </button>

          <div className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider px-1 pt-1">
            Sesi Aktif
          </div>
          <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-zinc-400 bg-zinc-800/40 rounded-lg border border-zinc-800">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate font-mono">{sessionId ? sessionId.slice(0, 8) : "········"}</span>
          </div>
        </div>

        <div className="text-[10px] text-zinc-600 text-center leading-relaxed">
          Powered by Gemini 2.5<br />& Supabase
        </div>
      </aside>

      {/* CHAT MAIN AREA */}
      <main className="flex-1 flex flex-col h-full bg-[#0d0e10] min-w-0">

        {/* Header */}
        <header className="h-12 border-b border-zinc-800/70 flex items-center justify-between px-4 bg-[#0d0e10]/80 backdrop-blur-md sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="font-medium text-sm text-zinc-300">Gemini AI Engine</span>
          </div>
          <button
            onClick={handleNewChat}
            className="md:hidden text-xs bg-zinc-800 hover:bg-zinc-700 px-2.5 py-1 rounded-md text-white"
          >
            Reset
          </button>
        </header>

        {/* Chat History List */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-4 py-5 space-y-4 max-w-2xl w-full mx-auto">
            {messages.length === 0 ? (
              <div className="h-[60vh] flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-indigo-500/25">
                  G
                </div>
                <h2 className="text-lg font-semibold text-white">Ada yang bisa saya bantu?</h2>
                <p className="text-xs text-zinc-500 max-w-xs leading-relaxed">
                  Tanyakan apa saja. Riwayat chat tersimpan otomatis ke database Supabase Anda.
                </p>
              </div>
            ) : (
              messages.map((msg, index) => (
                <div
                  key={index}
                  className={`flex gap-2.5 animate-msg-in ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.sender === "ai" && (
                    <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm">
                      AI
                    </div>
                  )}

                  <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    msg.sender === "user"
                      ? "bg-indigo-600 text-white rounded-br-sm"
                      : "bg-[#1a1b1e] border border-zinc-800 text-zinc-200 rounded-bl-sm"
                  }`}>
                    <p className="whitespace-pre-line break-words">{msg.message_text}</p>
                  </div>
                </div>
              ))
            )}

            {/* Animating Loading Dots Bubble */}
            {loading && (
              <div className="flex gap-2.5 justify-start animate-msg-in">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                  AI
                </div>
                <div className="bg-[#1a1b1e] border border-zinc-800 rounded-2xl rounded-bl-sm px-3.5 py-3 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Bar Footer */}
        <footer className="px-4 pb-3 pt-2 bg-gradient-to-t from-[#0d0e10] via-[#0d0e10] to-transparent">
          <form onSubmit={handleSendMessage} className="max-w-2xl mx-auto relative flex items-center">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ketik pesan di sini..."
              disabled={loading}
              className="w-full bg-[#1a1b1e] text-zinc-100 placeholder-zinc-500 border border-zinc-800 focus:border-indigo-500/50 rounded-xl pl-4 pr-12 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500/40 transition-colors shadow-lg"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="absolute right-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
              aria-label="Kirim"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a1 1 0 00-1.39 1.18L4.3 11.5l9.7.5-9.7.5-2.29 6.72a1 1 0 001.39 1.18z" />
              </svg>
            </button>
          </form>
          <div className="text-[10px] text-zinc-600 text-center mt-1.5">
            Gemini dapat membuat kesalahan. Periksa kembali informasi penting.
          </div>
        </footer>

      </main>
    </div>
  );
}