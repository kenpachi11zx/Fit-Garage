import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, UserPlus, Dumbbell, Upload } from 'lucide-react';
import type { MemberRow, TrainerProfile } from '../../types.ts';
import { apiRequest, readFileAsDataUrl } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

export function AdminTrainers() {
  const { showSuccess, showError } = useToast();
  const [trainers, setTrainers] = useState<TrainerProfile[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TrainerProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TrainerProfile | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    specialization: '',
    qualifications: '',
    experienceYears: '5',
    bio: '',
    photoUrl: '',
    availabilitySchedule: 'Mon-Sat · 06:00 - 18:00',
    isAvailable: true,
    isFeatured: true,
  });

  const [assignForm, setAssignForm] = useState({ memberId: '', trainerId: '', notes: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, mRes] = await Promise.all([
        apiRequest<{ trainers: TrainerProfile[] }>('/api/admin/trainers'),
        apiRequest<{ items: MemberRow[] }>('/api/admin/members?limit=50'),
      ]);
      setTrainers(tRes.trainers);
      setMembers(mRes.items);
    } catch (err: any) {
      showError(err.message || 'Failed to load trainers.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm({
      fullName: '',
      specialization: '',
      qualifications: '',
      experienceYears: '5',
      bio: '',
      photoUrl: '',
      availabilitySchedule: 'Mon-Sat · 06:00 - 18:00',
      isAvailable: true,
      isFeatured: true,
    });
    setModalOpen(true);
  }

  function openEdit(t: TrainerProfile) {
    setEditing(t);
    setForm({
      fullName: t.full_name,
      specialization: t.specialization,
      qualifications: t.qualifications,
      experienceYears: String(t.experience_years),
      bio: t.bio,
      photoUrl: t.photo_url,
      availabilitySchedule: t.availability_schedule,
      isAvailable: Boolean(t.is_available),
      isFeatured: Boolean(t.is_featured),
    });
    setModalOpen(true);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setForm((f) => ({ ...f, photoUrl: dataUrl }));
    } catch (err: any) {
      showError(err.message || 'Failed to read photo.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...form,
        experienceYears: Number(form.experienceYears),
      };
      if (editing) {
        await apiRequest(`/api/admin/trainers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showSuccess('Trainer profile updated.');
      } else {
        await apiRequest('/api/admin/trainers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showSuccess('Trainer added.');
      }
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to save trainer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/trainers/${deleteTarget.id}`, { method: 'DELETE' });
      showSuccess('Trainer removed.');
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to delete trainer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/trainers/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(assignForm.memberId),
          trainerId: Number(assignForm.trainerId),
          notes: assignForm.notes,
        }),
      });
      showSuccess('Trainer assigned to member.');
      setAssignOpen(false);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to assign trainer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F2F2EC]">
            Trainer Management
          </h2>
          <p className="text-sm text-[#9DA5A8]">
            Trainers are managed centrally by Admin and assigned directly to members.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#F2F2EC] bg-[#191E20] border border-[#2A3134] rounded-lg hover:border-[#424B4F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Assign Trainer
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Trainer
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[#9DA5A8] py-8">Loading trainers...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {trainers.map((t) => (
            <div
              key={t.id}
              className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#101314] overflow-hidden relative">
                {t.photo_url ? (
                  <img
                    src={t.photo_url}
                    alt={t.full_name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#7D8689]">
                    <Dumbbell className="w-10 h-10" />
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                        {t.full_name}
                      </h3>
                      <p className="text-sm text-[#C7F36B] font-medium">{t.specialization}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 text-[#9DA5A8] hover:text-[#F2F2EC] rounded-md hover:bg-[#101314] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="p-1.5 text-[#9DA5A8] hover:text-red-400 rounded-md hover:bg-[#101314] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#9DA5A8] mt-2">
                    {t.experience_years} yrs · {t.qualifications}
                  </p>
                  <p className="text-sm text-[#C4CBC9] mt-3 leading-relaxed">{t.bio}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#2A3134] flex items-center justify-between text-xs text-[#9DA5A8]">
                  <span>{t.is_available ? 'Available' : 'Unavailable'}</span>
                  <span className="font-mono tabular-nums text-[#F2F2EC]">
                    {t.assigned_members_count ?? 0} assigned members
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Trainer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Trainer Profile' : 'Add Trainer'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Specialization *
              </label>
              <input
                type="text"
                required
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                placeholder="Strength & Conditioning"
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Qualifications *
              </label>
              <input
                type="text"
                required
                value={form.qualifications}
                onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                placeholder="NSCA-CSCS, USAW-L1"
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Experience (Years)
              </label>
              <input
                type="number"
                min={0}
                value={form.experienceYears}
                onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
              Availability Schedule
            </label>
            <input
              type="text"
              value={form.availabilitySchedule}
              onChange={(e) => setForm({ ...form, availabilitySchedule: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Bio</label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
              Trainer Photograph (Upload or URL)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-lg hover:border-[#424B4F] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={form.photoUrl.startsWith('data:') ? 'Uploaded photo ready' : form.photoUrl}
                onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                placeholder="/src/assets/images/... or https://..."
                className="flex-1 px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-[#C4CBC9]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
              />
              Available for member assignments
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
              />
              Feature on public homepage
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Trainer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Trainer Modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign Trainer to Member"
        maxWidth="md"
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Member *</label>
            <select
              required
              value={assignForm.memberId}
              onChange={(e) => setAssignForm({ ...assignForm, memberId: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            >
              <option value="">Choose member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.member_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Trainer *</label>
            <select
              required
              value={assignForm.trainerId}
              onChange={(e) => setAssignForm({ ...assignForm, trainerId: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            >
              <option value="">Choose trainer...</option>
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name} — {t.specialization}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Coaching Notes</label>
            <input
              type="text"
              value={assignForm.notes}
              onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
              placeholder="Focus on squat mechanics and conditioning"
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAssignOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              Assign Trainer
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Remove Trainer"
        description={`Remove ${deleteTarget?.full_name} from the Fit Garage trainer roster?`}
      />
    </div>
  );
}
