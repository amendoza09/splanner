import { useState } from 'react';
import { format } from 'date-fns';
import { addEventToUser } from '../api';
import { NO_REPEAT, formToRepeat, repeatError } from '../utils/recurrence';
import RepeatPicker from './RepeatPicker';

const AddEvent = ({ isOpen, onClose, members, groupCode, onNewEvent }) => {
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [selectedMember, setSelectedMember] = useState(null);
  const [notes, setNotes] = useState("");
  const [isTask, setIsTask] = useState(false);
  const [taskStartDate, setTaskStartDate] = useState("");
  const [taskEndDate, setTaskEndDate] = useState("");
  const [repeat, setRepeat] = useState(NO_REPEAT);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const resetForm = () => {
    setSelectedMember(null); setTitle(""); setIsTask(false);
    setStartTime(""); setEndTime(""); setTaskStartDate(""); setTaskEndDate(""); setNotes("");
    setRepeat(NO_REPEAT);
  };

  const startKey = isTask ? taskStartDate : startTime.slice(0, 10);

  const handleSubmit = async () => {
    if (submitting) return;
    if (isTask && new Date(taskEndDate) < new Date(taskStartDate)) { alert("End date before start"); return; }
    if (!isTask && new Date(endTime) < new Date(startTime)) { alert("End time before start"); return; }
    const lastDay = taskEndDate || taskStartDate;
    if (isTask && (new Date(lastDay) - new Date(taskStartDate)) / 86400000 > 366) {
      alert("All-day events can span at most 366 days"); return;
    }
    const repeatProblem = repeatError(repeat, startKey, isTask ? lastDay : endTime.slice(0, 10));
    if (repeatProblem) { alert(repeatProblem); return; }
    try {
      setSubmitting(true);
      await addEventToUser(groupCode, selectedMember.user_id, {
        title,
        is_task: isTask,
        start_time: isTask ? `${taskStartDate}T00:00:00` : `${startTime}:00`,
        end_time: isTask ? `${lastDay}T23:59:59` : `${endTime}:00`,
        notes,
        repeat: formToRepeat(repeat, startKey),
      });
      resetForm(); onNewEvent(); onClose();
    } catch (e) {
      console.error("Error making new event", e);
      alert("Could not create this event");
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = title && selectedMember &&
    (isTask ? taskStartDate : (startTime && endTime));

  return (
    <div className="sheet-backdrop fixed inset-0 bg-black/60 flex flex-col justify-end z-50">
      <div className="sheet-panel bg-white rounded-t-2xl p-5 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">New Event</h2>
          <button onClick={() => { resetForm(); onClose(); }} disabled={submitting} className="text-gray-400 text-xl w-10 h-10 flex items-center justify-center disabled:opacity-40">✕</button>
        </div>

        {/* Member selector */}
        <div className="flex flex-wrap gap-2">
          {members.map((member) => (
            <button
              key={member.user_id}
              className={`px-3 h-9 rounded-full text-sm font-medium transition-[background-color,box-shadow] duration-150
                ${selectedMember?.user_id === member.user_id ? 'ring-2 ring-offset-1 ring-gray-500 shadow' : ''}`}
              style={{ backgroundColor: selectedMember?.user_id === member.user_id ? member.color : '#e5e7eb', color: '#111' }}
              onClick={() => setSelectedMember(member)}
            >
              {member.name}
            </button>
          ))}
        </div>

        <input
          type="text" placeholder="Title"
          className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
          onChange={(e) => setTitle(e.target.value)}
        />

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={isTask} onChange={(e) => setIsTask(e.target.checked)}
            className="w-5 h-5 accent-black" />
          Task (all-day)
        </label>

        {isTask ? (
          <>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">Date</label>
              <input type="date"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
                value={taskStartDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setTaskStartDate(val);
                  if (taskEndDate && taskEndDate < val) setTaskEndDate("");
                }}
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">End date (optional)</label>
              <input type="date"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
                min={taskStartDate}
                value={taskEndDate}
                onChange={(e) => setTaskEndDate(e.target.value)}
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">Start</label>
              <input type="datetime-local"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
                value={startTime} 
                onChange={(e) => {
                const val = e.target.value;
                setStartTime(val);
                // Auto-set end time to 1 hour after start
                if (val) {
                  const start = new Date(val);
                  start.setHours(start.getHours() + 1);
                  const padded = format(start, "yyyy-MM-dd'T'HH:mm");
                  setEndTime(padded);
                }
              }}
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-1 block">End</label>
              <input type="datetime-local"
                className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
                min={startTime}
                value={endTime} 
                onChange={(e) => {
                  const val = e.target.value;
                  if (startTime && new Date(val) <= new Date(startTime)) return; // block invalid
                  setEndTime(val);
                }}
              />
            </div>
          </>
        )}

        <RepeatPicker value={repeat} onChange={setRepeat} startKey={startKey} />

        <input
          type="text" placeholder="Notes (optional)"
          className="border border-gray-300 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-blue-400"
          onChange={(e) => setNotes(e.target.value)}
        />

        <button
          onClick={handleSubmit} disabled={!canSubmit || submitting}
          className="w-full py-3 rounded-xl bg-[var(--green)] font-semibold disabled:opacity-40 disabled:shadow-none shadow-md active:scale-[0.97] transition-transform duration-150 flex items-center justify-center gap-2"
        >
          {submitting && (
            <span className="w-4 h-4 rounded-full border-2 border-black/20 border-t-black animate-spin" aria-hidden="true" />
          )}
          {submitting ? "Creating…" : "Create"}
        </button>
      </div>
    </div>
  );
};

export default AddEvent;