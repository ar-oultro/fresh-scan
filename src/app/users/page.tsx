"use client";

import { useEffect, useState } from "react";
import { Columns3, Plus, Shield, Trash2 } from "lucide-react";
import { CustomFieldsModal, type CustomFieldItem } from "@/components/products/CustomFieldsModal";
import {
  DEFAULT_MANAGER_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSION_DEFINITIONS,
  type PermissionKey,
  type PermissionMap,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface UserItem {
  id: string;
  username: string;
  fullName: string;
  roleLabel: string;
  isAdmin: boolean;
  isActive: boolean;
  permissions: PermissionMap;
  customData: Record<string, unknown>;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showFieldsModal, setShowFieldsModal] = useState(false);
  const [form, setForm] = useState({
    username: "",
    fullName: "",
    roleLabel: "Nhân viên",
    isAdmin: false,
    customData: {} as Record<string, string>,
  });

  const load = async () => {
    const [uRes, fRes] = await Promise.all([
      fetch("/api/users"),
      fetch("/api/custom-fields?scope=USER"),
    ]);
    const [uData, fData] = await Promise.all([uRes.json(), fRes.json()]);
    if (uRes.ok) {
      const list: UserItem[] = uData.items ?? [];
      setUsers(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
    }
    if (fRes.ok) setFields(fData.items ?? []);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = users.find((u) => u.id === selectedId) ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        permissions: form.isAdmin ? DEFAULT_MANAGER_PERMISSIONS : DEFAULT_STAFF_PERMISSIONS,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setShowCreate(false);
      setForm({ username: "", fullName: "", roleLabel: "Nhân viên", isAdmin: false, customData: {} });
      await load();
      setSelectedId(data.item.id);
    }
  };

  const togglePerm = async (user: UserItem, key: PermissionKey) => {
    const nextPerms: PermissionMap = {
      ...user.permissions,
      [key]: !user.permissions?.[key],
    };
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, permissions: nextPerms } : u))
    );
    await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permissions: nextPerms }),
    });
  };

  const updateCustomField = async (user: UserItem, key: string, value: string) => {
    const nextCustom = { ...(user.customData ?? {}), [key]: value };
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, customData: nextCustom } : u))
    );
    await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customData: nextCustom }),
    });
  };

  const applyPreset = async (user: UserItem, preset: PermissionMap) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, permissions: preset } : u))
    );
    await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ permissions: preset }),
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá tài khoản này?")) return;
    await fetch(`/api/users/${id}`, { method: "DELETE" });
    if (selectedId === id) setSelectedId(null);
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Tài khoản & Phân quyền</h1>
          <p className="text-xs text-slate-500">
            Quản lý / Admin bật hoặc tắt từng quyền cụ thể cho từng tài khoản nội bộ
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFieldsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Columns3 className="w-4 h-4" />
            <span>Sửa cột ({fields.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm tài khoản</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-2xl border border-sky-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Tên đăng nhập *</span>
            <input
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="VD: nv_kho01"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Họ và tên *</span>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Nguyễn Văn A"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-medium text-slate-700">Vai trò</span>
            <select
              value={form.roleLabel}
              onChange={(e) =>
                setForm({
                  ...form,
                  roleLabel: e.target.value,
                  isAdmin: e.target.value === "Quản lý",
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="Nhân viên">Nhân viên</option>
              <option value="Quản lý">Quản lý</option>
            </select>
          </label>
          {fields.map((f) => (
            <label key={f.id} className="space-y-1">
              <span className="text-xs font-medium text-sky-700">{f.label}</span>
              <input
                type={f.fieldType === "NUMBER" ? "number" : f.fieldType === "DATE" ? "date" : "text"}
                value={form.customData[f.key] ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customData: { ...form.customData, [f.key]: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
            </label>
          ))}
          <button
            type="submit"
            className="py-2 px-4 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
          >
            Tạo tài khoản
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {users.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">
              Chưa có tài khoản nào.
            </div>
          ) : (
            users.map((u) => (
              <div
                key={u.id}
                onClick={() => setSelectedId(u.id)}
                className={cn(
                  "p-3.5 flex items-center justify-between cursor-pointer transition-colors",
                  selectedId === u.id ? "bg-sky-50 dark:bg-sky-950" : "hover:bg-slate-50"
                )}
              >
                <div>
                  <div className="font-semibold text-sm text-slate-900">{u.fullName}</div>
                  <div className="text-xs text-slate-500">
                    @{u.username} • {u.roleLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(u.id);
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          {!selected ? (
            <div className="text-center text-sm text-slate-400 py-10">
              Chọn một tài khoản bên trái để bật/tắt quyền.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-sky-600" />
                  <div>
                    <div className="font-bold text-slate-900">{selected.fullName}</div>
                    <div className="text-xs text-slate-500">
                      @{selected.username} ({selected.roleLabel})
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset(selected, DEFAULT_STAFF_PERMISSIONS)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                  >
                    Mẫu Nhân viên
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset(selected, DEFAULT_MANAGER_PERMISSIONS)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                  >
                    Full quyền Quản lý
                  </button>
                </div>
              </div>

              {fields.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-3 border-b border-slate-100">
                  {fields.map((f) => (
                    <label key={f.id} className="space-y-1">
                      <span className="text-xs font-medium text-sky-700">{f.label}</span>
                      <input
                        type={f.fieldType === "NUMBER" ? "number" : f.fieldType === "DATE" ? "date" : "text"}
                        defaultValue={String(selected.customData?.[f.key] ?? "")}
                        onBlur={(e) => updateCustomField(selected, f.key, e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PERMISSION_DEFINITIONS.map((perm) => {
                  const enabled = Boolean(selected.permissions?.[perm.key]);
                  return (
                    <button
                      key={perm.key}
                      type="button"
                      onClick={() => togglePerm(selected, perm.key)}
                      className={cn(
                        "flex items-center justify-between p-3 rounded-xl border text-left transition-colors",
                        enabled
                          ? "bg-sky-50/70 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800"
                          : "bg-slate-50 border-slate-200 opacity-75"
                      )}
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-800">{perm.label}</div>
                        <div className="text-[11px] text-slate-400">{perm.group}</div>
                      </div>
                      <span
                        className={cn(
                          "w-10 h-6 rounded-full p-0.5 transition-colors flex items-center",
                          enabled ? "bg-sky-600 justify-end" : "bg-slate-300 justify-start"
                        )}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {showFieldsModal && (
        <CustomFieldsModal
          scope="USER"
          title="Cột tự thêm — Tài khoản"
          fields={fields}
          onClose={() => setShowFieldsModal(false)}
          onChanged={load}
        />
      )}
    </div>
  );
}
