// Account rules shared by the registration and settings forms. They must match
// backend/app/schemas/user.py; the backend checks them again and has the last word.
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 30 // size of the users.user_name column
export const PASSWORD_MIN_LENGTH = 3
