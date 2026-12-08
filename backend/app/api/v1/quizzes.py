"""学习评测中心接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.database import get_db
from app.models.project import Project
from app.models.question import Question
from app.models.quiz import Quiz
from app.schemas.quiz import (
    QuestionCreate,
    QuestionRead,
    QuestionReorder,
    QuestionUpdate,
    QuizDetail,
    QuizProgress,
    QuizRead,
    QuizSubmitRequest,
    QuizSubmitResult,
)
from app.schemas.response import ApiResponse, success
from app.services import quiz as quiz_service

router = APIRouter(prefix="/projects/{project_id}/quizzes", tags=["学习评测"])
# 题目按 ID 操作的全局路由
questions_global_router = APIRouter(prefix="/questions", tags=["学习评测"])


def _quiz_read(db: Session, quiz: Quiz) -> QuizRead:
    return QuizRead(
        id=quiz.id,
        project_id=quiz.project_id,
        title=quiz.title,
        status=quiz.status,
        method=quiz.method,
        error_message=quiz.error_message,
        question_count=db.scalar(
            select(func.count()).select_from(Question).where(Question.quiz_id == quiz.id)
        )
        or 0,
        created_at=quiz.created_at,
    )


@router.post(
    "/generate",
    response_model=ApiResponse[QuizRead],
    summary="自动生成测验（基于概念与实验，后台执行）",
)
def generate_quiz(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    concept_count = db.scalar(
        select(Concept.id).where(Concept.project_id == project_id).limit(1)
    )
    if concept_count is None:
        raise HTTPException(status_code=400, detail="项目还没有提取概念，请先在知识图谱页提取")
    if quiz_service.get_processing_quiz(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有测验生成中，请稍候")

    quiz = Quiz(project_id=project_id, title="知识测验", status="processing")
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    background_tasks.add_task(quiz_service.run_generation_in_background, quiz.id)
    return success(_quiz_read(db, quiz))


@router.get(
    "",
    response_model=ApiResponse[list[QuizRead]],
    summary="测验列表",
)
def list_quizzes(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success([_quiz_read(db, quiz) for quiz in quiz_service.list_quizzes(db, project_id)])


@router.get(
    "/progress",
    response_model=ApiResponse[QuizProgress],
    summary="学习进度统计（知识点掌握、易错点、待复习）",
)
def get_progress(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(quiz_service.get_progress(db, project_id))


@router.get(
    "/{quiz_id}",
    response_model=ApiResponse[QuizDetail],
    summary="测验详情（含题目）",
)
def get_quiz(project_id: int, quiz_id: int, db: Session = Depends(get_db)) -> Any:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None or quiz.project_id != project_id:
        raise HTTPException(status_code=404, detail="测验不存在")
    concepts = {
        c.id: c.name
        for c in db.scalars(select(Concept).where(Concept.project_id == project_id)).all()
    }
    questions = list(
        db.scalars(
            select(Question)
            .where(Question.quiz_id == quiz_id)
            .order_by(Question.sort_order, Question.id)
        ).all()
    )
    base = _quiz_read(db, quiz)
    return success(
        QuizDetail(
            **base.model_dump(),
            questions=[
                QuestionRead(
                    id=q.id,
                    quiz_id=q.quiz_id,
                    concept_id=q.concept_id,
                    concept_name=concepts.get(q.concept_id),
                    experiment_id=q.experiment_id,
                    content=q.content,
                    question_type=q.question_type,
                    options=q.options,
                    answer=q.answer,
                    explanation=q.explanation,
                    source_quote=q.source_quote,
                    page_num=q.page_num,
                )
                for q in questions
            ],
        )
    )


@router.post(
    "/{quiz_id}/submit",
    response_model=ApiResponse[QuizSubmitResult],
    summary="提交答案并自动评分（含错因诊断）",
)
def submit_quiz(
    project_id: int,
    quiz_id: int,
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
) -> Any:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None or quiz.project_id != project_id:
        raise HTTPException(status_code=404, detail="测验不存在")
    if quiz.status != "success":
        raise HTTPException(status_code=400, detail="测验尚未生成完成")
    return success(quiz_service.submit_quiz(db, quiz, payload.answers))


# ============ 题目手动增删改 ============


def _question_read(db: Session, question: Question) -> QuestionRead:
    concept = db.get(Concept, question.concept_id) if question.concept_id else None
    return QuestionRead(
        id=question.id,
        quiz_id=question.quiz_id,
        concept_id=question.concept_id,
        concept_name=concept.name if concept else None,
        experiment_id=question.experiment_id,
        content=question.content,
        question_type=question.question_type,
        options=question.options,
        answer=question.answer,
        explanation=question.explanation,
        source_quote=question.source_quote,
        page_num=question.page_num,
    )


@router.post(
    "/{quiz_id}/questions",
    response_model=ApiResponse[QuestionRead],
    summary="手动新增题目（支持全部题型）",
)
def add_question(
    project_id: int, quiz_id: int, payload: QuestionCreate, db: Session = Depends(get_db)
) -> Any:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None or quiz.project_id != project_id:
        raise HTTPException(status_code=404, detail="测验不存在")
    max_order = db.scalar(
        select(func.max(Question.sort_order)).where(Question.quiz_id == quiz_id)
    ) or 0
    question = Question(quiz_id=quiz_id, sort_order=max_order + 1, **payload.model_dump())
    db.add(question)
    db.commit()
    db.refresh(question)
    return success(_question_read(db, question))


@questions_global_router.put(
    "/{question_id}",
    response_model=ApiResponse[QuestionRead],
    summary="手动修订题目（题干/选项/答案/解析/关联概念）",
)
def update_question(
    question_id: int, payload: QuestionUpdate, db: Session = Depends(get_db)
) -> Any:
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="题目不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(question, field, value)
    db.commit()
    db.refresh(question)
    return success(_question_read(db, question))


@questions_global_router.delete(
    "/{question_id}",
    response_model=ApiResponse[None],
    summary="删除题目",
)
def delete_question(question_id: int, db: Session = Depends(get_db)) -> Any:
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(status_code=404, detail="题目不存在")
    db.delete(question)
    db.commit()
    return success(None)


@router.put(
    "/{quiz_id}/reorder",
    response_model=ApiResponse[None],
    summary="调整题目顺序",
)
def reorder_questions(
    project_id: int, quiz_id: int, payload: QuestionReorder, db: Session = Depends(get_db)
) -> Any:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None or quiz.project_id != project_id:
        raise HTTPException(status_code=404, detail="测验不存在")
    for index, question_id in enumerate(payload.question_ids):
        question = db.get(Question, question_id)
        if question is not None and question.quiz_id == quiz_id:
            question.sort_order = index
    db.commit()
    return success(None)
