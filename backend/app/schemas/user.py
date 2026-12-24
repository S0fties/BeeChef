from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

# Rules shared by registration and the account settings, so the two cannot drift apart.
# USER_NAME_MAX_LENGTH is the size of the users.user_name column.
USER_NAME_MIN_LENGTH = 3
USER_NAME_MAX_LENGTH = 30
PASSWORD_MIN_LENGTH = 3
# bcrypt only uses the first 72 bytes; a longer password would be cut without notice.
PASSWORD_MAX_BYTES = 72


def validate_user_name(value: str) -> str:
    """Trim the user name and check its length after trimming."""
    value = value.strip()
    if not USER_NAME_MIN_LENGTH <= len(value) <= USER_NAME_MAX_LENGTH:
        raise ValueError(
            f"Username must be {USER_NAME_MIN_LENGTH}-{USER_NAME_MAX_LENGTH} characters long"
        )
    return value


def validate_new_password(value: str) -> str:
    """Check a password that is being set (registration or a password change)."""
    if len(value) < PASSWORD_MIN_LENGTH:
        raise ValueError(f"Password must be at least {PASSWORD_MIN_LENGTH} characters long")
    if len(value.encode()) > PASSWORD_MAX_BYTES:
        raise ValueError("Password too long!")
    return value


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str = Field(min_length=1, max_length=50)
    surname: str = Field(min_length=1, max_length=50)
    user_name: str

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_new_password(v)

    @field_validator("name", "surname")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name fields must not be blank")
        return v

    @field_validator("user_name")
    @classmethod
    def check_user_name(cls, v: str) -> str:
        return validate_user_name(v)


class UserLogin(BaseModel):
    # plain str on purpose: a malformed email at login is just "bad credentials" (401)
    email: str
    password: str


class PasswordChange(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return validate_new_password(v)

    @model_validator(mode="after")
    def passwords_differ(self):
        if self.current_password == self.new_password:
            raise ValueError("New password must be different from current password")
        return self


class UsernameChange(BaseModel):
    new_user_name: str

    @field_validator("new_user_name")
    @classmethod
    def check_user_name(cls, v: str) -> str:
        return validate_user_name(v)



class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    name: str
    surname: str
    user_name: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"