"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  AlertCircle,
  Bot,
  Lightbulb,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { deleteAiConversationAction } from "@/features/ai/actions/ai.actions";
import type { AiProviderConfigStatus } from "@/features/ai/providers/ai-provider";
import type { AiConversationRow, AiMessageRow } from "@/features/ai/services/ai.service";
import type { BusinessType } from "@/types/database";

const BASE_SUGGESTED_QUESTIONS = [
  "Berapa omzet bisnis saya bulan ini?",
  "Produk apa yang stoknya hampir habis?",
  "Berapa total pengeluaran bulan ini?",
  "Bagaimana performa cabang saya?",
  "Apa yang perlu saya perhatikan dari laporan bisnis?",
];

const VERTICAL_SUGGESTED_PROMPT: Record<BusinessType, string> = {
  food_beverage: "Apa menu paling laris dan ringkasan pesanan F&B bulan ini?",
  retail: "Apa produk & varian terlaris bulan ini?",
  grocery: "Bagaimana perputaran stok dan produk yang perlu segera direstock?",
  laundry: "Bagaimana ringkasan order laundry dan status pengerjaan bulan ini?",
  barbershop: "Bagaimana jumlah appointment dan performa layanan barbershop bulan ini?",
  salon: "Bagaimana jadwal appointment dan layanan salon paling populer?",
  automotive: "Bagaimana ringkasan service order bengkel dan kendaraan pelanggan?",
  wholesale: "Apa produk terlaris dan ringkasan penjualan grosir bulan ini?",
  other: "Apa produk paling laris dan transaksi terbaru saya?",
};

const MAX_LEN = 1500;

type AiChatWorkspaceProps = {
  businessName: string;
  businessType: BusinessType;
  branchName: string;
  roleName: string;
  conversations: AiConversationRow[];
  initialConversationId: string | null;
  initialMessages: AiMessageRow[];
  providerStatus: AiProviderConfigStatus;
};

export function AiChatWorkspace({
  businessName,
  businessType,
  branchName,
  roleName,
  conversations,
  initialConversationId,
  initialMessages,
  providerStatus,
}: AiChatWorkspaceProps) {
  const suggestedQuestions: string[] = [
    ...BASE_SUGGESTED_QUESTIONS.slice(0, 1),
    VERTICAL_SUGGESTED_PROMPT[businessType],
    ...BASE_SUGGESTED_QUESTIONS.slice(1),
  ];
  const router = useRouter();
  const [activeConvId, setActiveConvId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<AiMessageRow[]>(initialMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    setInput("");
    setLoading(true);

    msgSeqRef.current += 1;
    const optimisticUser: AiMessageRow = {
      id: `temp-${msgSeqRef.current}`,
      business_id: "",
      conversation_id: activeConvId ?? "",
      user_id: "",
      role: "user",
      content: trimmed,
      metadata: {},
      created_at: "",
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeConvId,
          message: trimmed,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        conversationId?: string;
        message?: AiMessageRow;
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memproses permintaan AI.");
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        return;
      }

      if (data.conversationId && data.conversationId !== activeConvId) {
        setActiveConvId(data.conversationId);
      }
      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
      router.refresh();
    } catch {
      setErrorMsg("Koneksi ke server AI gagal. Silakan coba lagi.");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
    } finally {
      setLoading(false);
    }
  }

  function handleNewConversation() {
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg(null);
    router.push("/dashboard/ai-assistant");
  }

  function handleDeleteConversation(convId: string) {
    if (!window.confirm("Hapus riwayat percakapan ini?")) return;
    startTransition(async () => {
      const res = await deleteAiConversationAction(convId);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
        router.push("/dashboard/ai-assistant");
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Sparkles className="size-6 text-[#1EC1CB]" />
            AI Business Assistant
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            {businessName} · Cabang {branchName} · Role {roleName} (Read-Only Data Intelligence)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              providerStatus.configured
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-200"
            }
          >
            {providerStatus.configured
              ? `LLM: ${providerStatus.provider} (${providerStatus.model})`
              : "Data Engine Mode (OPENAI_API_KEY belum diset)"}
          </Badge>
          <Button asChild variant="outline" size="sm" className="border-white/15 bg-white/[0.04] text-white">
            <Link href="/dashboard/ai-assistant/insights">
              <Lightbulb className="mr-1.5 size-4 text-[#1EC1CB]" />
              Business Insights
            </Link>
          </Button>
        </div>
      </div>

      {!providerStatus.configured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <strong>Konfigurasi Opsional LLM:</strong> `OPENAI_API_KEY` belum diisi di `.env.local` server. Anda tetap dapat bertanya dan menerima ringkasan faktual langsung dari database PostgreSQL NexaPOS tanpa angka buatan.
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Conversation History Sidebar */}
        <Card className="glass flex flex-col border-white/12 bg-white/[0.04] p-3 lg:col-span-3 lg:h-[620px]">
          <Button
            onClick={handleNewConversation}
            size="sm"
            className="mb-3 w-full bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
          >
            <MessageSquarePlus className="mr-2 size-4" />
            Percakapan Baru
          </Button>
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {conversations.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#A1A1B5]">Belum ada riwayat percakapan.</p>
            ) : (
              conversations.map((c) => {
                const isActive = c.id === activeConvId;
                return (
                  <div
                    key={c.id}
                    className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                      isActive
                        ? "border-[#1EC1CB]/40 bg-[#1EC1CB]/12 text-white"
                        : "border-transparent bg-white/[0.02] text-[#A1A1B5] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <Link
                      href={`/dashboard/ai-assistant?c=${c.id}`}
                      className="min-w-0 flex-1 truncate font-medium"
                    >
                      {c.title}
                    </Link>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteConversation(c.id)}
                      className="opacity-60 hover:text-rose-400 hover:opacity-100"
                      title="Hapus percakapan"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-3 flex items-center gap-1.5 border-t border-white/10 pt-2.5 text-[11px] text-[#A1A1B5]">
            <ShieldCheck className="size-3.5 text-emerald-400" />
            Terisolasi RLS per bisnis &amp; pengguna
          </div>
        </Card>

        {/* Main Chat Area */}
        <Card className="glass flex flex-col border-white/12 bg-white/[0.04] lg:col-span-9 lg:h-[620px]">
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <div className="grid size-14 place-items-center rounded-2xl border border-[#1EC1CB]/35 bg-[#1EC1CB]/12 text-[#1EC1CB]">
                  <Bot className="size-7" />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-white">
                  Tanyakan Kondisi Bisnis Anda
                </h2>
                <p className="mt-1 max-w-md text-xs text-[#A1A1B5]">
                  Semua jawaban diambil secara read-only dari database aktual NexaPOS sesuai hak akses Anda.
                </p>

                <div className="mt-6 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                  {suggestedQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs text-white/90 transition hover:border-[#1EC1CB]/45 hover:bg-[#1EC1CB]/10"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === "user";
                const meta = (m.metadata && typeof m.metadata === "object" && !Array.isArray(m.metadata)
                  ? m.metadata
                  : {}) as Record<string, unknown>;
                const period = meta.period as { from?: string; to?: string } | undefined;

                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-[#1EC1CB]/35 bg-[#1EC1CB]/15 text-[#1EC1CB]">
                        <Bot className="size-4" />
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap sm:text-sm ${
                        isUser
                          ? "bg-[#1EC1CB] text-[#1C1C28] font-medium"
                          : "border border-white/12 bg-[#252535]/90 text-white"
                      }`}
                    >
                      {m.content}
                      {!isUser && period?.from && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[10px] text-[#A1A1B5]">
                          <span>Periode: {period.from} s/d {period.to}</span>
                          {typeof meta.provider === "string" && <span>· {meta.provider}</span>}
                        </div>
                      )}
                    </div>
                    {isUser && (
                      <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/10 text-white">
                        <User className="size-4" />
                      </span>
                    )}
                  </div>
                );
              })
            )}

            {loading && (
              <div className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-xl border border-[#1EC1CB]/35 bg-[#1EC1CB]/15 text-[#1EC1CB]">
                  <Bot className="size-4 animate-pulse" />
                </span>
                <div className="rounded-2xl border border-white/12 bg-[#252535]/90 px-4 py-2.5 text-xs text-[#A1A1B5]">
                  Menganalisis data aktual bisnis Anda...
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {errorMsg && (
            <div className="mx-4 mb-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="border-t border-white/10 p-3 sm:p-4"
          >
            <div className="flex items-center gap-2">
              <Input
                value={input}
                maxLength={MAX_LEN}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tanyakan omzet, produk terlaris, stok, pengeluaran, atau performa cabang..."
                className="border-white/15 bg-white/[0.05] text-sm text-white placeholder:text-[#A1A1B5]"
              />
              <Button
                type="submit"
                disabled={loading || !input.trim()}
                className="bg-[#1EC1CB] px-4 text-[#1C1C28] hover:bg-[#1EC1CB]/90"
              >
                <Send className="size-4" />
              </Button>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#A1A1B5]">
              <span>Read-Only · Tanpa SQL bebas · Tervalidasi RBAC</span>
              <span>
                {input.length}/{MAX_LEN}
              </span>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
