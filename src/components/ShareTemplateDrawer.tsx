import React, { useEffect, useState } from 'react';
import { Check, Copy, Globe, KeyRound, Lock, Trash2, Users, X } from 'lucide-react';
import {
  createTemplateShareCode,
  deleteTemplateShareCode,
  listArchitectProfiles,
  listTemplateShareCodes,
  updateTemplateSharing,
} from '../lib/firestoreService';
import type { ArchitectProfile, TemplateShareCode, WorkshopTemplate } from '../types/workshop';

interface ShareTemplateDrawerProps {
  template: WorkshopTemplate;
  currentUid: string;
  onClose: () => void;
  onUpdated: (updated: WorkshopTemplate) => void;
}

export function ShareTemplateDrawer({
  template,
  currentUid,
  onClose,
  onUpdated,
}: ShareTemplateDrawerProps) {
  const [profiles, setProfiles] = useState<ArchitectProfile[]>([]);
  const [shareCodes, setShareCodes] = useState<TemplateShareCode[]>([]);
  const [catalogVisible, setCatalogVisible] = useState(template.catalogVisible);
  const [readUserIds, setReadUserIds] = useState<string[]>(template.readUserIds || []);
  const [writeUserIds, setWriteUserIds] = useState<string[]>(template.writeUserIds || []);
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [profList, codesList] = await Promise.all([
          listArchitectProfiles(),
          listTemplateShareCodes(template.ownerId, template.id),
        ]);
        setProfiles(profList.filter((p) => p.uid !== template.ownerId));
        setShareCodes(codesList);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load sharing settings.');
      }
    };
    void load();
  }, [currentUid, template.id, template.ownerId]);

  const setCollaboratorAccess = (uid: string, access: 'none' | 'read' | 'write') => {
    setReadUserIds((prev) => {
      const filtered = prev.filter((id) => id !== uid);
      return access === 'read' ? [...filtered, uid] : filtered;
    });
    setWriteUserIds((prev) => {
      const filtered = prev.filter((id) => id !== uid);
      return access === 'write' ? [...filtered, uid] : filtered;
    });
  };

  const handleSaveSharing = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateTemplateSharing({
        templateId: template.id,
        catalogVisible,
        readUserIds,
        writeUserIds,
      });
      onUpdated({
        ...template,
        catalogVisible,
        readUserIds,
        writeUserIds,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update sharing.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateCode = async (mode: 'read' | 'write') => {
    setError(null);
    try {
      const code = await createTemplateShareCode({
        templateId: template.id,
        mode,
        ownerId: currentUid,
      });
      setShareCodes((prev) => [
        { code, templateId: template.id, mode, ownerId: currentUid, active: true },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate share token.');
    }
  };

  const copyText = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleDeleteCode = async (code: string) => {
    setDeletingCode(code);
    setError(null);
    try {
      await deleteTemplateShareCode(code);
      setShareCodes((prev) => prev.filter((item) => item.code !== code));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete share code.');
    } finally {
      setDeletingCode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex justify-end">
      <div className="bg-white border-l border-slate-200 w-full max-w-lg h-full flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Share Workshop Template
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">{template.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Org-wide Read-Only Catalog Visibility */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                {catalogVisible ? (
                  <Globe className="w-4 h-4 text-[#0B5FFF] mt-0.5 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    OpenText Team Template Catalog
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Allow any registered @opentext.com architect to view this template in Read-Only
                    mode and launch customer Workshop Instances from it.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCatalogVisible(!catalogVisible)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  catalogVisible
                    ? 'bg-[#0B5FFF] text-white border-[#0B5FFF]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {catalogVisible ? 'Enabled' : 'Private'}
              </button>
            </div>
          </div>

          {/* Direct Architect Collaborator Assignment */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">
                Collaborator Permissions (Read-Only vs. Read-Write)
              </h3>
            </div>

            {profiles.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No other verified @opentext.com architects have registered yet. You can generate
                invite codes below.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {profiles.map((prof) => {
                  const access = writeUserIds.includes(prof.uid)
                    ? 'write'
                    : readUserIds.includes(prof.uid)
                    ? 'read'
                    : 'none';
                  return (
                    <div
                      key={prof.uid}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {prof.displayName}
                        </p>
                        <p className="text-xs text-slate-500">{prof.role}</p>
                      </div>
                      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                        {(['none', 'read', 'write'] as const).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setCollaboratorAccess(prof.uid, opt)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              access === opt
                                ? opt === 'write'
                                  ? 'bg-[#0B5FFF] text-white'
                                  : 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt === 'none' ? 'None' : opt === 'read' ? 'Read-Only' : 'Read-Write'}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Share Codes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-900">Share Codes</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateCode('read')}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  + Read-Only Code
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateCode('write')}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#0B5FFF] bg-[#0B5FFF]/5 border border-[#0B5FFF]/20 rounded-lg hover:bg-[#0B5FFF]/10 whitespace-nowrap"
                >
                  + Read-Write Code
                </button>
              </div>
            </div>

            {shareCodes.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {shareCodes.map((sc) => (
                  <div
                    key={sc.code}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-slate-900">{sc.code}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className={sc.mode === 'write' ? 'text-[#0B5FFF] font-medium' : 'text-slate-600'}>
                        {sc.mode === 'write' ? 'Read-Write' : 'Read-Only'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(sc.code)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 whitespace-nowrap"
                      >
                        {copiedCode === sc.code ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={deletingCode === sc.code}
                        onClick={() => handleDeleteCode(sc.code)}
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-red-600 disabled:opacity-50 whitespace-nowrap"
                        aria-label={`Delete share code ${sc.code}`}
                        title="Delete share code"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {deletingCode === sc.code ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveSharing}
            className="px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Permissions'}
          </button>
        </div>
      </div>
    </div>
  );
}
