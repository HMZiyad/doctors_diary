'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  USER_ROLES,
  createUserSchema,
  type CreateUserInput,
  type TeamMember,
  type UserRole,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  ResponsiveSheet,
  ResponsiveTable,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { Plus, Shield, Trash2, UserCog } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { usersApi } from '@/lib/api';

export function TeamTab({ currentUserId }: { currentUserId: string }) {
  const { toast } = useToast();
  const [members, setMembers] = React.useState<TeamMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingMember, setEditingMember] = React.useState<TeamMember | null>(null);
  const [confirmRemove, setConfirmRemove] = React.useState<TeamMember | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [editName, setEditName] = React.useState('');
  const [editRole, setEditRole] = React.useState<UserRole>('dentist');
  const [editActive, setEditActive] = React.useState(true);

  const createForm = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: '', email: '', password: '', role: 'dentist' },
  });

  const loadMembers = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await usersApi.listUsers();
      setMembers(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load team members.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const onCreate = async (values: CreateUserInput) => {
    setActionError(null);
    try {
      const created = await usersApi.createUser(values);
      setMembers((prev) => [...prev, created]);
      setCreateOpen(false);
      createForm.reset({ name: '', email: '', password: '', role: 'dentist' });
      toast({ title: `${created.name} added to your team`, tone: 'success' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add team member.');
    }
  };

  const openEdit = (member: TeamMember) => {
    setActionError(null);
    setEditingMember(member);
    setEditName(member.name);
    setEditRole(member.role);
    setEditActive(member.isActive);
  };

  const onSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setActionError(null);
    setSavingEdit(true);
    try {
      const updated = await usersApi.updateUser(editingMember.id, {
        name: editName.trim(),
        role: editRole,
        isActive: editActive,
      });
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setEditingMember(null);
      toast({ title: `Updated ${updated.name}`, tone: 'success' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update team member.');
    } finally {
      setSavingEdit(false);
    }
  };

  const onConfirmDelete = async () => {
    if (!confirmRemove) return;
    setActionError(null);
    setSavingEdit(true);
    try {
      await usersApi.deleteUser(confirmRemove.id);
      setMembers((prev) => prev.filter((m) => m.id !== confirmRemove.id));
      toast({ title: `${confirmRemove.name} removed from clinic` });
      setConfirmRemove(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove team member.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Team &amp; Roles</CardTitle>
            <CardDescription>
              Manage dentists, assistants, receptionists, and accountants in your clinic.
            </CardDescription>
          </div>
          <Button
            onClick={() => {
              setActionError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add team member
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonCard />
          ) : loadError ? (
            <AlertBanner
              tone="danger"
              action={
                <Button variant="secondary" size="sm" onClick={() => void loadMembers()}>
                  Try again
                </Button>
              }
            >
              {loadError}
            </AlertBanner>
          ) : members.length === 0 ? (
            <EmptyState
              title="No team members yet"
              description="Add your clinic staff with role-based permissions."
            />
          ) : (
            <ResponsiveTable
              data={members}
              getRowKey={(m) => m.id}
              caption="Clinic team members"
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  render: (m) => (
                    <div>
                      <div className="font-medium text-[var(--color-text-primary)]">{m.name}</div>
                      <div className="text-xs text-[var(--color-text-secondary)]">{m.email}</div>
                    </div>
                  ),
                },
                {
                  key: 'role',
                  header: 'Role',
                  render: (m) => (
                    <Badge tone="info" className="capitalize">
                      {m.role}
                    </Badge>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (m) => (
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={m.isActive ? 'success' : 'neutral'}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                      {m.totpEnabled ? (
                        <Badge
                          tone="success"
                          icon={<Shield className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          2FA
                        </Badge>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  align: 'right',
                  render: (m) => (
                    <div className="inline-flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Edit ${m.name}`}
                        onClick={() => openEdit(m)}
                      >
                        <UserCog className="h-4 w-4" aria-hidden="true" />
                        Edit
                      </Button>
                      {m.id !== currentUserId ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${m.name}`}
                          onClick={() => {
                            setActionError(null);
                            setConfirmRemove(m);
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ),
                },
              ]}
              renderMobileCard={(m) => (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[var(--color-text-primary)]">{m.name}</div>
                      <div className="text-xs text-[var(--color-text-secondary)]">{m.email}</div>
                    </div>
                    <Badge tone={m.isActive ? 'success' : 'neutral'}>
                      {m.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="info" className="capitalize">
                      {m.role}
                    </Badge>
                    <div className="flex items-center gap-1">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(m)}>
                        Edit
                      </Button>
                      {m.id !== currentUserId ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${m.name}`}
                          onClick={() => {
                            setActionError(null);
                            setConfirmRemove(m);
                          }}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            />
          )}
        </CardContent>
      </Card>

      {/* Add team member */}
      <ResponsiveSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Add team member"
        description="Create an account for a staff member in your clinic."
      >
        <form onSubmit={createForm.handleSubmit(onCreate)} className="space-y-4" noValidate>
          {actionError ? <AlertBanner tone="danger">{actionError}</AlertBanner> : null}

          <FormField
            id="member-name"
            label="Full name"
            required
            error={createForm.formState.errors.name?.message}
          >
            <Input placeholder="Dr. Nusrat Jahan" {...createForm.register('name')} />
          </FormField>

          <FormField
            id="member-email"
            label="Email address"
            required
            error={createForm.formState.errors.email?.message}
          >
            <Input type="email" placeholder="staff@clinic.com" {...createForm.register('email')} />
          </FormField>

          <FormField
            id="member-role"
            label="Role"
            required
            error={createForm.formState.errors.role?.message}
          >
            <select
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
              {...createForm.register('role')}
            >
              {USER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="member-password"
            label="Temporary password"
            required
            helpText="8+ chars with letters and at least 1 number"
            error={createForm.formState.errors.password?.message}
          >
            <Input
              type="password"
              placeholder="Temporary password"
              {...createForm.register('password')}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createForm.formState.isSubmitting}>
              Create account
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Edit team member */}
      <ResponsiveSheet
        open={Boolean(editingMember)}
        onOpenChange={(open) => {
          if (!open) setEditingMember(null);
        }}
        title={editingMember ? `Edit ${editingMember.name}` : 'Edit team member'}
        description="Update name, role permissions, or active status."
      >
        <form onSubmit={onSaveEdit} className="space-y-4" noValidate>
          {actionError ? <AlertBanner tone="danger">{actionError}</AlertBanner> : null}

          <FormField id="edit-member-name" label="Full name" required>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
          </FormField>

          <FormField id="edit-member-role" label="Role" required>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value as UserRole)}
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
            >
              {USER_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </FormField>

          <label className="flex items-center gap-2.5 text-sm min-h-[44px]">
            <input
              type="checkbox"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="h-4 w-4"
            />
            <span>Account active (can sign in)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingMember(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit}>
              Save changes
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Confirm remove */}
      <ResponsiveSheet
        open={Boolean(confirmRemove)}
        onOpenChange={(open) => {
          if (!open) setConfirmRemove(null);
        }}
        desktopMode="dialog"
        title={confirmRemove ? `Remove ${confirmRemove.name}?` : 'Remove team member?'}
        description="They will lose access immediately and all active sessions will be signed out. Historical audit logs remain intact."
      >
        <div className="space-y-4">
          {actionError ? <AlertBanner tone="danger">{actionError}</AlertBanner> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmRemove(null)}>
              Keep member
            </Button>
            <Button variant="danger" loading={savingEdit} onClick={() => void onConfirmDelete()}>
              Remove member
            </Button>
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
