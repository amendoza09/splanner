import { useState, useEffect, useRef, useCallback } from 'react'
import { format, startOfWeek, endOfWeek, eachDayOfInterval, addWeeks, subWeeks } from 'date-fns';
import { layoutEvents, getCenteredScrollTop } from '../utils/calendar';
import { expandEvents } from '../utils/recurrence';

const HOUR_HEIGHT = 65;
const TOTAL_HOURS = 24;
// Left gutter holds hour labels; the seven day columns run to the screen edge.
const GRID_TEMPLATE = '36px repeat(7, 1fr)';
const MOBILE_MAX_VISIBLE_TASKS = 1;
const MAX_VISIBLE_TASKS = 2;
// How long the screen must go untouched before the view returns to the current time.
const IDLE_MS = 10 * 60 * 1000;

const WeeklyView = ({ members, selectedDate, onEventOpen, onSelectedEvent, onWeekChange, paused }) => {
  const [now, setNow] = useState(new Date());
  const [allDayExpanded, setAllDayExpanded] = useState(false);
  const [centerRequest, setCenterRequest] = useState({ smooth: false });
  const scrollRef = useRef(null);
  // Opening the view counts as activity, so a week picked from the month view stays put.
  const lastActivity = useRef(Date.now());

  const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const currentDate = format(new Date(), 'yyyy-MM-dd');
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  const nowTop = (minutesSinceMidnight / 60) * HOUR_HEIGHT;

  const weekDays = eachDayOfInterval({
    start: startOfWeek(selectedDate, { weekStartsOn: 0 }),
    end: endOfWeek(selectedDate, { weekStartsOn: 0 }),
  });

  const allEvents = members.flatMap(member =>
    expandEvents(member.events, weekDays).map(event => {
      const start = new Date(event.start_time);
      const end = new Date(event.end_time);
      return {
        id: event.event_id,
        title: event.title,
        start_time: start,
        end_time: end,
        startMinutes: start.getHours() * 60 + start.getMinutes(),
        endMinutes: end.getHours() * 60 + end.getMinutes(),
                member: member.name,
                color: member.color,
                notes: event.notes,
                is_task: event.is_task,
                user_id: member.user_id,
                repeat: event.repeat,
                occurrence: event.occurrence,
            };
        })
  );

  const tasksByDate = allEvents.filter(e => e.is_task).reduce((acc, task) => {
        const key = format(new Date(task.start_time), "yyyy-MM-dd");
        acc[key] = acc[key] || [];
        acc[key].push(task);
        return acc;
  }, {});

  const agendaEvents = allEvents.filter(e => !e.is_task).reduce((acc, event) => {
            const key = format(new Date(event.start_time), "yyyy-MM-dd");
            acc[key] = acc[key] || [];
            acc[key].push(event);
            return acc;
  }, {});

  const goToPreviousWeek = () => onWeekChange(subWeeks(selectedDate, 1));
  const goToNextWeek = () => onWeekChange(addWeeks(selectedDate, 1));

  const toggleAllDayExpanded = () => setAllDayExpanded((prev) => !prev);

  const renderTaskButton = (task) => (
    <button
      key={task.id}
      onClick={() => { onEventOpen(true); onSelectedEvent(task); }}
      className="w-full text-[12px] font-medium text-center rounded px-1 leading-5 truncate opacity-80 min-h-[35px] min-w-0 shadow-[0_1px_3px_rgba(0,0,0,0.2)]"
      style={{ backgroundColor: task.color }}
    >
      {task.title}
    </button>
  );

  const formatHour = (hour) => {
        if (hour === 0) return "12a";
        if (hour < 12) return `${hour}a`;
        if (hour === 12) return "12p";
        return `${hour - 12}p`;
  };

  const formatEventTime = (date) => {
        let h = date.getHours();
        const m = date.getMinutes();
        const p = h >= 12 ? 'p' : 'a';
        h = h % 12 || 12;
        return m === 0 ? `${h}${p}` : `${h}:${m.toString().padStart(2,'0')}${p}`;
  };

  // Runs on open and on every request, after any week change has rendered, so
  // the measured height already includes that week's all-day row.
  useEffect(() => {
    const el = scrollRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({
      top: getCenteredScrollTop(new Date(), HOUR_HEIGHT, el.clientHeight),
      behavior: centerRequest.smooth && !reduceMotion ? 'smooth' : 'auto',
    });
  }, [centerRequest]);

  const goToNow = useCallback((smooth) => {
    onWeekChange(new Date());
    setCenterRequest({ smooth });
  }, [onWeekChange]);

  // Listens on the window so that using the sidebar or a form counts too.
  useEffect(() => {
    const markActive = () => { lastActivity.current = Date.now(); };
    const events = ['pointerdown', 'wheel', 'keydown'];
    events.forEach(e => window.addEventListener(e, markActive, { capture: true, passive: true }));
    return () => events.forEach(e => window.removeEventListener(e, markActive, { capture: true }));
  }, []);

  // `now` ticks every minute, so an idle calendar keeps following the time.
  useEffect(() => {
    if (paused || Date.now() - lastActivity.current < IDLE_MS) return;
    goToNow(false);
  }, [now, paused, goToNow]);

  useEffect(() => {
        const interval = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(interval);
  }, []);

  const hasAnyTasks = weekDays.some(d => (tasksByDate[format(d, 'yyyy-MM-dd')] || []).length > 0);
  const hasMobileOverflow = weekDays.some(d => (tasksByDate[format(d, 'yyyy-MM-dd')] || []).length > MOBILE_MAX_VISIBLE_TASKS);
  const hasDesktopOverflow = weekDays.some(d => (tasksByDate[format(d, 'yyyy-MM-dd')] || []).length > MAX_VISIBLE_TASKS);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-white">

            {/* ── Sticky header ── */}
            <div className="sticky top-0 z-20 bg-white border-b border-gray-200">

                {/* Month label — reflects whichever week is currently shown */}
                <div className="relative flex items-center justify-center pt-1">
                    <button
                        onClick={goToPreviousWeek}
                        aria-label="Previous week"
                        className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 active:bg-gray-200 text-gray-500 text-base leading-none"
                        style={{ minHeight: 32, minWidth: 40 }}
                    >
                        ‹
                    </button>
                    <h2 className="w-20 text-center text-xs font-semibold text-gray-800">
                        {format(selectedDate, 'MMMM')}
                    </h2>
                    <button
                        onClick={goToNextWeek}
                        aria-label="Next week"
                        className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 active:bg-gray-200 text-gray-500 text-base leading-none"
                        style={{ minHeight: 32, minWidth: 40 }}
                    >
                        ›
                    </button>
                    <button
                        onClick={() => goToNow(true)}
                        className="absolute right-2 top-0.5 text-[11px] font-medium text-gray-600 px-2 rounded-full border border-gray-300 hover:bg-gray-100 active:bg-gray-200 transition-colors"
                        style={{ minHeight: 32, minWidth: 48 }}
                    >
                        Today
                    </button>
                </div>

                {/* Row 1: day letter + date number */}
                <div className="grid border-b border-gray-200 items-center" style={{ gridTemplateColumns: GRID_TEMPLATE }}>
                    <div />
                    {weekDays.map((day, i) => {
                        const dateKey = format(day, 'yyyy-MM-dd');
                        const isToday = dateKey === currentDate;
                        return (
                            <div key={dateKey} className="flex flex-col items-center py-1 gap-0.5">
                                <span className="text-[10px] text-gray-400 font-medium leading-none">
                                    {DAY_LETTERS[i]}
                                </span>
                                <span className={`text-sm w-6 h-6 flex items-center justify-center rounded-full font-medium leading-none
                                    ${isToday ? 'bg-[var(--red)] text-white' : 'text-gray-700'}`}>
                                    {format(day, 'd')}
                                </span>
                            </div>
                        );
                    })}
                </div>

                {/* Row 2: all-day tasks (only rendered if tasks exist this week) */}
                {hasAnyTasks && (
                    <div className="grid" style={{ gridTemplateColumns: GRID_TEMPLATE }}>
                        <div className="flex flex-col items-end justify-center pr-1">
                            <span className="text-[9px] text-gray-500 leading-none">all‑day</span>
                            {/* Single expand/collapse control for the whole all-day row */}
                            {hasMobileOverflow && (
                                <button
                                    onClick={toggleAllDayExpanded}
                                    aria-label="Show more all-day events"
                                    className="md:hidden self-center w-6 h-6 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 text-xs leading-none transition-colors"
                                    style={{ minHeight: 'unset', minWidth: 'unset' }}
                                >
                                    <span
                                        className={`inline-block transition-transform duration-300 ease-out ${allDayExpanded ? 'rotate-180' : ''}`}
                                    >
                                        ⌄
                                    </span>
                                </button>
                            )}
                            {hasDesktopOverflow && (
                                <button
                                    onClick={toggleAllDayExpanded}
                                    aria-label="Show more all-day events"
                                    className="hidden md:flex self-center w-6 h-6 items-center justify-center rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 text-xs leading-none transition-colors"
                                    style={{ minHeight: 'unset', minWidth: 'unset' }}
                                >
                                    <span
                                        className={`inline-block transition-transform duration-300 ease-out ${allDayExpanded ? 'rotate-180' : ''}`}
                                    >
                                        ⌄
                                    </span>
                                </button>
                            )}
                        </div>
                        {weekDays.map((day) => {
                            const dateKey = format(day, 'yyyy-MM-dd');
                            const tasks = tasksByDate[dateKey] || [];

                            const mobileCapped = tasks.slice(0, MOBILE_MAX_VISIBLE_TASKS);
                            const mobileExtra = tasks.slice(MOBILE_MAX_VISIBLE_TASKS);

                            const desktopCapped = tasks.slice(0, MAX_VISIBLE_TASKS);
                            const desktopExtra = tasks.slice(MAX_VISIBLE_TASKS);

                            return (
                                <div key={dateKey} className="flex flex-col gap-1 px-0.5 py-0.5 min-h-[30px] min-w-0">
                                    {/* Mobile: 1 task visible, rest reveal smoothly */}
                                    <div className="flex flex-col gap-0.5 md:hidden">
                                        {mobileCapped.map(renderTaskButton)}
                                        {mobileExtra.length > 0 && (
                                            <div
                                                className="grid overflow-hidden motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-out"
                                                style={{ gridTemplateRows: allDayExpanded ? '1fr' : '0fr' }}
                                            >
                                                <div className="flex flex-col gap-0.5 min-h-0 overflow-hidden">
                                                    {mobileExtra.map(renderTaskButton)}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Tablet/desktop: 2 tasks visible, rest reveal smoothly */}
                                    <div className="hidden md:flex md:flex-col gap-0.5">
                                        {desktopCapped.map(renderTaskButton)}
                                        {desktopExtra.length > 0 && (
                                            <div
                                                className="grid overflow-hidden motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-out"
                                                style={{ gridTemplateRows: allDayExpanded ? '1fr' : '0fr' }}
                                            >
                                                <div className="flex flex-col gap-0.5 min-h-0 overflow-hidden">
                                                    {desktopExtra.map(renderTaskButton)}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ── Scrollable time grid ── */}
            <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto no-scrollbar touch-pan-y overscroll-contain relative"
            >
                <div className="relative" style={{ height: TOTAL_HOURS * HOUR_HEIGHT }}>

                    {/* Hour lines */}
                    {Array.from({ length: TOTAL_HOURS }).map((_, hour) => (
                        <div
                            key={hour}
                            className="grid items-start"
                            style={{ gridTemplateColumns: GRID_TEMPLATE, height: HOUR_HEIGHT }}
                        >
                            {/* The first label has nothing above it to overlap, so it stays inside the scroll area */}
                            <div className={`text-[10px] text-gray-500 text-right pr-2 select-none ${hour === 0 ? '' : '-mt-2'}`}>
                                {formatHour(hour)}
                            </div>
                            {Array.from({ length: 7 }).map((_, d) => (
                                <div key={d} className="border-t border-gray-300 border-l border-l-gray-100 h-full" />
                            ))}
                        </div>
                    ))}

                    {/* Events layer */}
                    <div
                        className="absolute top-0 left-0 right-0 pointer-events-none"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: GRID_TEMPLATE,
                            height: TOTAL_HOURS * HOUR_HEIGHT,
                        }}
                    >
                        <div /> {/* gutter spacer */}
                        {weekDays.map((day) => {
                            const dateKey = format(day, 'yyyy-MM-dd');
                            const dayEvents = agendaEvents[dateKey] || [];
                            const laidOut = layoutEvents(dayEvents);
                            return (
                              <div key={dateKey} className="relative pointer-events-auto">
                                {laidOut.map((event) => {
                                  const top = (event.startMinutes / 60) * HOUR_HEIGHT;
                                  const height = Math.max(
                                    ((event.endMinutes - event.startMinutes) / 60) * HOUR_HEIGHT,20);
                                      return (
                                        <button
                                          key={event.id}
                                          onClick={() => { onEventOpen(true); onSelectedEvent(event); }}
                                          className="absolute rounded-md text-left overflow-hidden opacity-80 min-w-0 shadow-[0_1px_3px_rgba(0,0,0,0.2)]"
                                          style={{
                                            top, height,
                                            backgroundColor: event.color,
                                            width: `calc(${event.width * 100}% - 1px)`,
                                            left: `calc(${event.left * 100}% + 1px)`,
                                          }}
                                        >
                                          <div className="px-1 pt-0.5 min-w-0 w-full">
                                            <div className="text-[10px] font-semibold leading-tight text-center truncate min-w-0 w-full">
                                              {event.title}
                                            </div>
                                            {height > 28 && (
                                              <div className="text-[10px] leading-tight opacity-75 text-center truncate min-w-0 w-full">
                                                {formatEventTime(event.start_time)}
                                              </div>
                                            )}
                                          </div>
                                        </button>
                                        );
                                    })}
                                </div>
                            );
                        })}
                    </div>

                    {/* Current time line — only on today's column */}
                    <div
                        className="absolute top-0 left-0 right-0 pointer-events-none"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: GRID_TEMPLATE,
                            height: TOTAL_HOURS * HOUR_HEIGHT,
                        }}
                    >
                        <div />
                        {weekDays.map((day) => {
                            const dateKey = format(day, 'yyyy-MM-dd');
                            if (dateKey !== currentDate) return <div key={dateKey} />;
                            return (
                                <div key="now" className="relative">
                                    {/* dot */}
                                    <div
                                        className="absolute w-2.5 h-2.5 rounded-full bg-[var(--red)] -left-1"
                                        style={{ top: nowTop - 4 }}
                                    />
                                    {/* line */}
                                    <div
                                        className="absolute left-0 right-0 h-[1.5px] bg-[var(--red)]"
                                        style={{ top: nowTop }}
                                    />
                                </div>
                            );
                        })}
                    </div>

                </div>
            </div>
        </div>
  );
};

export default WeeklyView;