import React, { useEffect, useState } from 'react';
import { Search, ShieldCheck, Users } from 'lucide-react';
import { adminAssignUserRole, listAllUsersForAdmin } from '../lib/firestoreService';
import { ADMIN_EMAIL } from '../lib/firebase';
import type { UserAccount } from '../types/workshop';

export function AdminRolesPanel() {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAllUsersForAdmin();
      list.sort((a, b) => a.email.localeCompare(b.email));
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load architect roster.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleRoleChange = async (user: UserAccount, nextRole: 'editor' | 'read-only') => {
    if (user.email.toLowerCase() === ADMIN_EMAIL) return;
    setUpdatingUid(user.uid);
    setError(null);
    try {
      await adminAssignUserRole(user.uid, nextRole, user.displayName);
      setUsers((prev) =>
        prev.map((u) => (u.uid === user.uid ? { ...u, role: nextRole } : u))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Team &amp; Role Governance
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Assign Enterprise Architects between Read-Only and Editor roles. Only{' '}
            <span className="font-mono text-slate-800">{ADMIN_EMAIL}</span> holds system admin
            rights.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name or email..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF]"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((n) => (
              <div key={n} className="px-5 py-4 flex items-center justify-between animate-pulse">
                <div className="space-y-2">
                  <div className="h-4 w-40 bg-slate-100 rounded" />
                  <div className="h-3 w-56 bg-slate-100 rounded" />
                </div>
                <div className="h-8 w-36 bg-slate-100 rounded-lg" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-900">No matching architects found</p>
            <p className="text-xs text-slate-500 mt-1">
              Registered and verified @opentext.com architects appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Architect</th>
                  <th className="py-3 px-5">OpenText Email</th>
                  <th className="py-3 px-5">Current Role</th>
                  <th className="py-3 px-5 text-right">Assignment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((user) => {
                  const isSysAdmin = user.email.toLowerCase() === ADMIN_EMAIL;
                  return (
                    <tr key={user.uid} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-5 font-medium text-slate-900 whitespace-nowrap">
                        {user.displayName}
                      </td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {user.email}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-700 whitespace-nowrap">
                        {isSysAdmin ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#0B5FFF]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            System Admin
                          </span>
                        ) : user.role === 'editor' ? (
                          <span className="font-medium text-emerald-700">Editor</span>
                        ) : (
                          <span className="text-slate-600">Read-Only</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {isSysAdmin ? (
                          <span className="text-xs text-slate-400">Permanent Admin</span>
                        ) : (
                          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                            <button
                              type="button"
                              disabled={updatingUid === user.uid}
                              onClick={() => handleRoleChange(user, 'read-only')}
                              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                user.role === 'read-only'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Read-Only
                            </button>
                            <button
                              type="button"
                              disabled={updatingUid === user.uid}
                              onClick={() => handleRoleChange(user, 'editor')}
                              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                                user.role === 'editor'
                                  ? 'bg-[#0B5FFF] text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Editor
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
