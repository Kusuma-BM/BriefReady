
import enum

from sqlalchemy import Boolean, Column, DateTime, Enum, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base


class UserRole(str, enum.Enum):
    CUSTOMER = "customer"
    DEVELOPER = "developer"


class ProjectStatus(str, enum.Enum):
    OPEN = "Open"
    ASSIGNED = "Assigned"
    CLARIFICATION = "Clarification"
    BRIEF_APPROVED = "Brief Approved"
    IN_PROGRESS = "In Progress"
    DELIVERED = "Delivered"
    COMPLETED = "Completed"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    developer_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    preferred_language = Column(String(32), nullable=False, default="auto")
    status = Column(
        Enum(
            ProjectStatus,
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
            native_enum=False,
            length=32,
        ),
        nullable=False,
        default=ProjectStatus.OPEN,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    customer = relationship("User", foreign_keys=[customer_id])
    developer = relationship("User", foreign_keys=[developer_id])
    brief = relationship(
        "ProjectBrief",
        back_populates="project",
        uselist=False,
        cascade="all, delete-orphan",
    )
    clarification_questions = relationship(
        "ClarificationQuestion",
        back_populates="project",
        order_by="ClarificationQuestion.id",
        cascade="all, delete-orphan",
    )
    deliveries = relationship(
        "ProjectDelivery",
        back_populates="project",
        order_by="ProjectDelivery.version_number.desc(), ProjectDelivery.id.desc()",
        cascade="all, delete-orphan",
    )


class ProjectBrief(Base):
    __tablename__ = "project_briefs"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), unique=True, nullable=False)
    brief_data = Column(JSON, nullable=False)
    is_finalized = Column(Boolean, nullable=False, default=False)
    customer_review_status = Column(String(32), nullable=False, default="pending")
    customer_feedback = Column(Text, nullable=True)
    finalized_at = Column(DateTime(timezone=True), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    project = relationship("Project", back_populates="brief")


class ClarificationQuestion(Base):
    __tablename__ = "clarification_questions"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    reason = Column(Text, nullable=False, default="")
    priority = Column(String(16), nullable=False, default="medium")
    answer_text = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    answered_at = Column(DateTime(timezone=True), nullable=True)

    project = relationship("Project", back_populates="clarification_questions")


class ProjectDelivery(Base):
    __tablename__ = "project_deliveries"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    developer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    version_number = Column(Integer, nullable=False, default=1)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    github_url = Column(String(500), nullable=True)
    live_url = Column(String(500), nullable=True)
    review_status = Column(String(32), nullable=False, default="pending")
    revision_comment = Column(Text, nullable=True)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    project = relationship("Project", back_populates="deliveries")
    developer = relationship("User", foreign_keys=[developer_id])
    files = relationship(
        "DeliveryFile",
        back_populates="delivery",
        order_by="DeliveryFile.id",
        cascade="all, delete-orphan",
    )


class DeliveryFile(Base):
    __tablename__ = "delivery_files"

    id = Column(Integer, primary_key=True, index=True)
    delivery_id = Column(
        Integer, ForeignKey("project_deliveries.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    original_filename = Column(String(255), nullable=False)
    mime_type = Column(String(128), nullable=False)
    file_size = Column(Integer, nullable=False)
    storage_bucket = Column(String(128), nullable=False)
    storage_path = Column(String(512), nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    delivery = relationship("ProjectDelivery", back_populates="files")
