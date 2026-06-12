// app/api/chat/route.ts
import { GoogleGenAI } from "@google/genai";
import { supabase } from "@/lib/supabase";
import { NextResponse } from "next/server";

// Mendefinisikan struktur data pesan dari Supabase agar terhindar dari error ESLint 'any'
interface ChatMessage {
  id: string;
  session_id: string;
  sender: 'user' | 'ai';
  message_text: string;
  created_at: string;
}

export async function POST(req: Request) {
  try {
    const { prompt, sessionId, history } = await req.json();

    if (!prompt || !sessionId) {
      return NextResponse.json({ error: "Prompt dan Session ID wajib diisi" }, { status: 400 });
    }

    // 1. Daftarkan/Update Session ID ke tabel chat_sessions agar terhindar dari error Foreign Key RLS
    const { error: sessionError } = await supabase
      .from('chat_sessions')
      .upsert({ id: sessionId, title: prompt.slice(0, 30) + '...' }, { onConflict: 'id' });

    if (sessionError) {
      console.error("Gagal mendaftarkan sesi di Supabase:", sessionError);
      return NextResponse.json(
        { error: "Gagal membuat sesi chat", detail: sessionError.message, code: sessionError.code },
        { status: 500 }
      );
    }

    // 2. Simpan pesan USER ke Supabase
    await supabase.from('chat_messages').insert({
      session_id: sessionId,
      sender: 'user',
      message_text: prompt
    });

    // 3. Format riwayat chat lama untuk dikirim ke Gemini API
    const contents = history.map((m: ChatMessage) => ({
      role: m.sender === "user" ? "user" : "model", // Gemini membaca AI sebagai 'model'
      parts: [{ text: m.message_text }],
    }));
    
    // Tambahkan pesan paling baru dari user ke barisan akhir riwayat
    contents.push({ role: 'user', parts: [{ text: prompt }] });

    // 4. Inisialisasi SDK Baru @google/genai dan Panggil Gemini 2.5 Flash
    const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: contents,
    });

    const aiText = response.text || "Maaf, saya sedang tidak bisa merespon saat ini.";

    // 5. Simpan jawaban dari AI ke Supabase
    await supabase.from('chat_messages').insert({
      session_id: sessionId,
      sender: 'ai',
      message_text: aiText
    });

    return NextResponse.json({ text: aiText });
  } catch (error) {
    console.error("Error Sistem Global:", error);
    return NextResponse.json({ error: "Terjadi kesalahan internal pada server" }, { status: 500 });
  }
}