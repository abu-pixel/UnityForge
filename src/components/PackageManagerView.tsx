import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileArchive, RotateCcw, Trash2 } from 'lucide-react';
import type { StagedUnityAsset } from '../types/unityAssets';
import {
  buildRawZipArchive,
  buildUnityPackageArchive,
  triggerDownload,
} from '../engine/unityPackager';

interface PackageManagerViewProps {
  assets: StagedUnityAsset[];
  packageName: string;
  onChangePackageName: (name: string) => void;
  onRemoveAsset: (id: string) => void;
  onResetPack: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PackageManagerView: React.FC<PackageManagerViewProps> = ({
  assets,
  packageName,
  onChangePackageName,
  onRemoveAsset,
  onResetPack,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(assets[0]?.id ?? null);
  const [inspectTab, setInspectTab] = useState<'asset' | 'meta'>('asset');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!assets.some((a) => a.id === selectedId)) {
      setSelectedId(assets[0]?.id ?? null);
    }
  }, [assets, selectedId]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedId) ?? null,
    [assets, selectedId],
  );

  useEffect(() => {
    if (selectedAsset && selectedAsset.kind === 'texture' && selectedAsset.content instanceof Uint8Array) {
      const copy = new Uint8Array(selectedAsset.content.byteLength);
      copy.set(selectedAsset.content);
      const blob = new Blob([copy.buffer], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      setImagePreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setImagePreviewUrl(null);
  }, [selectedAsset]);

  const totalBytes = useMemo(
    () => assets.reduce((sum, a) => sum + a.byteSize, 0),
    [assets],
  );

  const handleExportUnityPackage = () => {
    if (assets.length === 0) return;
    const tarGz = buildUnityPackageArchive(assets);
    const safeName = packageName.replace(/[^A-Za-z0-9_-]/g, '') || 'UnityForge_AssetPack';
    triggerDownload(tarGz, `${safeName}.unitypackage`, 'application/gzip');
  };

  const handleExportZip = () => {
    if (assets.length === 0) return;
    const zipBytes = buildRawZipArchive(assets);
    const safeName = packageName.replace(/[^A-Za-z0-9_-]/g, '') || 'UnityForge_AssetPack';
    triggerDownload(zipBytes, `${safeName}_Assets.zip`, 'application/zip');
  };

  return (
    <div className="h-full overflow-y-auto p-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="text-xl font-semibold text-[#F3F4F6]">Unity Package Assembler</h1>
          <p className="text-sm text-[#9CA3AF] tabular-nums">
            {assets.length} staged assets · {formatBytes(totalBytes)} uncompressed · Import via Assets &gt; Import Package &gt; Custom Package
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={packageName}
            onChange={(e) => onChangePackageName(e.target.value)}
            aria-label="Package File Name"
            className="w-48 px-3 py-2 rounded-lg bg-[#181B21] border border-white/10 text-xs font-mono text-white focus:outline-none focus:border-[#3B82F6]"
          />

          <button
            type="button"
            onClick={onResetPack}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C22] border border-white/15 text-xs font-medium text-[#D1D5DB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Starter Pack</span>
          </button>

          <button
            type="button"
            onClick={handleExportZip}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C22] border border-white/15 text-xs font-medium text-white hover:border-white/30 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileArchive className="w-3.5 h-3.5" />
            <span>Download .ZIP</span>
          </button>

          <button
            type="button"
            onClick={handleExportUnityPackage}
            disabled={assets.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .unitypackage</span>
          </button>
        </div>
      </div>

      {assets.length === 0 ? (
        <div className="bg-[#181B21] border border-white/[0.08] rounded-xl p-10 text-center max-w-lg mx-auto my-12">
          <h2 className="text-base font-semibold text-white mb-2">No Assets Staged</h2>
          <p className="text-sm text-[#9CA3AF] mb-5">
            Stage a 3D Prop, PBR Material Set, or C# Script from the other studio sections, or restore the starter pack.
          </p>
          <button
            type="button"
            onClick={onResetPack}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white transition-colors cursor-pointer"
          >
            Load Starter Asset Pack
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Asset Hierarchy Table */}
          <div className="lg:col-span-6 bg-[#181B21] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <span className="text-xs font-medium text-[#D1D5DB]">Package Hierarchy (Assets/)</span>
              <span className="text-xs font-mono tabular-nums text-[#9CA3AF]">{assets.length} entries</span>
            </div>

            <div className="divide-y divide-white/[0.06] max-h-[580px] overflow-y-auto">
              {assets.map((asset) => {
                const isSelected = asset.id === selectedAsset?.id;
                return (
                  <div
                    key={asset.id}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                      isSelected ? 'bg-[#2563EB]/15' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(asset.id)}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-mono text-[#F3F4F6] truncate">
                        {asset.unityPath}
                      </div>
                      <div className="text-[11px] font-mono text-[#9CA3AF] tabular-nums mt-0.5 truncate">
                        {asset.kind} · {formatBytes(asset.byteSize)} · GUID {asset.guid.slice(0, 12)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveAsset(asset.id)}
                      aria-label={`Remove ${asset.name}`}
                      className="p-1.5 rounded-md text-[#9CA3AF] hover:text-red-400 hover:bg-white/[0.05] transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Asset & Meta Inspector */}
          <div className="lg:col-span-6 bg-[#181B21] border border-white/[0.08] rounded-xl overflow-hidden">
            {selectedAsset && (
              <>
                <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-1 bg-[#111317] p-1 rounded-lg border border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setInspectTab('asset')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        inspectTab === 'asset'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      Asset Payload
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab('meta')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        inspectTab === 'meta'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      .meta YAML
                    </button>
                  </div>

                  <span className="text-xs font-mono text-[#9CA3AF] truncate max-w-[240px]">
                    {selectedAsset.guid}
                  </span>
                </div>

                <div className="p-4 bg-[#121419] max-h-[560px] overflow-auto">
                  {inspectTab === 'meta' ? (
                    <pre className="text-xs font-mono text-[#D1D5DB] leading-relaxed whitespace-pre-wrap">
                      {selectedAsset.metaContent}
                    </pre>
                  ) : selectedAsset.kind === 'texture' && imagePreviewUrl ? (
                    <div className="flex flex-col items-center gap-3 py-4">
                      <img
                        src={imagePreviewUrl}
                        alt={selectedAsset.name}
                        referrerPolicy="no-referrer"
                        className="w-64 h-64 rounded-lg border border-white/10 object-contain bg-[#181B21]"
                      />
                      <span className="text-xs font-mono text-[#9CA3AF]">
                        {selectedAsset.unityPath} · {formatBytes(selectedAsset.byteSize)}
                      </span>
                    </div>
                  ) : (
                    <pre className="text-xs font-mono text-[#D1D5DB] leading-relaxed whitespace-pre-wrap">
                      {typeof selectedAsset.content === 'string'
                        ? selectedAsset.content.slice(0, 12000) +
                          (selectedAsset.content.length > 12000
                            ? '\n\n... [truncated in inspector; full payload exported in .unitypackage]'
                            : '')
                        : `Binary payload (${formatBytes(selectedAsset.byteSize)})`}
                    </pre>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
