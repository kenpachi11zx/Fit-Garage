import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, UserPlus } from 'lucide-react';
import type { ExerciseItem, MemberRow, WorkoutPlan } from '../../types.ts';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface DraftExerciseRow {
  exerciseId: string;
  dayOfWeek: string;
  sets: string;
  reps: string;
  restSeconds: string;
  notes: string;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function AdminWorkouts() {
  const { showSuccess, showError } = useToast();
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [tab, setTab] = useState<'plans' | 'exercises'>('plans');
  const [loading, setLoading] = useState(true);

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutPlan | null>(null);
  const [assignModal, setAssignModal] = useState<{ planId: number; title: string } | null>(null);
  const [assignMemberId, setAssignMemberId] = useState('');
  const [busy, setBusy] = useState(false);

  const [planForm, setPlanForm] = useState({
    title: '',
    goal: 'Strength & Hypertrophy',
    difficulty: 'Intermediate',
    durationWeeks: '8',
    description: '',
    rows: [] as DraftExerciseRow[],
  });

  const [newEx, setNewEx] = useState({
    name: '',
    muscleGroup: '',
    equipment: 'Barbell',
    instructions: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, mRes] = await Promise.all([
        apiRequest<{ plans: WorkoutPlan[]; exercises: ExerciseItem[] }>('/api/admin/workouts'),
        apiRequest<{ items: MemberRow[] }>('/api/admin/members?limit=50'),
      ]);
      setPlans(wRes.plans);
      setExercises(wRes.exercises);
      setMembers(mRes.items);
    } catch (err: any) {
      showError(err.message || 'Failed to load workouts.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreatePlan() {
    setEditingPlan(null);
    setPlanForm({
      title: '',
      goal: 'Strength & Conditioning',
      difficulty: 'Intermediate',
      durationWeeks: '8',
      description: '',
      rows: exercises[0]
        ? [
            {
              exerciseId: String(exercises[0].id),
              dayOfWeek: 'Monday',
              sets: '4',
              reps: '6-8',
              restSeconds: '120',
              notes: '',
            },
          ]
        : [],
    });
    setPlanModalOpen(true);
  }

  function openEditPlan(plan: WorkoutPlan) {
    setEditingPlan(plan);
    setPlanForm({
      title: plan.title,
      goal: plan.goal,
      difficulty: plan.difficulty,
      durationWeeks: String(plan.duration_weeks),
      description: plan.description,
      rows: plan.exercises.map((e) => ({
        exerciseId: String(e.exercise_id),
        dayOfWeek: e.day_of_week,
        sets: String(e.sets),
        reps: e.reps,
        restSeconds: String(e.rest_seconds),
        notes: e.notes || '',
      })),
    });
    setPlanModalOpen(true);
  }

  function addExerciseRow() {
    if (!exercises[0]) return;
    setPlanForm((f) => ({
      ...f,
      rows: [
        ...f.rows,
        {
          exerciseId: String(exercises[0].id),
          dayOfWeek: 'Monday',
          sets: '3',
          reps: '8-10',
          restSeconds: '90',
          notes: '',
        },
      ],
    }));
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        title: planForm.title,
        goal: planForm.goal,
        difficulty: planForm.difficulty,
        durationWeeks: Number(planForm.durationWeeks),
        description: planForm.description,
        exercises: planForm.rows.map((r) => ({
          exerciseId: Number(r.exerciseId),
          dayOfWeek: r.dayOfWeek,
          sets: Number(r.sets),
          reps: r.reps,
          restSeconds: Number(r.restSeconds),
          notes: r.notes,
        })),
      };
      if (editingPlan) {
        await apiRequest(`/api/admin/workouts/${editingPlan.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showSuccess('Workout plan updated.');
      } else {
        await apiRequest('/api/admin/workouts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showSuccess('Workout plan created.');
      }
      setPlanModalOpen(false);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to save workout plan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlan() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/workouts/${deleteTarget.id}`, { method: 'DELETE' });
      showSuccess('Workout plan deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to delete workout plan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!assignModal || !assignMemberId) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/workouts/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(assignMemberId),
          workoutPlanId: assignModal.planId,
        }),
      });
      showSuccess('Workout plan assigned to member.');
      setAssignModal(null);
      setAssignMemberId('');
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to assign workout.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateExercise(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/exercises', {
        method: 'POST',
        body: JSON.stringify(newEx),
      });
      showSuccess('Exercise added.');
      setNewEx({ name: '', muscleGroup: '', equipment: 'Barbell', instructions: '' });
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to add exercise.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteExercise(id: number) {
    try {
      await apiRequest(`/api/admin/exercises/${id}`, { method: 'DELETE' });
      showSuccess('Exercise removed.');
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to remove exercise.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#191E20] border border-[#2A3134] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`px-4 py-1.5 text-sm font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'plans' ? 'bg-[#C7F36B] text-[#101314]' : 'text-[#9DA5A8] hover:text-[#F2F2EC]'
            }`}
          >
            Workout Plans ({plans.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('exercises')}
            className={`px-4 py-1.5 text-sm font-semibold rounded-md cursor-pointer transition-colors ${
              tab === 'exercises'
                ? 'bg-[#C7F36B] text-[#101314]'
                : 'text-[#9DA5A8] hover:text-[#F2F2EC]'
            }`}
          >
            Exercise Library ({exercises.length})
          </button>
        </div>

        {tab === 'plans' && (
          <button
            type="button"
            onClick={openCreatePlan}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Workout Plan
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-sm text-[#9DA5A8] py-8">Loading workouts...</div>
      ) : tab === 'plans' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="p-6 bg-[#191E20] border border-[#2A3134] rounded-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                      {plan.title}
                    </h3>
                    <p className="text-xs text-[#9DA5A8] mt-1">
                      {plan.goal} · {plan.difficulty} · {plan.duration_weeks} weeks ·{' '}
                      <span className="font-mono text-[#F2F2EC]">{plan.assigned_count ?? 0}</span> members
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAssignModal({ planId: plan.id, title: plan.title })}
                      title="Assign to Member"
                      className="p-1.5 text-[#9DA5A8] hover:text-[#F2F2EC] rounded-md hover:bg-[#101314] cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPlan(plan)}
                      title="Edit Plan"
                      className="p-1.5 text-[#9DA5A8] hover:text-[#F2F2EC] rounded-md hover:bg-[#101314] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(plan)}
                      title="Delete Plan"
                      className="p-1.5 text-[#9DA5A8] hover:text-red-400 rounded-md hover:bg-[#101314] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#C4CBC9] mt-3">{plan.description}</p>

                <div className="mt-4 border-t border-[#2A3134] pt-3 space-y-2">
                  {plan.exercises.slice(0, 6).map((ex, idx) => (
                    <div
                      key={`${ex.exercise_id}-${idx}`}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span className="text-[#F2F2EC]">
                        <span className="text-[#C7F36B] font-medium">{ex.day_of_week}</span> ·{' '}
                        {ex.exercise_name}
                      </span>
                      <span className="font-mono text-[#9DA5A8] tabular-nums">
                        {ex.sets} × {ex.reps}
                      </span>
                    </div>
                  ))}
                  {plan.exercises.length > 6 && (
                    <div className="text-xs text-[#7D8689]">
                      +{plan.exercises.length - 6} more exercises in routine
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateExercise}
            className="lg:col-span-4 p-5 bg-[#191E20] border border-[#2A3134] rounded-xl space-y-4 h-fit"
          >
            <h3 className="font-display text-xl font-bold uppercase text-[#F2F2EC]">Add Exercise</h3>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Exercise Name *</label>
              <input
                type="text"
                required
                value={newEx.name}
                onChange={(e) => setNewEx({ ...newEx, name: e.target.value })}
                placeholder="Bulgarian Split Squat"
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Muscle Group *</label>
              <input
                type="text"
                required
                value={newEx.muscleGroup}
                onChange={(e) => setNewEx({ ...newEx, muscleGroup: e.target.value })}
                placeholder="Quads & Glutes"
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Equipment</label>
              <input
                type="text"
                value={newEx.equipment}
                onChange={(e) => setNewEx({ ...newEx, equipment: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Form Cues</label>
              <textarea
                rows={3}
                value={newEx.instructions}
                onChange={(e) => setNewEx({ ...newEx, instructions: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              Add to Library
            </button>
          </form>

          <div className="lg:col-span-8 bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#9DA5A8] border-b border-[#2A3134]">
                <tr>
                  <th className="py-3 px-4 font-medium">Exercise</th>
                  <th className="py-3 px-4 font-medium">Muscle Group</th>
                  <th className="py-3 px-4 font-medium">Equipment</th>
                  <th className="py-3 px-4 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A3134]/70">
                {exercises.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#101314]/50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F2F2EC]">{ex.name}</div>
                      {ex.instructions && (
                        <div className="text-xs text-[#9DA5A8] mt-0.5 line-clamp-1">
                          {ex.instructions}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#C4CBC9]">{ex.muscle_group}</td>
                    <td className="py-3 px-4 text-xs text-[#9DA5A8]">{ex.equipment}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteExercise(ex.id)}
                        className="p-1.5 text-[#9DA5A8] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Workout Plan Builder Modal */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? 'Edit Workout Plan' : 'Create Workout Plan'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Plan Title *</label>
              <input
                type="text"
                required
                value={planForm.title}
                onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Goal</label>
              <input
                type="text"
                value={planForm.goal}
                onChange={(e) => setPlanForm({ ...planForm, goal: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Difficulty</label>
              <select
                value={planForm.difficulty}
                onChange={(e) => setPlanForm({ ...planForm, difficulty: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="All Levels">All Levels</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Duration (Weeks)
              </label>
              <input
                type="number"
                min={1}
                value={planForm.durationWeeks}
                onChange={(e) => setPlanForm({ ...planForm, durationWeeks: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Description</label>
            <textarea
              rows={2}
              value={planForm.description}
              onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>

          <div className="pt-2 border-t border-[#2A3134]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-[#F2F2EC]">Weekly Exercise Schedule</span>
              <button
                type="button"
                onClick={addExerciseRow}
                className="text-xs font-semibold text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
              >
                + Add Exercise Row
              </button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {planForm.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-[#101314] p-2.5 rounded-lg border border-[#2A3134]"
                >
                  <select
                    value={row.dayOfWeek}
                    onChange={(e) => {
                      const next = [...planForm.rows];
                      next[idx].dayOfWeek = e.target.value;
                      setPlanForm({ ...planForm, rows: next });
                    }}
                    className="col-span-3 px-2 py-1.5 bg-[#191E20] border border-[#2A3134] rounded text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={row.exerciseId}
                    onChange={(e) => {
                      const next = [...planForm.rows];
                      next[idx].exerciseId = e.target.value;
                      setPlanForm({ ...planForm, rows: next });
                    }}
                    className="col-span-4 px-2 py-1.5 bg-[#191E20] border border-[#2A3134] rounded text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={row.sets}
                    onChange={(e) => {
                      const next = [...planForm.rows];
                      next[idx].sets = e.target.value;
                      setPlanForm({ ...planForm, rows: next });
                    }}
                    placeholder="Sets"
                    className="col-span-2 px-2 py-1.5 bg-[#191E20] border border-[#2A3134] rounded text-xs font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  />
                  <input
                    type="text"
                    value={row.reps}
                    onChange={(e) => {
                      const next = [...planForm.rows];
                      next[idx].reps = e.target.value;
                      setPlanForm({ ...planForm, rows: next });
                    }}
                    placeholder="Reps"
                    className="col-span-2 px-2 py-1.5 bg-[#191E20] border border-[#2A3134] rounded text-xs font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPlanForm({
                        ...planForm,
                        rows: planForm.rows.filter((_, i) => i !== idx),
                      });
                    }}
                    className="col-span-1 text-[#9DA5A8] hover:text-red-400 flex justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Workout Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Workout Modal */}
      <Modal
        open={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title="Assign Workout Plan"
        subtitle={assignModal?.title}
        maxWidth="md"
      >
        <form onSubmit={handleAssignPlan} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Select Member *</label>
            <select
              required
              value={assignMemberId}
              onChange={(e) => setAssignMemberId(e.target.value)}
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
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAssignModal(null)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              Assign Plan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeletePlan}
        loading={busy}
        title="Delete Workout Plan"
        description={`Delete "${deleteTarget?.title}"? This will remove the plan and unassign it from members.`}
      />
    </div>
  );
}
