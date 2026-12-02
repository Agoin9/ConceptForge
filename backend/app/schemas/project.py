"""项目相关的 Pydantic 请求/响应模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ProjectBase(BaseModel):
    """项目公共字段。"""

    name: str = Field(..., min_length=1, max_length=200, description="项目名称")
    type: str = Field(
        default="paper", min_length=1, max_length=50, description="项目类型"
    )


class ProjectCreate(ProjectBase):
    """创建项目请求。"""

    user_id: int = Field(..., gt=0, description="所属用户 ID")


class ProjectUpdate(BaseModel):
    """更新项目请求：name / type 至少提供一个。"""

    name: str | None = Field(
        default=None, min_length=1, max_length=200, description="项目名称"
    )
    type: str | None = Field(
        default=None, min_length=1, max_length=50, description="项目类型"
    )

    @model_validator(mode="after")
    def _check_at_least_one(self) -> "ProjectUpdate":
        if self.name is None and self.type is None:
            raise ValueError("至少需要提供 name 或 type 中的一个字段")
        return self


class ProjectRead(ProjectBase):
    """项目响应。"""

    id: int
    user_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ProjectListData(BaseModel):
    """项目分页列表。"""

    items: list[ProjectRead]
    total: int
    page: int
    page_size: int
