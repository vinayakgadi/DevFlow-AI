import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Send,
  Plus,
  MessageSquare,
  Trash2,
  FolderGit2,
  Bot,
  User as UserIcon,
  Copy,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  aiService,
  AIConversationSummary,
} from '../../services/ai.service';
import { Project, getProjects } from '../../services/project.service';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  createdAt: string;
}

interface AIChatInterfaceProps {
  defaultProjectId?: string;
}

export const AIChatInterface: React.FC<AIChatInterfaceProps> = ({ defaultProjectId }) => {
  const { activeOrg } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId || '');
  const [conversations, setConversations] = useState<AIConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadSidebarData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoadingConversations(true);
      const [projData, convData] = await Promise.all([
        getProjects(activeOrg.id).catch(() => []),
        aiService.listConversations(activeOrg.id).catch(() => []),
      ]);
      setProjects(projData);
      setConversations(convData);
    } finally {
      setLoadingConversations(false);
    }
  }, [activeOrg]);

  useEffect(() => {
    loadSidebarData();
  }, [loadSidebarData]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleSelectConversation = async (convId: string) => {
    try {
      setError(null);
      setActiveConversationId(convId);
      const detail = await aiService.getConversation(convId);
      if (detail.projectId) {
        setSelectedProjectId(detail.projectId);
      }

      const mapped: ChatMessageItem[] = [];
      for (const inter of detail.interactions) {
        if (inter.inputMetadata?.message) {
          mapped.push({
            id: `${inter.id}-u`,
            role: 'user',
            content: inter.inputMetadata.message,
            createdAt: inter.createdAt,
          });
        }
        if (inter.generatedResult?.reply) {
          mapped.push({
            id: `${inter.id}-a`,
            role: 'assistant',
            content: inter.generatedResult.reply,
            model: inter.model,
            createdAt: inter.createdAt,
          });
        }
      }
      setMessages(mapped);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to load conversation history');
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
  };

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (!window.confirm('Delete this AI conversation?')) return;
    try {
      await aiService.deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        handleNewConversation();
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || 'Failed to delete conversation');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !inputMessage.trim() || sending) return;

    const userText = inputMessage.trim();
    const tempUserId = `temp-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: 'user',
        content: userText,
        createdAt: new Date().toISOString(),
      },
    ]);
    setInputMessage('');
    setError(null);
    setSending(true);

    try {
      const response = await aiService.chat({
        organizationId: activeOrg.id,
        projectId: selectedProjectId || null,
        conversationId: activeConversationId,
        message: userText,
      });

      setActiveConversationId(response.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: response.interactionId,
          role: 'assistant',
          content: response.reply,
          model: response.model,
          createdAt: response.createdAt,
        },
      ]);

      // Refresh conversation list
      aiService.listConversations(activeOrg.id).then(setConversations).catch(() => {});
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
          err.message ||
          'Unable to reach AI Engineering Assistant'
      );
    } finally {
      setSending(false);
    }
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  /**
   * Renders assistant messages with crisp Deep Navy fenced code blocks and readable prose.
   */
  const renderFormattedContent = (content: string) => {
    const parts = content.split(/(```[\s\S]*?```)/g);
    return (
      <div className="space-y-3 text-sm leading-relaxed">
        {parts.map((part, idx) => {
          if (part.startsWith('```') && part.endsWith('```')) {
            const lines = part.slice(3, -3).split('\n');
            const lang = lines[0]?.trim() || 'code';
            const codeBody = lines.slice(1).join('\n');
            return (
              <div
                key={idx}
                className="rounded-lg border border-[#1E324B] bg-[#101C2C] text-slate-100 overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-[#1E324B] bg-[#182940] px-3 py-1.5 text-[11px] font-mono text-[#14B8A6]">
                  <span>{lang}</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(codeBody || part.slice(3, -3))}
                    className="text-slate-300 hover:text-white text-[10px] flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    <span>Copy code</span>
                  </button>
                </div>
                <pre className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-teal-50">
                  <code>{codeBody || part.slice(3, -3)}</code>
                </pre>
              </div>
            );
          }

          return (
            <div key={idx} className="whitespace-pre-wrap">
              {part}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 min-h-[620px]">
      {/* Left: Conversations History */}
      <div className="lg:col-span-1 rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col shadow-xs">
        <button
          type="button"
          onClick={handleNewConversation}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors shadow-xs mb-4"
        >
          <Plus className="h-4 w-4" />
          <span>New Conversation</span>
        </button>

        {/* Project Context Picker */}
        <div className="mb-4 pb-4 border-b border-[#E2E8F0]">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1.5 flex items-center gap-1.5">
            <FolderGit2 className="h-3.5 w-3.5 text-[#14B8A6]" />
            <span>Project Context</span>
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs text-[#1E293B] focus:border-[#14B8A6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          >
            <option value="">General Organization Context</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.key}] {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* History List */}
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
          Recent Conversations
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-[420px]">
          {loadingConversations ? (
            <div className="py-8 text-center text-xs text-[#64748B]">Loading history...</div>
          ) : conversations.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] italic">
              No saved chats yet. Start by asking an engineering question.
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => handleSelectConversation(conv.id)}
                className={`group flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                  activeConversationId === conv.id
                    ? 'border-[#14B8A6] bg-teal-50/70 text-[#0D9488] font-semibold'
                    : 'border-transparent hover:bg-[#F8FAFC] text-[#1E293B]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#14B8A6]" />
                  <span className="truncate">{conv.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(e, conv.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-[#64748B] hover:text-[#DC2626] rounded transition-opacity"
                  title="Delete conversation"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Chat Window */}
      <div className="lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-white flex flex-col shadow-xs overflow-hidden">
        {/* Chat Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#101C2C] text-[#14B8A6]">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#101C2C]">AI Engineering Chat</h3>
              <p className="text-[11px] text-[#64748B]">
                {selectedProjectId
                  ? `Scoped to authorized project context (${
                      projects.find((p) => p.id === selectedProjectId)?.key || 'Project'
                    })`
                  : `Scoped to ${activeOrg?.name || 'Organization'}`}
              </p>
            </div>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8FAFC]/60 min-h-[380px] max-h-[500px]">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#101C2C] text-[#14B8A6]">
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#101C2C]">
                  Ask DevFlow AI Engineering Assistant
                </h4>
                <p className="text-xs text-[#64748B] max-w-md mt-1">
                  Discuss system architecture, TypeScript/Prisma queries, debugging strategies, or sprint planning with optional authorized project context.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {[
                  'Suggest an indexing strategy for high-volume task queries',
                  'Review our JWT refresh rotation error handling flow',
                  'Recommend sprint capacity planning guidelines',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setInputMessage(suggestion)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#1E293B] hover:border-[#14B8A6] hover:text-[#0D9488] transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="h-8 w-8 rounded-lg bg-[#101C2C] text-[#14B8A6] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[82%] rounded-xl p-4 shadow-xs ${
                      isUser
                        ? 'bg-[#101C2C] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#1E293B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5">
                      <span
                        className={`text-[11px] font-semibold ${
                          isUser ? 'text-[#14B8A6]' : 'text-[#101C2C]'
                        }`}
                      >
                        {isUser ? 'You' : 'DevFlow AI Assistant'}
                      </span>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => copyMessage(msg.id, msg.content)}
                          className="text-[11px] text-[#64748B] hover:text-[#0D9488] flex items-center gap-1"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#16A34A]" />
                              <span className="text-[#16A34A]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {isUser ? (
                      <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      renderFormattedContent(msg.content)
                    )}
                  </div>

                  {isUser && (
                    <div className="h-8 w-8 rounded-lg bg-teal-50 border border-teal-200 text-[#0D9488] flex items-center justify-center shrink-0 mt-0.5">
                      <UserIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-[#101C2C] text-[#14B8A6] flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B] flex items-center gap-2 shadow-xs">
                <Loader2 className="h-4 w-4 animate-spin text-[#14B8A6]" />
                <span>Analyzing context with Google Gemini...</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-[#DC2626] flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form onSubmit={handleSend} className="border-t border-[#E2E8F0] bg-white p-4 flex gap-3">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Ask an architecture, debugging, or project planning question..."
            disabled={sending}
            className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
          />
          <button
            type="submit"
            disabled={sending || !inputMessage.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sending ? 'Sending...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
