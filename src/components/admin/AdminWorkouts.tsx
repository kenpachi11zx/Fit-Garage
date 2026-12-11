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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#171719] border border-[#292929] rounded-lg w-full sm:w-fit overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`flex-1 sm:flex-none min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'plans' ? 'bg-[#E50914] text-[#F5F5F5]' : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
            }`}
          >
            Workout Plans ({plans.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('exercises')}
            className={`flex-1 sm:flex-none min-h-[40px] px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'exercises'
                ? 'bg-[#E50914] text-[#F5F5F5]'
                : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
            }`}
          >
            Exercise Library ({exercises.length})
          </button>
        </div>

        {tab === 'plans' && (
          <button
            type="button"
            onClick={openCreatePlan}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Workout Plan
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-sm text-[#A1A1AA] py-8">Loading workouts...</div>
      ) : tab === 'plans' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="p-6 bg-[#171719] border border-[#292929] rounded-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl font-bold uppercase text-[#F5F5F5]">
                      {plan.title}
                    </h3>
                    <p className="text-xs text-[#A1A1AA] mt-1">
                      {plan.goal} · {plan.difficulty} · {plan.duration_weeks} weeks ·{' '}
                      <span className="font-mono text-[#F5F5F5]">{plan.assigned_count ?? 0}</span> members
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAssignModal({ planId: plan.id, title: plan.title })}
                      title="Assign to Member"
                      className="p-1.5 text-[#A1A1AA] hover:text-[#F5F5F5] rounded-md hover:bg-[#090909] cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPlan(plan)}
                      title="Edit Plan"
                      className="p-1.5 text-[#A1A1AA] hover:text-[#F5F5F5] rounded-md hover:bg-[#090909] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(plan)}
                      title="Delete Plan"
                      className="p-1.5 text-[#A1A1AA] hover:text-red-400 rounded-md hover:bg-[#090909] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#D4D4D8] mt-3">{plan.description}</p>

                <div className="mt-4 border-t border-[#292929] pt-3 space-y-2">
                  {plan.exercises.slice(0, 6).map((ex, idx) => (
                    <div
                      key={`${ex.exercise_id}-${idx}`}
                      className="flex items-center justify-between text-xs py-1"
                    >
                      <span className="text-[#F5F5F5]">
                        <span className="text-[#E50914] font-medium">{ex.day_of_week}</span> ·{' '}
                        {ex.exercise_name}
                      </span>
                      <span className="font-mono text-[#A1A1AA] tabular-nums">
                        {ex.sets} × {ex.reps}
                      </span>
                    </div>
                  ))}
                  {plan.exercises.length > 6 && (
                    <div className="text-xs text-[#71717A]">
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
            className="lg:col-span-4 p-5 bg-[#171719] border border-[#292929] rounded-xl space-y-4 h-fit"
          >
            <h3 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">Add Exercise</h3>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Exercise Name *</label>
              <input
                type="text"
                required
                value={newEx.name}
                onChange={(e) => setNewEx({ ...newEx, name: e.target.value })}
                placeholder="Bulgarian Split Squat"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Muscle Group *</label>
              <input
                type="text"
                required
                value={newEx.muscleGroup}
                onChange={(e) => setNewEx({ ...newEx, muscleGroup: e.target.value })}
                placeholder="Quads & Glutes"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Equipment</label>
              <input
                type="text"
                value={newEx.equipment}
                onChange={(e) => setNewEx({ ...newEx, equipment: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Form Cues</label>
              <textarea
                rows={3}
                value={newEx.instructions}
                onChange={(e) => setNewEx({ ...newEx, instructions: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
            >
              Add to Library
            </button>
          </form>

          <div className="lg:col-span-8 bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
            <div className="md:hidden divide-y divide-[#292929]/70">
              {exercises.map((ex) => (
                <div key={ex.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#F5F5F5]">{ex.name}</div>
                    <div className="text-xs text-[#D4D4D8] mt-1">
                      {ex.muscle_group} · <span className="text-[#A1A1AA]">{ex.equipment}</span>
                    </div>
                    {ex.instructions && (
                      <div className="text-xs text-[#A1A1AA] mt-1 line-clamp-2">
                        {ex.instructions}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteExercise(ex.id)}
                    aria-label={`Remove ${ex.name}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#A1A1AA] hover:text-red-400 rounded-lg hover:bg-[#090909] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Exercise</th>
                    <th className="py-3 px-4 font-medium">Muscle Group</th>
                    <th className="py-3 px-4 font-medium">Equipment</th>
                    <th className="py-3 px-4 font-medium text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#292929]/70">
                  {exercises.map((ex) => (
                    <tr key={ex.id} className="hover:bg-[#090909]/50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#F5F5F5]">{ex.name}</div>
                        {ex.instructions && (
                          <div className="text-xs text-[#A1A1AA] mt-0.5 line-clamp-1">
                            {ex.instructions}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#D4D4D8]">{ex.muscle_group}</td>
                      <td className="py-3 px-4 text-xs text-[#A1A1AA]">{ex.equipment}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteExercise(ex.id)}
                          className="p-1.5 text-[#A1A1AA] hover:text-red-400 cursor-pointer"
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
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Plan Title *</label>
              <input
                type="text"
                required
                value={planForm.title}
                onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Goal</label>
              <input
                type="text"
                value={planForm.goal}
                onChange={(e) => setPlanForm({ ...planForm, goal: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Difficulty</label>
              <select
                value={planForm.difficulty}
                onChange={(e) => setPlanForm({ ...planForm, difficulty: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="All Levels">All Levels</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Duration (Weeks)
              </label>
              <input
                type="number"
                min={1}
                value={planForm.durationWeeks}
                onChange={(e) => setPlanForm({ ...planForm, durationWeeks: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Description</label>
            <textarea
              rows={2}
              value={planForm.description}
              onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="pt-2 border-t border-[#292929]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-[#F5F5F5]">Weekly Exercise Schedule</span>
              <button
                type="button"
                onClick={addExerciseRow}
                className="text-xs font-semibold text-[#E50914] hover:text-[#FF252F] cursor-pointer"
              >
                + Add Exercise Row
              </button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {planForm.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-[#090909] p-2.5 rounded-lg border border-[#292929]"
                >
                  <select
                    value={row.dayOfWeek}
                    onChange={(e) => {
                      const next = [...planForm.rows];
                      next[idx].dayOfWeek = e.target.value;
                      setPlanForm({ ...planForm, rows: next });
                    }}
                    className="col-span-2 sm:col-span-3 min-h-[40px] px-2 py-1.5 bg-[#171719] border border-[#292929] rounded text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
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
                    className="col-span-2 sm:col-span-4 min-h-[40px] px-2 py-1.5 bg-[#171719] border border-[#292929] rounded text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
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
                    className="col-span-1 sm:col-span-2 min-h-[40px] px-2 py-1.5 bg-[#171719] border border-[#292929] rounded text-xs font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                  <div className="col-span-1 sm:col-span-3 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={row.reps}
                      onChange={(e) => {
                        const next = [...planForm.rows];
                        next[idx].reps = e.target.value;
                        setPlanForm({ ...planForm, rows: next });
                      }}
                      placeholder="Reps"
                      className="w-full min-h-[40px] px-2 py-1.5 bg-[#171719] border border-[#292929] rounded text-xs font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPlanForm({
                          ...planForm,
                          rows: planForm.rows.filter((_, i) => i !== idx),
                        });
                      }}
                      aria-label="Remove exercise row"
                      className="min-w-[38px] min-h-[40px] text-[#A1A1AA] hover:text-red-400 flex items-center justify-center rounded hover:bg-[#171719] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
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
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Select Member *</label>
            <select
              required
              value={assignMemberId}
              onChange={(e) => setAssignMemberId(e.target.value)}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="">Choose member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.member_code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAssignModal(null)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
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
