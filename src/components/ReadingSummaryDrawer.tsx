import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Eye,
  Layers,
  Loader2,
  RefreshCw,
  Settings2,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { SUIT_META, TAROT_CARD_MAP } from '../data/tarotDeck';
import { buildAIPrompt } from '../data/spreads';
import { generateLocalDetailedReading } from '../utils/tarotInterpreter';
import {
  isGeminiConfigured,
  streamGeminiTarotReading,
  type GeminiConfig,
} from '../services/geminiTarotService';
import type { DrawnCard, SpreadConfig } from '../types/tarot';

export type ReadingDrawerTab = 'synthesis' | 'gemini' | 'cards';

interface ReadingSummaryDrawerProps {
  open: boolean;
  initialTab?: ReadingDrawerTab;
  question: string;
  onQuestionChange: (val: string) => void;
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  geminiConfig: GeminiConfig;
  aiReading: string;
  aiModelUsed: string;
  onAiReadingChange: (text: string, model: string) => void;
  onOpenGeminiSettings: () => void;
  onClose: () => void;
  onInspectCard: (slotIndex: number) => void;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#f3eee4]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code key={i} className="rounded bg-[#1a2233] px-1 py-0.5 text-[12px] text-[#e5cc9b]">
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

const SimpleMarkdownView: React.FC<{ content: string; streaming?: boolean }> = ({
  content,
  streaming = false,
}) => {
  const lines = content.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keySeed: number) => {
    if (!listItems) return;
    if (listItems.ordered) {
      nodes.push(
        <ol key={`ol-${keySeed}`} className="my-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[#dfd8cb]">
          {listItems.items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
    } else {
      nodes.push(
        <ul key={`ul-${keySeed}`} className="my-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#dfd8cb]">
          {listItems.items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
    }
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    if (/^---+$/.test(line)) {
      flushList(idx);
      nodes.push(<hr key={`hr-${idx}`} className="my-3 border-[#c8a96e]/16" />);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      nodes.push(
        <h3
          key={`h-${idx}`}
          className={`font-serif-display font-semibold text-[#e5cc9b] ${
            level <= 2 ? 'mt-4 mb-1.5 text-lg' : 'mt-3.5 mb-1 text-base'
          }`}
        >
          {renderInlineMarkdown(headingMatch[2])}
        </h3>,
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (!listItems || listItems.ordered) {
        flushList(idx);
        listItems = { ordered: false, items: [] };
      }
      listItems.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+[.)、]\s*(.+)$/);
    if (orderedMatch) {
      if (!listItems || !listItems.ordered) {
        flushList(idx);
        listItems = { ordered: true, items: [] };
      }
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(idx);
    if (line.startsWith('>')) {
      nodes.push(
        <blockquote
          key={`q-${idx}`}
          className="my-2 border-l-2 border-[#c8a96e]/50 pl-3 text-xs leading-relaxed text-[#c8c0b3]"
        >
          {renderInlineMarkdown(line.replace(/^>\s*/, ''))}
        </blockquote>,
      );
    } else {
      nodes.push(
        <p key={`p-${idx}`} className="my-2 text-sm leading-relaxed text-[#dfd8cb]">
          {renderInlineMarkdown(line)}
        </p>,
      );
    }
  });

  flushList(lines.length);

  return (
    <div className="space-y-0.5">
      {nodes}
      {streaming && (
        <span className="inline-block h-4 w-1.5 animate-pulse rounded-sm bg-[#c8a96e] align-middle" />
      )}
    </div>
  );
};

export const ReadingSummaryDrawer: React.FC<ReadingSummaryDrawerProps> = ({
  open,
  initialTab = 'synthesis',
  question,
  onQuestionChange,
  spread,
  drawnCards,
  geminiConfig,
  aiReading,
  aiModelUsed,
  onAiReadingChange,
  onOpenGeminiSettings,
  onClose,
  onInspectCard,
}) => {
  const [activeTab, setActiveTab] = useState<ReadingDrawerTab>(initialTab);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedReading, setCopiedReading] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    } else {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsStreaming(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const sorted = useMemo(
    () => [...drawnCards].sort((a, b) => a.slotIndex - b.slotIndex),
    [drawnCards],
  );
  const revealedCount = useMemo(() => sorted.filter((d) => d.isRevealed).length, [sorted]);
  const promptText = useMemo(
    () => buildAIPrompt(question, spread, sorted, TAROT_CARD_MAP),
    [question, spread, sorted],
  );
  const localReading = useMemo(
    () => generateLocalDetailedReading(question, spread, sorted, TAROT_CARD_MAP),
    [question, spread, sorted],
  );

  const geminiReady = isGeminiConfigured(geminiConfig);

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    onDone();
  };

  const handleCopyPrompt = () => {
    void copyText(promptText, () => {
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    });
  };

  const handleCopyReading = () => {
    if (!aiReading.trim()) return;
    void copyText(aiReading, () => {
      setCopiedReading(true);
      window.setTimeout(() => setCopiedReading(false), 2000);
    });
  };

  const handleRunGemini = async () => {
    if (!geminiReady) {
      onOpenGeminiSettings();
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreamError(null);
    setIsStreaming(true);
    onAiReadingChange('', geminiConfig.model);

    try {
      const finalText = await streamGeminiTarotReading({
        question,
        spread,
        drawnCards: sorted,
        cardMap: TAROT_CARD_MAP,
        config: geminiConfig,
        signal: controller.signal,
        onChunk: (_delta, full) => {
          onAiReadingChange(full, geminiConfig.model);
        },
      });
      if (!finalText.trim()) {
        setStreamError('Gemini 返回内容为空，请重试或切换其他模型。');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // User stopped stream manually
      } else {
        setStreamError(err instanceof Error ? err.message : '调用 Gemini 接口失败，请稍后重试。');
      }
    } finally {
      setIsStreaming(false);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleStopGemini = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="summary-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#05070c]/65 backdrop-blur-sm"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex h-full w-full max-w-xl flex-col border-l border-[#c8a96e]/20 shadow-[-20px_0_60px_rgba(0,0,0,0.6)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#c8a96e]/16 px-5 py-4">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#f3eee4]">
                  牌阵深度解读
                </h2>
                <p className="mt-0.5 text-xs text-[#9aa0ad]">
                  {spread.name} · 已翻开 {revealedCount} / {sorted.length} 张牌
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenGeminiSettings}
                  title="配置 Gemini API 接口"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#c8a96e]/24 bg-[#141a28]/80 px-3 py-1.5 text-xs text-[#d7cfc1] transition-colors hover:border-[#c8a96e]/55 hover:text-[#f0ebe1]"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      geminiReady ? 'bg-emerald-400' : 'bg-[#7f8696]'
                    }`}
                  />
                  <Settings2 className="h-3.5 w-3.5 text-[#c8a96e]" />
                  <span>Gemini 配置</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭牌阵解读"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Editable Question Context + Segmented Tabs */}
            <div className="space-y-3 border-b border-[#c8a96e]/14 bg-[#0f1420]/65 px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs text-[#c8a96e]">所问议题</span>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => onQuestionChange(e.target.value)}
                  placeholder="补充或修改你的占卜问题，解读将实时贴合调整…"
                  maxLength={120}
                  className="w-full rounded-lg border border-[#c8a96e]/18 bg-[#141a28]/85 px-3 py-1.5 text-xs text-[#f0ebe1] placeholder-[#798192] outline-none transition-colors focus:border-[#c8a96e]/55"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-full border border-[#c8a96e]/18 bg-[#0c1018]/80 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('synthesis')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs transition-colors ${
                    activeTab === 'synthesis'
                      ? 'bg-[#c8a96e] font-semibold text-[#0b0e14]'
                      : 'text-[#a8afbe] hover:text-[#f0ebe1]'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>综合详批</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('gemini')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs transition-colors ${
                    activeTab === 'gemini'
                      ? 'bg-[#c8a96e] font-semibold text-[#0b0e14]'
                      : 'text-[#a8afbe] hover:text-[#f0ebe1]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Gemini AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cards')}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full py-1.5 text-xs transition-colors ${
                    activeTab === 'cards'
                      ? 'bg-[#c8a96e] font-semibold text-[#0b0e14]'
                      : 'text-[#a8afbe] hover:text-[#f0ebe1]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>逐牌明细</span>
                </button>
              </div>
            </div>

            {/* Scrollable Tab Body */}
            <div className="thin-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {activeTab === 'synthesis' && (
                <>
                  {revealedCount === 0 ? (
                    <div className="rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-5 text-center text-sm text-[#9aa0ad]">
                      请先在桌面翻开牌面，即可生成基于问题的完整牌阵解读。
                    </div>
                  ) : (
                    <>
                      {/* Headline & Energy Overview */}
                      <div className="rounded-xl border border-[#c8a96e]/25 bg-[radial-gradient(circle_at_0%_0%,rgba(200,169,110,0.12),rgba(17,22,34,0.86)_65%)] p-4">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-full bg-[#c8a96e]/18 px-2.5 py-0.5 font-medium text-[#e5cc9b]">
                            聚焦主题 · {localReading.topicLabel}
                          </span>
                          <span className="rounded-full border border-[#c8a96e]/18 px-2 py-0.5 text-[#b9b2a4] tabular-nums">
                            大牌 {localReading.majorCount}/{localReading.totalCount}
                          </span>
                          <span className="rounded-full border border-[#c8a96e]/18 px-2 py-0.5 text-[#b9b2a4] tabular-nums">
                            正位 {localReading.totalCount - localReading.reversedCount} · 逆位{' '}
                            {localReading.reversedCount}
                          </span>
                        </div>
                        <h3 className="mt-2.5 font-serif-display text-lg font-semibold leading-snug text-[#f3eee4]">
                          {localReading.headline}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#d4cdc0]">
                          {localReading.energyOverview}
                        </p>
                      </div>

                      {/* Elemental Balance */}
                      <div className="rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-4">
                        <div className="mb-2.5 text-xs font-medium text-[#c8a96e]">
                          牌阵元素能量分布
                        </div>
                        <div className="space-y-2">
                          {localReading.elements.map((el) => (
                            <div key={el.element} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[#d7cfc1]">{el.label}</span>
                                <span className="tabular-nums text-[#9aa0ad]">
                                  {el.count} 张 ({el.pct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2233]">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${Math.max(10, el.pct)}%`,
                                    backgroundColor: el.accent,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-[#a8afbe]">
                          {localReading.elementInsight}
                        </p>
                      </div>

                      {/* Cross-card Narrative Sections */}
                      <div className="space-y-3">
                        {localReading.sections.map((sec, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-4"
                          >
                            <h4 className="font-serif-display text-base font-semibold text-[#e5cc9b]">
                              {sec.title}
                            </h4>
                            <p className="mt-1.5 text-sm leading-relaxed text-[#dfd8cb]">
                              {sec.content}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Actionable Advice */}
                      <div className="rounded-xl border border-[#c8a96e]/22 bg-[#131927]/85 p-4">
                        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-[#e5cc9b]">
                          <BookOpen className="h-3.5 w-3.5 text-[#c8a96e]" />
                          <span>行动与心态建议</span>
                        </div>
                        <ol className="list-decimal space-y-2 pl-4 text-xs leading-relaxed text-[#dfd8cb]">
                          {localReading.actionAdvice.map((tip, idx) => (
                            <li key={idx}>{tip}</li>
                          ))}
                        </ol>
                      </div>

                      {/* Quick bridge to Gemini AI */}
                      <button
                        type="button"
                        onClick={() => setActiveTab('gemini')}
                        className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#c8a96e]/30 bg-[#c8a96e]/10 px-4 py-3 text-left transition-colors hover:bg-[#c8a96e]/16"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#e5cc9b]">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>想要更贴合具体情境的长文深度解读？</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#b9b2a4]">
                            {geminiReady
                              ? `已就绪（${geminiConfig.model}），点击切换至 Gemini AI 实时解牌`
                              : '已预留 Gemini API 接口，填入 Key 或代理地址即可一键流式解牌'}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#c8a96e] px-3 py-1 text-xs font-semibold text-[#0b0e14]">
                          去调用
                        </span>
                      </button>
                    </>
                  )}
                </>
              )}

              {activeTab === 'gemini' && (
                <div className="space-y-4">
                  {/* Status & action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c8a96e]/18 bg-[#111622]/80 px-4 py-3">
                    <div className="text-xs">
                      <div className="flex items-center gap-1.5 text-[#f0ebe1]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            geminiReady ? 'bg-emerald-400' : 'bg-amber-400/80'
                          }`}
                        />
                        <span className="font-medium">
                          {geminiReady ? `模型：${geminiConfig.model}` : '尚未配置 Gemini API'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#8d95a6]">
                        {geminiReady
                          ? '流式直连 / 自定义代理均支持'
                          : '支持 Google AI Studio Key 或兼容代理 Base URL'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isStreaming ? (
                        <button
                          type="button"
                          onClick={handleStopGemini}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/25"
                        >
                          <Square className="h-3 w-3 fill-current" />
                          <span>停止</span>
                        </button>
                      ) : geminiReady ? (
                        <button
                          type="button"
                          disabled={revealedCount === 0}
                          onClick={handleRunGemini}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#c8a96e] px-4 py-1.5 text-xs font-semibold text-[#0b0e14] transition-transform hover:bg-[#d8bc85] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {aiReading ? (
                            <RefreshCw className="h-3.5 w-3.5" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>{aiReading ? '重新解读' : '开始 Gemini 解读'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onOpenGeminiSettings}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#c8a96e] px-4 py-1.5 text-xs font-semibold text-[#0b0e14] transition-transform hover:bg-[#d8bc85] active:scale-[0.97]"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                          <span>配置 API 接口</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {streamError && (
                    <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs leading-relaxed text-rose-200">
                      <div>{streamError}</div>
                      <button
                        type="button"
                        onClick={onOpenGeminiSettings}
                        className="mt-2 cursor-pointer text-[#e5cc9b] underline underline-offset-2"
                      >
                        打开 Gemini 接口配置检查 Key 或代理地址 →
                      </button>
                    </div>
                  )}

                  {aiReading ? (
                    <div className="rounded-xl border border-[#c8a96e]/20 bg-[#101521]/85 p-4">
                      <div className="mb-2 flex items-center justify-between border-b border-[#c8a96e]/12 pb-2 text-[11px] text-[#8d95a6]">
                        <span className="inline-flex items-center gap-1.5 text-[#c8a96e]">
                          {isStreaming ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isStreaming
                              ? `Gemini 正在结合牌阵推演（${geminiConfig.model}）…`
                              : `由 ${aiModelUsed || geminiConfig.model} 生成`}
                          </span>
                        </span>
                        {!isStreaming && (
                          <button
                            type="button"
                            onClick={handleCopyReading}
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[#c8c0b3] hover:bg-[#c8a96e]/12 hover:text-[#f0ebe1]"
                          >
                            {copiedReading ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedReading ? '已复制' : '复制解读'}</span>
                          </button>
                        )}
                      </div>
                      <SimpleMarkdownView content={aiReading} streaming={isStreaming} />
                    </div>
                  ) : isStreaming ? (
                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#c8a96e]/18 bg-[#111622]/75 py-10 text-xs text-[#b9b2a4]">
                      <Loader2 className="h-5 w-5 animate-spin text-[#c8a96e]" />
                      <span>正在连接 Gemini 并解析当前牌阵…</span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#c8a96e]/25 bg-[#111622]/60 p-5 text-center">
                      <Sparkles className="mx-auto h-6 w-6 text-[#c8a96e]/80" />
                      <h4 className="mt-2 font-serif-display text-base font-semibold text-[#f3eee4]">
                        {geminiReady ? '点击上方按钮发起 Gemini 深度解读' : '预留 Gemini API 实时解牌接口'}
                      </h4>
                      <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[#9aa0ad]">
                        {geminiReady
                          ? '系统会自动把你的占卜问题、牌阵位置、正逆位牌义和元素关联发给 Gemini，流式输出完整解读并自动存入历史记录。'
                          : '填入你的 Gemini API Key（或自行部署的反代地址）即可直接在页面内调用 Gemini 2.5 Flash / Pro 流式解牌；也支持下方一键复制结构化提示词手动粘贴使用。'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'cards' && (
                <div className="space-y-2.5">
                  {sorted.map((drawn) => {
                    const slot = spread.slots[drawn.slotIndex];
                    const card = TAROT_CARD_MAP[drawn.cardId];
                    if (!slot || !card) return null;
                    const suitMeta = SUIT_META[card.suit];
                    const keywords = drawn.isReversed ? card.keywordsReversed : card.keywordsUpright;
                    const meaning = drawn.isReversed ? card.meaningReversed : card.meaningUpright;

                    return (
                      <button
                        key={drawn.slotIndex}
                        type="button"
                        onClick={() => {
                          if (drawn.isRevealed) {
                            onClose();
                            onInspectCard(drawn.slotIndex);
                          }
                        }}
                        className="w-full cursor-pointer rounded-xl border border-[#c8a96e]/16 bg-[#111622]/75 p-3.5 text-left transition-colors hover:border-[#c8a96e]/42 hover:bg-[#171d2c]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[#c8a96e]">{slot.label}</span>
                          {drawn.isRevealed ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[11px] ${
                                drawn.isReversed
                                  ? 'bg-[#c8a96e]/15 text-[#e5cc9b]'
                                  : 'bg-emerald-500/12 text-emerald-300'
                              }`}
                            >
                              {drawn.isReversed ? '逆位' : '正位'}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#7f8696]">尚未翻开</span>
                          )}
                        </div>

                        {drawn.isRevealed ? (
                          <>
                            <div className="mt-1.5 flex items-baseline gap-2">
                              <span style={{ color: suitMeta.accent }} className="text-sm">
                                {suitMeta.symbol}
                              </span>
                              <span className="font-serif-display text-base font-semibold text-[#f3eee4]">
                                {card.nameZh}
                              </span>
                              <span className="font-serif-display text-xs text-[#9aa0ad]">
                                {card.nameEn}
                              </span>
                            </div>
                            <div className="mt-1.5 text-xs text-[#c8c0b3]">{keywords.join(' · ')}</div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#9aa0ad]">{meaning}</p>
                          </>
                        ) : (
                          <p className="mt-1.5 text-xs text-[#7f8696]">返回桌面点击此牌即可翻开查看</p>
                        )}
                      </button>
                    );
                  })}

                  {showPromptPreview && (
                    <div className="rounded-xl border border-[#c8a96e]/20 bg-[#0a0d14] p-3.5">
                      <div className="mb-2 text-xs text-[#c8a96e]">AI 解牌提示词预览</div>
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#b7becb]">
                        {promptText}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#c8a96e]/16 px-5 py-3.5">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-[#c8a96e]/30 bg-[#141a28] px-4 py-2 text-xs font-medium text-[#e5ded0] transition-colors hover:border-[#c8a96e]/55 hover:text-[#f0ebe1]"
              >
                {copiedPrompt ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#c8a96e]" />
                )}
                <span>{copiedPrompt ? '已复制 AI 提示词' : '复制结构化 AI 提示词'}</span>
              </button>

              {activeTab === 'cards' && (
                <button
                  type="button"
                  onClick={() => setShowPromptPreview((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-xs text-[#9aa0ad] transition-colors hover:text-[#f0ebe1]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{showPromptPreview ? '收起预览' : '预览'}</span>
                </button>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
