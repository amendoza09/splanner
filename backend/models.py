from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Boolean, Date, JSON
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()

class Group(Base):
    __tablename__ = "groups"
    
    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False)
    users = relationship("User", back_populates="group", cascade="all, delete-orphan")
    chores = relationship("Chore", back_populates="group", cascade="all, delete-orphan")
    
class User(Base):
    __tablename__ = "members"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    color = Column(String, nullable=False)
    group_id = Column(Integer, ForeignKey("groups.id"), nullable=False)
    
    group = relationship("Group", back_populates="users")
    events = relationship("Event", back_populates="user", cascade="all, delete-orphan")
    chores = relationship("Chore", back_populates="user", cascade="all, delete-orphan")
    
class Event(Base):
    __tablename__ = "events"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    start_time = Column(DateTime)
    end_time = Column(DateTime)
    notes = Column(String, nullable=True)
    user_id = Column(Integer, ForeignKey("members.id"), nullable=False)
    is_task = Column(Boolean, default = False, nullable=False)

    # A repeating event is one row; clients work out its dates from this rule.
    # start_time is the first date and repeat_freq is empty when it doesn't repeat.
    repeat_freq = Column(String(10), nullable=True)
    repeat_interval = Column(Integer, nullable=True)
    repeat_days = Column(JSON(none_as_null=True), nullable=True)
    repeat_until = Column(Date, nullable=True)
    repeat_skips = Column(JSON(none_as_null=True), nullable=True)

    user = relationship("User", back_populates="events")

class Chore(Base):
    __tablename__ = "chores"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    completed = Column(Boolean, default=False, nullable=False)
    user_id = Column(Integer, ForeignKey("members.id"), nullable=False)
    group_id = Column(Integer, ForeignKey("groups.id"), nullable=False)

    user = relationship("User", back_populates="chores")
    group = relationship("Group", back_populates="chores")