"""Service layer for comments on meal posts."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.meal_post import MealPost
from app.models.meal_post_comment import MealPostComment
from app.models.user import User
from app.schemas.meal_post import MealPostAuthor
from app.schemas.meal_post_comment import CommentPage, CommentRead
from app.services import user_pp_service

_POST_NOT_FOUND = "Post not found"


def _post_or_404(db: Session, post_id: int) -> MealPost:
    post = db.get(MealPost, post_id)
    if post is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, _POST_NOT_FOUND)
    return post


def _may_delete(user: User, comment: MealPostComment, post: MealPost) -> bool:
    """People can delete their own comments and any comment under their own post."""
    return user.id in (comment.user_id, post.author_user_id)


def _to_read(
    comment: MealPostComment, author: User, has_photo: bool, can_delete: bool
) -> CommentRead:
    return CommentRead(
        id=comment.id,
        body=comment.body,
        created_at=comment.created_at,
        author=MealPostAuthor(
            id=author.id,
            user_name=author.user_name,
            name=author.name,
            surname=author.surname,
            has_photo=has_photo,
        ),
        can_delete=can_delete,
    )


def counts_by_post(db: Session, post_ids: list[int]) -> dict[int, int]:
    """Number of comments per post; posts without comments are left out."""
    if not post_ids:
        return {}
    rows = db.execute(
        select(MealPostComment.post_id, func.count())
        .where(MealPostComment.post_id.in_(post_ids))
        .group_by(MealPostComment.post_id)
    ).all()
    return {post_id: count for post_id, count in rows}


def list_comments(
    db: Session, viewer: User, post_id: int, limit: int, before_id: int | None = None
) -> CommentPage:
    """Return one page of a post's comments, newest first (keyset pagination)."""
    post = _post_or_404(db, post_id)
    query = (
        select(MealPostComment, User)
        .join(User, User.id == MealPostComment.user_id)
        .where(MealPostComment.post_id == post_id)
        .order_by(MealPostComment.id.desc())
        # One extra row tells us whether another page exists.
        .limit(limit + 1)
    )
    if before_id is not None:
        query = query.where(MealPostComment.id < before_id)

    rows = db.execute(query).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    with_photo = user_pp_service.ids_with_photo(db, (author.id for _, author in rows))
    return CommentPage(
        items=[
            _to_read(
                comment, author, author.id in with_photo, _may_delete(viewer, comment, post)
            )
            for comment, author in rows
        ],
        next_before_id=rows[-1][0].id if has_more else None,
    )


def add_comment(db: Session, user: User, post_id: int, body: str) -> CommentRead:
    _post_or_404(db, post_id)
    comment = MealPostComment(post_id=post_id, user_id=user.id, body=body)
    db.add(comment)
    try:
        db.commit()
    except IntegrityError:
        # The post was deleted between the check above and the insert.
        db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, _POST_NOT_FOUND)
    db.refresh(comment)
    has_photo = user.id in user_pp_service.ids_with_photo(db, [user.id])
    return _to_read(comment, user, has_photo, can_delete=True)


def delete_comment(db: Session, user: User, post_id: int, comment_id: int) -> None:
    post = _post_or_404(db, post_id)
    comment = db.scalar(
        select(MealPostComment).where(
            MealPostComment.id == comment_id, MealPostComment.post_id == post_id
        )
    )
    if comment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Comment not found")
    if not _may_delete(user, comment, post):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "You can only delete your own comments or comments on your posts.",
        )
    db.delete(comment)
    db.commit()
