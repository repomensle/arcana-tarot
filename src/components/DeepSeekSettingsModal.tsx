import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Eye, EyeOff, Loader2, PlugZap, Sparkles, Trash2, X } from 'lucide-react';
import {
  clearDeepSeekConfig,
  DEEPSEEK_MODEL_PRESETS,
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_DEEPSEEK_MODEL,
  loadDeepSeekConfig,
  saveDeepSeekConfig,
  testDeepSeekConnection,
  type DeepSeekConfig,
} from '../services/deepseekTarotService';

interface DeepSeekSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onConfigSaved: (config: DeepSeekConfig) => void;
}

export const DeepSeekSettingsModal: React.FC<DeepSeekSettingsModalProps> = ({
  open,
  onClose,
  onConfigSaved,
}) => {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(DEFAULT_DEEPSEEK_MODEL);
  const [baseUrl, setBaseUrl] = useState(DEFAULT_DEEPSEEK_BASE_URL);
  const [thinkingEnabled, setThinkingEnabled] = useState(true);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cfg = loadDeepSeekConfig();
    setApiKey(cfg.apiKey);
    setModel(cfg.model);
    setBaseUrl(cfg.baseUrl);
    setThinkingEnabled(cfg.thinkingEnabled);
    setTestResult(null);
    setSavedFeedback(false);
  }, [open]);

  const currentDraft: DeepSeekConfig = {
    apiKey: apiKey.trim(),
    model: model.trim() || DEFAULT_DEEPSEEK_MODEL,
    baseUrl: (baseUrl.trim() || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ''),
    thinkingEnabled,
  };

  const handleSave = () => {
    const saved = saveDeepSeekConfig(currentDraft);
    onConfigSaved(saved);
    setSavedFeedback(true);
    window.setTimeout(() => {
      setSavedFeedback(false);
      onClose();
    }, 520);
  };

  const handleClear = () => {
    clearDeepSeekConfig();
    const fresh = loadDeepSeekConfig();
    setApiKey(fresh.apiKey);
    setModel(fresh.model);
    setBaseUrl(fresh.baseUrl);
    setThinkingEnabled(fresh.thinkingEnabled);
    setTestResult(null);
    onConfigSaved(fresh);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testDeepSeekConnection(currentDraft);
    setTesting(false);
    setTestResult(res);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="deepseek-settings-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="app-viewport z-50 flex items-center justify-center bg-[#06080d]/78 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-[0_24px_60px_-12px_rgba(4,7,14,0.72)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#c8a96e]/16 px-5 py-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#c8a96e]" />
                <h2 className="font-serif-display text-lg font-semibold text-[#f3eee4]">
                  DeepSeek AI 接口配置
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭 DeepSeek 配置"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#9aa0ad] transition-colors hover:bg-[#c8a96e]/15 hover:text-[#f0ebe1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form body */}
            <div className="thin-scroll space-y-4 overflow-y-auto px-5 py-4 text-sm">
              <p className="text-xs leading-relaxed text-[#9aa0ad]">
                国内直连可用、性价比极高。前往 <span className="text-[#e5cc9b]">platform.deepseek.com</span> 申请 API Key 填入下方，即可流式调用 DeepSeek 结合你的问题深度解牌。密钥仅保存在当前设备本地 <code className="text-[#e5cc9b]">localStorage</code>，不会上传至任何第三方。
              </p>

              {/* API Key */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#d7cfc1]">
                  DeepSeek API Key
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                    autoComplete="off"
                    className="w-full rounded-xl border border-[#c8a96e]/24 bg-[#101521]/85 py-2.5 pr-10 pl-3.5 text-sm text-[#f0ebe1] placeholder-[#6e7585] outline-none transition-colors focus:border-[#c8a96e]/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-[#8b92a1] hover:text-[#f0ebe1]"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Model presets + custom input */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#d7cfc1]">
                  调用模型
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {DEEPSEEK_MODEL_PRESETS.map((preset) => {
                    const active = model === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setModel(preset.id)}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors ${
                          active
                            ? 'border-[#c8a96e] bg-[#c8a96e]/20 text-[#f3eee4]'
                            : 'border-[#c8a96e]/18 bg-[#121723]/70 text-[#a1a8b7] hover:border-[#c8a96e]/40 hover:text-[#f0ebe1]'
                        }`}
                        title={preset.hint}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="deepseek-flash"
                  className="w-full rounded-xl border border-[#c8a96e]/24 bg-[#101521]/85 px-3.5 py-2 text-xs text-[#f0ebe1] placeholder-[#6e7585] outline-none transition-colors focus:border-[#c8a96e]/60"
                />
              </div>

              {/* V4 Native Thinking Mode toggle */}
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#c8a96e]/18 bg-[#101521]/70 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-medium text-[#e5ded0]">
                    开启 V4 深度思考模式（Thinking）
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8d95a6]">
                    开启后先进行深度牌阵关联推演再输出正文；关闭可进一步加快首字响应
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={thinkingEnabled}
                  onChange={(e) => setThinkingEnabled(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-[#c8a96e]"
                />
              </label>

              {/* Base URL / OpenAI-compatible Proxy */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#d7cfc1]">
                    API Base URL（兼容 OpenAI 格式中转）
                  </label>
                  {baseUrl !== DEFAULT_DEEPSEEK_BASE_URL && (
                    <button
                      type="button"
                      onClick={() => setBaseUrl(DEFAULT_DEEPSEEK_BASE_URL)}
                      className="cursor-pointer text-[11px] text-[#c8a96e] hover:underline"
                    >
                      恢复官方默认
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={DEFAULT_DEEPSEEK_BASE_URL}
                  className="w-full rounded-xl border border-[#c8a96e]/24 bg-[#101521]/85 px-3.5 py-2 text-xs text-[#f0ebe1] placeholder-[#6e7585] outline-none transition-colors focus:border-[#c8a96e]/60"
                />
                <p className="mt-1 text-[11px] text-[#7e8595]">
                  默认直连 DeepSeek 官方 API（<code className="text-[#b8becb]">https://api.deepseek.com</code>），也兼容硅基流动、火山方舟、OpenRouter 等 OpenAI 协议接口。
                </p>
              </div>

              {/* Connection test feedback */}
              {testResult && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    testResult.ok
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#c8a96e]/16 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTest}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#c8a96e]/30 bg-[#141a28] px-3.5 py-2 text-xs text-[#e5ded0] transition-colors hover:border-[#c8a96e]/55 disabled:opacity-50"
                >
                  {testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a96e]" />
                  ) : (
                    <PlugZap className="h-3.5 w-3.5 text-[#c8a96e]" />
                  )}
                  <span>{testing ? '测试中…' : '测试连通性'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  title="清除本地保存的密钥与自定义配置"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-2 text-xs text-[#8b92a1] transition-colors hover:bg-rose-500/10 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>清除</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSave}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#c8a96e] px-5 py-2 text-xs font-semibold text-[#0b0e14] transition-transform hover:bg-[#d8bc85] active:scale-[0.97]"
              >
                {savedFeedback ? <Check className="h-3.5 w-3.5" /> : null}
                <span>{savedFeedback ? '已保存' : '保存配置'}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
