"""数据库模型与连接。

新模型请在本包内定义（继承 Base），并在此导出，确保 create_db_and_tables()
能发现全部表结构。
"""

from app.models.base import Base
from app.models.comparison_benchmark import ComparisonBenchmark
from app.models.concept import Concept
from app.models.concept_extraction import ConceptExtraction
from app.models.concept_relation import ConceptRelation
from app.models.database import SessionLocal, create_db_and_tables, engine, get_db
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.models.experiment import Experiment
from app.models.experiment_analysis import ExperimentAnalysis
from app.models.experiment_generation import ExperimentGeneration
from app.models.experiment_run import ExperimentRun
from app.models.experiment_spec import ExperimentSpec
from app.models.experiment_verification import ExperimentVerification
from app.models.insight import Insight
from app.models.presentation import Presentation
from app.models.research_report import ResearchReport
from app.models.project import Project
from app.models.question import Question
from app.models.quiz import Quiz
from app.models.quiz_submission import QuizSubmission
from app.models.user import User

__all__ = [
    "Base",
    "ComparisonBenchmark",
    "Concept",
    "ConceptExtraction",
    "ConceptRelation",
    "Document",
    "DocumentSection",
    "Experiment",
    "ExperimentAnalysis",
    "ExperimentGeneration",
    "ExperimentRun",
    "ExperimentSpec",
    "ExperimentVerification",
    "Insight",
    "Presentation",
    "ResearchReport",
    "Project",
    "Question",
    "Quiz",
    "QuizSubmission",
    "SessionLocal",
    "User",
    "create_db_and_tables",
    "engine",
    "get_db",
]
