"""学习评测业务逻辑：生成、提交评分、错因诊断、进度统计。"""

import json
import re

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.database import SessionLocal
from app.models.experiment import Experiment
from app.models.question import Question
from app.models.quiz import Quiz
from app.models.quiz_submission import QuizSubmission
from app.services.quiz_generator import generate_questions

# 概念类别 → 错因类型
ERROR_TYPE_MAP = {
    "concept": ("concept", "概念理解错误"),
    "parameter": ("param", "参数理解错误"),
    "formula": ("formula", "公式掌握错误"),
    "algorithm": ("step", "算法步骤错误"),
    "problem": ("result_judgment", "结果判断错误"),
    "io": ("result_judgment", "结果判断错误"),
}


def run_generation_in_background(quiz_id: int) -> None:
    """后台生成测验题目。"""
    db = SessionLocal()
    try:
        quiz = db.get(Quiz, quiz_id)
        if quiz is None:
            return
        concepts = list(
            db.scalars(
                select(Concept).where(Concept.project_id == quiz.project_id).order_by(Concept.id)
            ).all()
        )
        if not concepts:
            raise ValueError("项目还没有提取概念，请先在知识图谱页提取")
        experiments = list(
            db.scalars(
                select(Experiment)
                .where(Experiment.project_id == quiz.project_id)
                .order_by(Experiment.id)
            ).all()
        )
        method, note, questions = generate_questions(concepts, experiments)
        if not questions:
            # 概念存在但一道题都没生成出来（概念缺定义等）：
            # 标记失败并给出友好提示，而不是生成一个空测验
            raise ValueError(
                "未能生成有效题目：概念缺少定义信息，请先在知识图谱页重新提取概念"
            )

        db.execute(delete(Question).where(Question.quiz_id == quiz_id))
        for item in questions:
            db.add(Question(quiz_id=quiz_id, **item))
        quiz = db.get(Quiz, quiz_id)
        quiz.status = "success"
        quiz.method = method
        # 降级时把原因存下来，前端可展示
        quiz.error_message = note
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        quiz = db.get(Quiz, quiz_id)
        if quiz is not None:
            quiz.status = "failed"
            quiz.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_processing_quiz(db: Session, project_id: int) -> Quiz | None:
    return db.scalars(
        select(Quiz).where(Quiz.project_id == project_id, Quiz.status == "processing")
    ).first()


def list_quizzes(db: Session, project_id: int) -> list[Quiz]:
    return list(
        db.scalars(
            select(Quiz)
            .where(Quiz.project_id == project_id)
            .order_by(Quiz.created_at.desc(), Quiz.id.desc())
        ).all()
    )


def _normalize_answer(text: str) -> str:
    return re.sub(r"\s+", "", text).strip().casefold()


def _check_answer(question: Question, submitted) -> bool:
    """按题型判定对错。"""
    qtype = question.question_type
    if qtype == "multiple_choice":
        expected = set(json.loads(question.answer))
        actual = set(submitted) if isinstance(submitted, list) else set()
        return expected == actual
    if qtype == "param_prediction":
        try:
            expected = float(question.answer)
            actual = float(submitted)
        except (TypeError, ValueError):
            return False
        return abs(actual - expected) <= 0.05 * max(1.0, abs(expected))
    if qtype == "true_false":
        submitted_text = str(submitted).strip().casefold()
        return submitted_text in ("正确", "错误", "true", "false") and (
            submitted_text == _normalize_answer(question.answer)
            or submitted_text in ("true", "false") and submitted_text == ("true" if "正确" in question.answer else "false")
        )
    # single_choice / fill_blank
    return _normalize_answer(str(submitted)) == _normalize_answer(question.answer)


def submit_quiz(db: Session, quiz: Quiz, answers: dict) -> dict:
    """提交评分：返回逐题结果与错因诊断。"""
    questions = list(
        db.scalars(select(Question).where(Question.quiz_id == quiz.id).order_by(Question.id)).all()
    )
    concepts = {
        c.id: c for c in db.scalars(select(Concept).where(Concept.project_id == quiz.project_id)).all()
    }
    experiments = list(
        db.scalars(select(Experiment).where(Experiment.project_id == quiz.project_id)).all()
    )
    default_experiment_id = experiments[0].id if experiments else None

    results = []
    diagnoses = []
    correct_count = 0
    for question in questions:
        submitted = answers.get(str(question.id))
        correct = _check_answer(question, submitted) if submitted is not None else False
        if correct:
            correct_count += 1
        concept = concepts.get(question.concept_id)
        diagnosis = None
        if not correct:
            error_type, label = ERROR_TYPE_MAP.get(
                concept.concept_type if concept else "concept", ("concept", "概念理解错误")
            )
            recommended = question.experiment_id or default_experiment_id
            diagnosis = {
                "question_id": question.id,
                "error_type": error_type,
                "error_type_label": label,
                "concept_name": concept.name if concept else None,
                "recommended_experiment_id": recommended,
                "recommendation": f"建议复习「{concept.name}」相关知识点，并运行对应实验加深理解"
                if concept
                else "建议回顾原文对应章节",
            }
            diagnoses.append(diagnosis)
        results.append(
            {
                "question_id": question.id,
                "correct": correct,
                "user_answer": submitted,
                "standard_answer": question.answer,
                "explanation": question.explanation,
                "diagnosis": diagnosis,
            }
        )

    score = round(correct_count / len(questions) * 100) if questions else 0

    detail = {
        "questions": [
            {
                "question_id": r["question_id"],
                "correct": r["correct"],
                "concept_id": next((q.concept_id for q in questions if q.id == r["question_id"]), None),
                "concept_name": (
                    next(
                        (
                            concepts[q.concept_id].name
                            for q in questions
                            if q.id == r["question_id"] and q.concept_id in concepts
                        ),
                        None,
                    )
                ),
                "error_type": (r["diagnosis"] or {}).get("error_type"),
            }
            for r in results
        ],
        "diagnoses": diagnoses,
    }
    submission = QuizSubmission(
        quiz_id=quiz.id,
        project_id=quiz.project_id,
        answers=answers,
        detail=detail,
        score=score,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    return {
        "submission_id": submission.id,
        "quiz_id": quiz.id,
        "score": score,
        "correct_count": correct_count,
        "total": len(questions),
        "questions": results,
        "diagnoses": diagnoses,
    }


def get_progress(db: Session, project_id: int) -> dict:
    """学习进度统计：各知识点掌握情况、易错点、待复习。"""
    submissions = list(
        db.scalars(
            select(QuizSubmission)
            .where(QuizSubmission.project_id == project_id)
            .order_by(QuizSubmission.created_at.desc(), QuizSubmission.id.desc())
        ).all()
    )
    concepts = {
        c.id: c
        for c in db.scalars(select(Concept).where(Concept.project_id == project_id)).all()
    }

    # 聚合：concept_name -> {attempts, correct}
    stats: dict[str, dict] = {}
    error_types: dict[str, int] = {}
    recent_wrong: set[str] = set()
    for index, submission in enumerate(submissions):
        for item in (submission.detail or {}).get("questions", []):
            name = item.get("concept_name")
            if not name:
                continue
            entry = stats.setdefault(name, {"attempts": 0, "correct": 0})
            entry["attempts"] += 1
            if item.get("correct"):
                entry["correct"] += 1
            else:
                error_type = item.get("error_type") or "concept"
                error_types[error_type] = error_types.get(error_type, 0) + 1
                if index == 0:
                    recent_wrong.add(name)

    points = []
    for name, entry in stats.items():
        mastery = entry["correct"] / entry["attempts"] if entry["attempts"] else 0.0
        concept = next((c for c in concepts.values() if c.name == name), None)
        points.append(
            {
                "concept_name": name,
                "concept_type": concept.concept_type if concept else None,
                "attempts": entry["attempts"],
                "correct": entry["correct"],
                "mastery": round(mastery, 3),
            }
        )
    points.sort(key=lambda p: (-p["mastery"], -p["attempts"]))

    labels = {k: v[1] for k, v in ERROR_TYPE_MAP.values()}
    error_type_stats = [
        {"error_type": key, "label": labels.get(key, key), "count": count}
        for key, count in sorted(error_types.items(), key=lambda kv: -kv[1])
    ]
    weak = [p for p in points if p["attempts"] > 0 and p["mastery"] < 0.6]
    to_review = [p for p in points if p["concept_name"] in recent_wrong]

    return {
        "points": points,
        "error_types": error_type_stats,
        "weak_points": weak,
        "to_review": to_review,
        "total_attempts": len(submissions),
        "average_score": round(sum(s.score for s in submissions) / len(submissions), 1)
        if submissions
        else 0.0,
    }
