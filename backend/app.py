import string
import random
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError
from database import get_db, SessionLocal
from models import Group, User, Event, Chore
from pydantic import BaseModel, Field
from datetime import date, datetime, timedelta, time
from typing import Annotated, Literal, Optional
from recurrence import has_occurrence, matches_rule, occurs_on, weekday
import socketio

# ── Socket.IO setup ──────────────────────────────────────────────────────────
# AsyncServer is required for ASGI (FastAPI/uvicorn)
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")

_app = FastAPI()

_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Wrap the FastAPI app so Socket.IO and HTTP share the same port
app = socketio.ASGIApp(sio, _app)

# ── Socket.IO events ─────────────────────────────────────────────────────────
@sio.event
async def connect(sid, environ):
    print(f"Client {sid} connected")

@sio.event
async def disconnect(sid):
    print(f"Client {sid} disconnected")

# Client joins a room identified by their group code. Reject codes that
# don't correspond to a real group so an attacker can't sit in an arbitrary
# room name waiting to snoop on broadcasts (e.g. a future regenerated code).
@sio.event
async def join_group(sid, data):
    group_code = data.get("group_code")
    if not group_code:
        return
    db = SessionLocal()
    try:
        group_exists = db.query(Group).filter(Group.code == group_code).first() is not None
    finally:
        db.close()
    if not group_exists:
        return
    await sio.enter_room(sid, group_code)
    print(f"Client {sid} joined room {group_code}")

@sio.event
async def leave_group(sid, data):
    group_code = data.get("group_code")
    if group_code:
        await sio.leave_room(sid, group_code)

# Helper — emit to every client in a group room
async def broadcast(group_code: str, event: str, data: dict):
    await sio.emit(event, data, room=group_code)

# ── Helper functions ──────────────────────────────────────────────────────────
def generate_group_code() -> str:
    characters = string.ascii_uppercase + string.digits
    return ''.join(random.choice(characters) for _ in range(5))

def generate_unique_code(db: Session) -> str:
    while True:
        code = generate_group_code()
        if not db.query(Group).filter(Group.code == code).first():
            return code

def verify_group_code(user_id: int, group_code: str, db: Session) -> User:
    """Fetch the user and confirm group_code is the one for their group, else 403/404."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    group = db.query(Group).filter(Group.id == user.group_id).first()
    if not group or group.code != group_code:
        raise HTTPException(status_code=403, detail="Invalid group code for this user")
    return user

def verify_chore_group_code(chore_id: int, group_code: str, db: Session) -> Chore:
    """Fetch the chore and confirm group_code is the one for its group, else 403/404."""
    chore = db.query(Chore).filter(Chore.id == chore_id).first()
    if not chore:
        raise HTTPException(status_code=404, detail="Chore not found")
    group = db.query(Group).filter(Group.id == chore.group_id).first()
    if not group or group.code != group_code:
        raise HTTPException(status_code=403, detail="Invalid group code for this chore")
    return chore

def event_json(event: Event) -> dict:
    repeat = None
    if event.repeat_freq:
        repeat = {
            "freq": event.repeat_freq,
            "interval": event.repeat_interval or 1,
            "days": event.repeat_days,
            "until": event.repeat_until,
        }
    return {
        "event_id": event.id,
        "title": event.title,
        "start_time": event.start_time,
        "end_time": event.end_time,
        "notes": event.notes,
        "user_id": event.user_id,
        "is_task": event.is_task,
        "repeat": repeat,
        "skips": event.repeat_skips or [],
    }

# ── Routes ────────────────────────────────────────────────────────────────────

@_app.get("/group/{group_code}")
def get_group(group_code: str, db: Session = Depends(get_db)):
    group = (
        db.query(Group)
        .options(joinedload(Group.users).joinedload(User.events))
        .filter(Group.code == group_code)
        .first()
    )
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    return {
        "group_id": group.id,
        "group_code": group.code,
        "users": [
            {
                "user_id": user.id,
                "name": user.name,
                "color": user.color,
                "events": [
                    event_json(event)
                    for event in user.events
                ],
            }
            for user in group.users
        ],
    }

@_app.post("/group")
def create_group(db: Session = Depends(get_db)):
    # generate_unique_code only checks-then-acts, so a concurrent request can still
    # grab the same code first; retry on the resulting unique-constraint violation.
    for _ in range(5):
        code = generate_unique_code(db)
        new_group = Group(code=code)
        db.add(new_group)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        db.refresh(new_group)
        return {"group_id": new_group.id, "group_code": new_group.code}
    raise HTTPException(status_code=500, detail="Could not generate a unique group code")

@_app.post("/group/{group_code}/regenerate-code")
async def regenerate_group_code(group_code: str, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    for _ in range(5):
        new_code = generate_unique_code(db)
        group.code = new_code
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            continue
        db.refresh(group)
        # Broadcast to the old room name with no code in the payload — anyone
        # in that room who isn't the requester (who gets the new code via this
        # HTTP response) should be treated as logged out, not handed the new
        # secret over a channel that never verified they were authorized.
        await broadcast(group_code, "group_code_changed", {})
        return {"group_id": group.id, "group_code": new_code}
    raise HTTPException(status_code=500, detail="Could not generate a unique group code")

@_app.delete("/group/{group_code}")
async def delete_group(group_code: str, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    db.delete(group)
    db.commit()

    await broadcast(group_code, "group_deleted", {})

    return "group deleted"

@_app.get("/group/{group_code}/members")
def get_group_members(group_code: str, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    users = db.query(User).filter(User.group_id == group.id).all()
    return {
        "users": [
            {"user_id": u.id, "name": u.name, "color": u.color}
            for u in users
        ]
    }

# ── Events ────────────────────────────────────────────────────────────────────

MAX_EVENT_SPAN_DAYS = 366

class Repeat(BaseModel):
    freq: Literal["daily", "weekly", "monthly", "yearly"]
    interval: int = Field(1, ge=1, le=99)
    days: Optional[list[Annotated[int, Field(ge=0, le=6)]]] = None  # weekly only, 0 = Sunday
    until: Optional[date] = None

class EventCreate(BaseModel):
    title: str = Field(..., max_length=200)
    start_time: datetime
    end_time: datetime
    is_task: bool = False
    notes: str | None = Field(None, max_length=2000)
    repeat: Optional[Repeat] = None

def set_repeat(event: Event, repeat: Optional[Repeat]) -> None:
    event.repeat_freq = repeat.freq if repeat else None
    event.repeat_interval = repeat.interval if repeat else None
    event.repeat_until = repeat.until if repeat else None
    event.repeat_days = None
    if repeat and repeat.freq == "weekly":
        event.repeat_days = sorted(set(repeat.days or [weekday(event.start_time.date())]))
    if not repeat:
        event.repeat_skips = None

def check_repeat(event: Event) -> None:
    """Reject a repeating event that spans days or would never appear."""
    first = event.start_time.date()
    if event.end_time.date() != first:
        raise HTTPException(status_code=400, detail="Repeating events must start and end on the same day")
    # Only a weekly rule can miss its own start date, and then by at most one interval.
    reach = 7 * (event.repeat_interval + 1) if event.repeat_freq == "weekly" else 1
    if not any(matches_rule(event, first + timedelta(days=n)) for n in range(reach)):
        raise HTTPException(status_code=400, detail="The repeat ends before the event first happens")

def check_occurrence(event: Event, occurrence: Optional[date]) -> date:
    if not event.repeat_freq:
        raise HTTPException(status_code=400, detail="This event does not repeat")
    if occurrence is None or not occurs_on(event, occurrence):
        raise HTTPException(status_code=400, detail="The event does not happen on this date")
    return occurrence

def skip_occurrence(event: Event, occurrence: date, db: Session) -> None:
    event.repeat_skips = sorted({*(event.repeat_skips or []), occurrence.isoformat()})
    if not has_occurrence(event):
        db.delete(event)

def split_into_days(start: datetime, end: datetime, is_task: bool) -> list[tuple[datetime, datetime]]:
    """Return one (start, end) pair per calendar day; events are stored per day."""
    current_day = start.date()
    last_day = end.date()

    if (last_day - current_day).days > MAX_EVENT_SPAN_DAYS:
        raise HTTPException(
            status_code=400,
            detail=f"Event span cannot exceed {MAX_EVENT_SPAN_DAYS} days",
        )

    days = []
    while current_day <= last_day:
        day_start = start if current_day == start.date() else datetime.combine(current_day, time.min)
        day_end = end if current_day == end.date() else datetime.combine(current_day, time.max)
        if is_task:
            day_start = datetime.combine(current_day, time.min)
            day_end = datetime.combine(current_day, time.max)
        days.append((day_start, day_end))
        current_day += timedelta(days=1)
    return days

@_app.post("/members/{user_id}/events")
async def add_event(user_id: int, event: EventCreate, group_code: str, db: Session = Depends(get_db)):
    user = verify_group_code(user_id, group_code, db)

    created_events = []

    if event.repeat:
        new_event = Event(
            title=event.title,
            start_time=event.start_time,
            end_time=event.end_time,
            notes=event.notes,
            user_id=user.id,
            is_task=event.is_task,
        )
        set_repeat(new_event, event.repeat)
        check_repeat(new_event)
        db.add(new_event)
        created_events.append(new_event)
        days = []
    else:
        days = split_into_days(event.start_time, event.end_time, event.is_task)

    for day_start, day_end in days:
        new_event = Event(
            title=event.title,
            start_time=day_start,
            end_time=day_end,
            notes=event.notes,
            user_id=user.id,
            is_task=event.is_task,
        )
        db.add(new_event)
        created_events.append(new_event)

    db.commit()
    for e in created_events:
        db.refresh(e)

    await broadcast(group_code, "refresh", {"reason": "event-added"})

    return [event_json(e) for e in created_events]

# Which dates of a repeating event a change applies to. "one" and "following"
# also need the date that was tapped, as `occurrence`.
Scope = Literal["one", "following", "all"]

@_app.delete("/members/{user_id}/events/{event_id}")
async def delete_event(
    user_id: int,
    event_id: int,
    group_code: str,
    scope: Scope = "all",
    occurrence: Optional[date] = None,
    db: Session = Depends(get_db),
):
    verify_group_code(user_id, group_code, db)
    event = db.query(Event).filter(Event.id == event_id, Event.user_id == user_id).with_for_update().first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    if scope == "all":
        db.delete(event)
    else:
        occurrence = check_occurrence(event, occurrence)
        if scope == "one":
            skip_occurrence(event, occurrence, db)
        elif has_occurrence(event, before=occurrence):
            event.repeat_until = occurrence - timedelta(days=1)
        else:
            db.delete(event)
    db.commit()

    await broadcast(group_code, "refresh", {"reason": "event-deleted"})

    return "event deleted"

class UpdateEvent(BaseModel):
    title: Optional[str] = Field(None, max_length=200)
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    is_task: Optional[bool] = None
    notes: Optional[str] = Field(None, max_length=2000)
    user_id: Optional[int] = None
    repeat: Optional[Repeat] = None

def detach_occurrence(event: Event, occurrence: date, scope: str, db: Session) -> Event:
    """Separate one date, or it and every later date, from a series.

    Returns the event the edit should be applied to.
    """
    skips = [d for d in event.repeat_skips or [] if d > occurrence.isoformat()]
    start_time = datetime.combine(occurrence, event.start_time.time())
    end_time = datetime.combine(occurrence, event.end_time.time())

    if scope == "following" and not has_occurrence(event, before=occurrence):
        # Nothing earlier would be left behind, so the series itself can change.
        event.start_time, event.end_time, event.repeat_skips = start_time, end_time, skips
        return event

    detached = Event(
        title=event.title,
        start_time=start_time,
        end_time=end_time,
        notes=event.notes,
        user_id=event.user_id,
        is_task=event.is_task,
    )
    if scope == "following":
        detached.repeat_freq = event.repeat_freq
        detached.repeat_interval = event.repeat_interval
        detached.repeat_days = event.repeat_days
        detached.repeat_until = event.repeat_until
        detached.repeat_skips = skips
        event.repeat_until = occurrence - timedelta(days=1)
    else:
        skip_occurrence(event, occurrence, db)
    db.add(detached)
    return detached

@_app.patch("/members/{user_id}/events/{event_id}")
async def update_event(
    user_id: int,
    event_id: int,
    payload: UpdateEvent,
    group_code: str,
    scope: Scope = "all",
    occurrence: Optional[date] = None,
    db: Session = Depends(get_db),
):
    user = verify_group_code(user_id, group_code, db)
    event = db.query(Event).filter(Event.id == event_id, Event.user_id == user_id).with_for_update().first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    update_data = payload.dict(exclude_unset=True, exclude={"repeat"})
    new_user_id = update_data.get("user_id")
    if new_user_id is not None:
        new_user = db.query(User).filter(User.id == new_user_id).first()
        if not new_user or new_user.group_id != user.group_id:
            raise HTTPException(status_code=400, detail="Target user must belong to the same group")

    if scope != "all":
        occurrence = check_occurrence(event, occurrence)
        event = detach_occurrence(event, occurrence, scope, db)
    elif event.repeat_freq and occurrence:
        # The times sent are for the date that was tapped. Keep the series'
        # first date and take only the time of day from them.
        for key in ("start_time", "end_time"):
            if update_data.get(key):
                if update_data[key].date() != occurrence:
                    raise HTTPException(status_code=400, detail="Moving to another date can't apply to all events")
                update_data[key] = datetime.combine(event.start_time.date(), update_data[key].time())

    for key, value in update_data.items():
        setattr(event, key, value)

    if "repeat" in payload.model_fields_set and scope != "one":
        set_repeat(event, payload.repeat)

    if event.repeat_freq:
        check_repeat(event)
        # Dates already removed or edited on their own move along with the series.
        moved = event.start_time.date() - occurrence if scope == "following" else None
        if moved and event.repeat_skips:
            event.repeat_skips = [(date.fromisoformat(d) + moved).isoformat() for d in event.repeat_skips]

    # As on create, an event that now crosses midnight is stored per day: this
    # event keeps the first day and each later day becomes a new event.
    elif event.start_time and event.end_time and event.end_time.date() > event.start_time.date():
        days = split_into_days(event.start_time, event.end_time, event.is_task)
        event.start_time, event.end_time = days[0]
        for day_start, day_end in days[1:]:
            db.add(Event(
                title=event.title,
                start_time=day_start,
                end_time=day_end,
                notes=event.notes,
                user_id=event.user_id,
                is_task=event.is_task,
            ))

    db.commit()
    db.refresh(event)

    await broadcast(group_code, "refresh", {"reason": "event-updated"})

    return event_json(event)

# ── Members ───────────────────────────────────────────────────────────────────

class AddUserRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    color: str = Field(..., max_length=30)

@_app.post("/group/{group_code}/members")
async def add_user(group_code: str, payload: AddUserRequest, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    new_user = User(name=payload.name, color=payload.color, group_id=group.id)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    await broadcast(group_code, "refresh", {"reason": "member-added"})

    return {
        "user_id": new_user.id,
        "name": new_user.name,
        "color": new_user.color,
        "group_id": new_user.group_id,
    }

@_app.delete("/members/{user_id}")
async def delete_member(user_id: int, group_code: str, db: Session = Depends(get_db)):
    user = verify_group_code(user_id, group_code, db)

    db.delete(user)
    db.commit()

    await broadcast(group_code, "refresh", {"reason": "member-deleted"})

    return "user deleted"

class UpdateUser(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    color: Optional[str] = Field(None, max_length=30)

@_app.patch("/group/{group_code}/members/{user_id}")
async def update_user(
    group_code: str, user_id: int, payload: UpdateUser, db: Session = Depends(get_db)
):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    user = db.query(User).filter(User.id == user_id, User.group_id == group.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found in this group")

    for key, value in payload.dict(exclude_unset=True).items():
        setattr(user, key, value)

    db.commit()
    db.refresh(user)

    await broadcast(group_code, "refresh", {"reason": "member-updated"})

    return {
        "user_id": user.id,
        "name": user.name,
        "color": user.color,
        "group_id": user.group_id,
    }

# ── Chores ────────────────────────────────────────────────────────────────────

class ChoreCreate(BaseModel):
    user_id: int
    title: str = Field(..., max_length=200)
    completed: bool = False

class ChoreToggle(BaseModel):
    completed: bool

@_app.get("/group/{group_code}/chores")
def get_chores(group_code: str, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    chores = db.query(Chore).filter(Chore.group_id == group.id).all()
    return [
        {
            "chore_id": c.id,
            "title": c.title,
            "completed": c.completed,
            "user_id": c.user_id,
            "group_id": c.group_id,
        }
        for c in chores
    ]

@_app.post("/group/{group_code}/chores")
async def add_chore(group_code: str, payload: ChoreCreate, db: Session = Depends(get_db)):
    group = db.query(Group).filter(Group.code == group_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    user = db.query(User).filter(User.id == payload.user_id, User.group_id == group.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found in this group")

    chore = Chore(
        title=payload.title,
        completed=payload.completed,
        user_id=payload.user_id,
        group_id=group.id,
    )
    db.add(chore)
    db.commit()
    db.refresh(chore)

    await broadcast(group_code, "refresh", {"reason": "chore-added"})

    return {
        "chore_id": chore.id,
        "title": chore.title,
        "completed": chore.completed,
        "user_id": chore.user_id,
        "group_id": chore.group_id,
    }

@_app.patch("/chores/{chore_id}")
async def toggle_chore(chore_id: int, payload: ChoreToggle, group_code: str, db: Session = Depends(get_db)):
    chore = verify_chore_group_code(chore_id, group_code, db)

    chore.completed = payload.completed
    db.commit()
    db.refresh(chore)

    await broadcast(group_code, "refresh", {"reason": "chore-toggled"})

    return {
        "chore_id": chore.id,
        "title": chore.title,
        "completed": chore.completed,
        "user_id": chore.user_id,
        "group_id": chore.group_id,
    }

@_app.delete("/chores/{chore_id}")
async def delete_chore(chore_id: int, group_code: str, db: Session = Depends(get_db)):
    chore = verify_chore_group_code(chore_id, group_code, db)

    db.delete(chore)
    db.commit()

    await broadcast(group_code, "refresh", {"reason": "chore-deleted"})

    return "chore deleted"