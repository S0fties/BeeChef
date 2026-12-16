"""     Diet schemas.   """

from pydantic import BaseModel, ConfigDict, Field

from app.models.diet import DietType


class DietCreate(BaseModel):
    diet_type: DietType = Field(
        ...,
        ge=0,
        le=255,
        description="8-bit integer representing the predefined diet type.",
    )


class DietResponse(BaseModel):
    id: int
    user_id: int
    diet_type: int = Field(..., ge=0, le=255)

    model_config = ConfigDict(from_attributes=True)