import React, { useMemo, useState } from 'react';
import { ArrowRight, Play, X } from 'lucide-react';
import { createWorkshopInstanceFromTemplate } from '../lib/firestoreService';
import { resolveVariables } from '../lib/templateUtils';
import type { TemplateExercise, UserAccount, WorkshopTemplate } from '../types/workshop';

interface LaunchInstanceModalProps {
  template: WorkshopTemplate;
  templateExercises: TemplateExercise[];
  userAccount: UserAccount;
  onClose: () => void;
  onCreated: (instanceId: string) => void;
}

export function LaunchInstanceModal({
  template,
  templateExercises,
  userAccount,
  onClose,
  onCreated,
}: LaunchInstanceModalProps) {
  const initialValues = useMemo(() => {
    const map: Record<string, string> = {};
    for (const v of template.variables || []) {
      map[v.key] = v.defaultValue || '';
    }
    if (!map.customer_name) {
      map.customer_name = '';
    }
    return map;
  }, [template.variables]);

  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [title, setTitle] = useState(template.title);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const customerName = values.customer_name?.trim() || 'Customer Engagement';
  const firstExercise = templateExercises[0];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName) {
      setError('Customer name is required.');
      return;
    }
    for (const v of template.variables || []) {
      if (v.required && !(values[v.key] || '').trim()) {
        setError(`Please fill in required variable: ${v.label}`);
        return;
      }
    }

    setCreating(true);
    setError(null);
    try {
      const instanceId = await createWorkshopInstanceFromTemplate({
        template,
        templateExercises,
        hostId: userAccount.uid,
        hostName: userAccount.displayName,
        title: title.trim() || template.title,
        customerName,
        variableValues: values,
      });
      onCreated(instanceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create Workshop Instance.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Configure Customer Workshop Instance
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              From template: {template.title} · Template remains unchanged
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {error && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Workshop Instance Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                />
              </div>

              {!template.variables.some((v) => v.key === 'customer_name') && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={values.customer_name || ''}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, customer_name: e.target.value }))
                    }
                    placeholder="e.g., ABC Bank"
                    className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                  />
                </div>
              )}
            </div>

            {template.variables.length > 0 && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div>
                  <h3 className="text-xs font-semibold text-slate-800">
                    Template Variables for This Customer
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Customize parameters such as customer name and customer pre-work results.
                  </p>
                </div>

                <div className="space-y-3.5">
                  {template.variables.map((v) => (
                    <div key={v.key}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-700">
                          {v.label} {v.required ? '*' : ''}
                        </label>
                        <span className="font-mono text-[11px] text-slate-400">
                          {`{{${v.key}}}`}
                        </span>
                      </div>

                      {v.type === 'textarea' || v.type === 'list' ? (
                        <textarea
                          rows={3}
                          required={v.required}
                          value={values[v.key] ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [v.key]: e.target.value }))
                          }
                          placeholder={v.placeholder || v.defaultValue}
                          className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                        />
                      ) : (
                        <input
                          type={v.type === 'date' ? 'date' : 'text'}
                          required={v.required}
                          value={values[v.key] ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [v.key]: e.target.value }))
                          }
                          placeholder={v.placeholder || v.defaultValue}
                          className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {firstExercise && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-xs font-medium text-[#0B5FFF]">
                  Live Parameter Preview · {firstExercise.title}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {resolveVariables(firstExercise.purpose, values, template.variables)}
                </p>
              </div>
            )}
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
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {creating ? 'Creating Instance...' : 'Create Workshop Instance'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
