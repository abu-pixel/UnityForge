import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, PackagePlus } from 'lucide-react';
import type { ScriptConfig } from '../types/unityAssets';
import { generateUnityCSharp, SCRIPT_TEMPLATES } from '../engine/scriptGenerator';
import { createUnityGuid, generateUnityMeta, triggerDownload } from '../engine/unityPackager';

interface ScriptStudioViewProps {
  config: ScriptConfig;
  onChange: (updater: (prev: ScriptConfig) => ScriptConfig) => void;
  onStageScript: (code: string, meta: string, className: string) => void;
}

export const ScriptStudioView: React.FC<ScriptStudioViewProps> = ({
  config,
  onChange,
  onStageScript,
}) => {
  const [viewMode, setViewMode] = useState<'cs' | 'meta'>('cs');
  const [copied, setCopied] = useState(false);
  const [stagedNotice, setStagedNotice] = useState(false);

  const code = useMemo(() => generateUnityCSharp(config), [config]);
  const metaCode = useMemo(
    () => generateUnityMeta(createUnityGuid(`script_${config.className}`), 'script'),
    [config.className],
  );

  const activeTemplate = SCRIPT_TEMPLATES.find((t) => t.id === config.template) ?? SCRIPT_TEMPLATES[0];
  const displayedCode = viewMode === 'cs' ? code : metaCode;
  const lines = displayedCode.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleDownload = () => {
    const cleanName = config.className.replace(/[^A-Za-z0-9_]/g, '') || 'ForgeScript';
    if (viewMode === 'cs') {
      triggerDownload(code, `${cleanName}.cs`, 'text/plain;charset=utf-8');
    } else {
      triggerDownload(metaCode, `${cleanName}.cs.meta`, 'text/plain;charset=utf-8');
    }
  };

  const handleStage = () => {
    const cleanName = config.className.replace(/[^A-Za-z0-9_]/g, '') || 'ForgeScript';
    onStageScript(code, metaCode, cleanName);
    setStagedNotice(true);
    window.setTimeout(() => setStagedNotice(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto p-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-semibold text-[#F3F4F6]">Unity C# Script Generator</h1>
          <p className="text-sm text-[#9CA3AF]">
            Configure MonoBehaviour and ScriptableObject components with matching .cs.meta GUID definitions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C22] border border-white/15 text-xs font-medium text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C22] border border-white/15 text-xs font-medium text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{viewMode === 'cs' ? 'Download .cs' : 'Download .meta'}</span>
          </button>

          <button
            type="button"
            onClick={handleStage}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>{stagedNotice ? 'Staged in Package' : 'Stage Script'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Config Panel */}
        <div className="lg:col-span-4 bg-[#181B21] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div>
            <span className="block text-xs font-medium text-[#D1D5DB] mb-2">Component Template</span>
            <div className="space-y-1.5">
              {SCRIPT_TEMPLATES.map((tpl) => {
                const active = config.template === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      onChange((p) => ({
                        ...p,
                        template: tpl.id,
                        className: tpl.defaultClass,
                      }))
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                        : 'bg-[#111317] border-white/[0.08] text-[#D1D5DB] hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-semibold">{tpl.label}</div>
                    <div className="text-[11px] text-[#9CA3AF] mt-0.5">{tpl.summary}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#D1D5DB]">Class Name</span>
              <input
                type="text"
                value={config.className}
                onChange={(e) => onChange((p) => ({ ...p, className: e.target.value }))}
                className="px-3 py-2 rounded-lg bg-[#111317] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[#D1D5DB]">Namespace</span>
              <input
                type="text"
                value={config.namespaceName}
                onChange={(e) => onChange((p) => ({ ...p, namespaceName: e.target.value }))}
                placeholder="Optional (e.g. UnityForge.Gameplay)"
                className="px-3 py-2 rounded-lg bg-[#111317] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#3B82F6]"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between text-xs text-[#D1D5DB] cursor-pointer">
              <span>Include XML Documentation</span>
              <input
                type="checkbox"
                checked={config.includeXmlDocs}
                onChange={(e) => onChange((p) => ({ ...p, includeXmlDocs: e.target.checked }))}
                className="w-4 h-4 accent-[#2563EB] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[#D1D5DB] cursor-pointer">
              <span>Add [RequireComponent] Attributes</span>
              <input
                type="checkbox"
                checked={config.addRequireComponent}
                onChange={(e) => onChange((p) => ({ ...p, addRequireComponent: e.target.checked }))}
                className="w-4 h-4 accent-[#2563EB] cursor-pointer"
              />
            </label>

            {config.template === 'character_controller' && (
              <>
                <label className="flex items-center justify-between text-xs text-[#D1D5DB] cursor-pointer">
                  <span>Use Unity Input System Package</span>
                  <input
                    type="checkbox"
                    checked={config.useNewInputSystem}
                    onChange={(e) =>
                      onChange((p) => ({ ...p, useNewInputSystem: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#2563EB] cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1.5 pt-1">
                  <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                    <span>Default Move Speed</span>
                    <span className="font-mono tabular-nums text-[#9CA3AF]">
                      {config.moveSpeed.toFixed(1)} m/s
                    </span>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    step={0.5}
                    value={config.moveSpeed}
                    onChange={(e) =>
                      onChange((p) => ({ ...p, moveSpeed: parseFloat(e.target.value) }))
                    }
                    className="studio-slider"
                  />
                </label>
              </>
            )}

            {config.template === 'interactable_prop' && (
              <label className="flex flex-col gap-1.5 pt-1">
                <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                  <span>Interaction Range</span>
                  <span className="font-mono tabular-nums text-[#9CA3AF]">
                    {config.interactionRange.toFixed(1)} m
                  </span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={config.interactionRange}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, interactionRange: parseFloat(e.target.value) }))
                  }
                  className="studio-slider"
                />
              </label>
            )}

            {config.template === 'object_pool' && (
              <label className="flex flex-col gap-1.5 pt-1">
                <span className="flex items-center justify-between text-xs text-[#D1D5DB]">
                  <span>Default Pool Capacity</span>
                  <span className="font-mono tabular-nums text-[#9CA3AF]">
                    {config.poolDefaultCapacity} instances
                  </span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={128}
                  step={8}
                  value={config.poolDefaultCapacity}
                  onChange={(e) =>
                    onChange((p) => ({ ...p, poolDefaultCapacity: parseInt(e.target.value, 10) }))
                  }
                  className="studio-slider"
                />
              </label>
            )}
          </div>
        </div>

        {/* Right Code Inspector */}
        <div className="lg:col-span-8 bg-[#181B21] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08]">
            <div className="flex items-center gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setViewMode('cs')}
                className={`px-3 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                  viewMode === 'cs' ? 'bg-[#2563EB] text-white' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {config.className || 'ForgeScript'}.cs
              </button>
              <button
                type="button"
                onClick={() => setViewMode('meta')}
                className={`px-3 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                  viewMode === 'meta' ? 'bg-[#2563EB] text-white' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {config.className || 'ForgeScript'}.cs.meta
              </button>
            </div>

            <span className="text-xs text-[#9CA3AF] font-mono tabular-nums">
              {activeTemplate.label} · {lines.length} lines
            </span>
          </div>

          <div className="overflow-x-auto max-h-[600px] bg-[#121419] p-4">
            <table className="w-full border-collapse text-xs font-mono leading-relaxed">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i} className="hover:bg-white/[0.03]">
                    <td className="select-none pr-4 text-right text-[#4B5563] tabular-nums w-10 align-top">
                      {i + 1}
                    </td>
                    <td className="text-[#E5E7EB] whitespace-pre">{line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
