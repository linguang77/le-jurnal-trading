'use client';

import {
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useLocalRuntime,
  type ChatModelAdapter,
} from '@assistant-ui/react';
import { AssistantRuntimeProvider } from '@assistant-ui/core/react';
import { Bot, Send, User } from 'lucide-react';
import { Button } from '@/components/ui/primitives';

const adapter: ChatModelAdapter = {
  async run({ messages, abortSignal }) {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: messages.map((message) => ({
          role: message.role === 'assistant' ? 'assistant' : 'user',
          content: message.content
            .filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join('\n')
            .slice(0, 4000),
        })).filter((message) => message.content.length > 0),
      }),
      signal: abortSignal,
    });
    const data = (await response.json()) as { text?: string; error?: string };
    return {
      content: [{ type: 'text', text: data.text ?? data.error ?? 'Respons AI tidak tersedia.' }],
    };
  },
};

function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-3 flex justify-end gap-2">
      <div className="max-w-[85%] rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-[12px] leading-relaxed text-foreground">
        <MessagePrimitive.Parts />
      </div>
      <User className="mt-1 h-3.5 w-3.5 shrink-0 text-accent" />
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="mb-3 flex justify-start gap-2">
      <Bot className="mt-1 h-3.5 w-3.5 shrink-0 text-accent" />
      <div className="max-w-[85%] rounded-lg border border-border bg-secondary/50 px-3 py-2 text-[12px] leading-relaxed text-foreground">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

/** Chat UI built on the assistant-ui runtime and primitives. */
export function MarketAssistant() {
  const runtime = useLocalRuntime(adapter);

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Root className="flex h-[440px] flex-col rounded-xl border border-border bg-card/60">
        <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto p-3">
          <ThreadPrimitive.Empty>
            <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
              <Bot className="h-6 w-6 text-accent" />
              <p className="text-[12px] font-semibold">Tanya asisten pasar</p>
              <p className="max-w-sm text-[10px] text-muted">
                Asisten hanya menggunakan berita RSS dan hasil backtest LEAN yang tersedia di server. Bukan saran trading.
              </p>
            </div>
          </ThreadPrimitive.Empty>
          <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
        </ThreadPrimitive.Viewport>
        <ComposerPrimitive.Root className="flex items-center gap-2 border-t border-border p-2">
          <ComposerPrimitive.Input
            placeholder="Contoh: ringkas berita komoditas hari ini…"
            className="h-9 min-h-9 flex-1 resize-none rounded-lg border border-border bg-secondary/60 px-3 py-2 text-[12px] outline-none placeholder:text-muted focus:border-accent/50"
          />
          <ComposerPrimitive.Send asChild>
            <Button size="icon" aria-label="Kirim pesan">
              <Send className="h-4 w-4" />
            </Button>
          </ComposerPrimitive.Send>
        </ComposerPrimitive.Root>
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  );
}
