"""Service layer for publishing meals to the social feeds."""

import logging
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from uuid import UUID

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import case, delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.friend_request import FriendRequest, FriendRequestStatus
from app.models.meal_post import MealImage, MealPost
from app.models.meal_post_reaction import MealPostReaction, ReactionType
from app.models.recipe import Recipe, RecipeImage
from app.models.user import User
from app.db.session import release_connection
from app.schemas.meal_post import (
    MealFeedPage,
    MealPostAuthor,
    MealPostCount,
    MealPostRead,
    PostReactions,
    PostRecipe,
)
from app.services import comment_service, user_pp_service
from app.services.image_moderator import ImageModerationError, ImageModerator
from app.services.image_validation import sniff_image_type

logger = logging.getLogger(__name__)

_UNSUPPORTED_PHOTO = "Unsupported file type. Upload a JPEG, PNG or WebP photo."
_PUBLISH_FAILED = "Could not publish the meal. Please try again."
_UPDATE_FAILED = "Could not update the post. Please try again."
_DELETE_FAILED = "Could not delete the post. Please try again."
_UNSUITABLE_PHOTO = "One of the photos isn't suitable for BeeChef. Please choose another one."
_MODERATION_UNAVAILABLE = (
    "Photos can't be checked right now. Try again later or share without photos."
)


def image_url(post_id: int, image_id: int) -> str:
    return f"/api/v1/posts/{post_id}/images/{image_id}"


def recipe_photo_url(post_id: int, updated_at: datetime) -> str:
    """Address of the shared recipe's photo; the version changes with the photo."""
    version = int(updated_at.timestamp() * 1000)
    return f"/api/v1/posts/{post_id}/recipe-photo?v={version}"


def to_read(
    post: MealPost,
    author: User,
    recipe: Recipe,
    image_ids: list[int],
    reactions: PostReactions | None = None,
    recipe_photo_at: datetime | None = None,
    author_has_photo: bool = False,
    comment_count: int = 0,
) -> MealPostRead:
    return MealPostRead(
        id=post.id,
        description=post.description,
        created_at=post.created_at,
        author=MealPostAuthor(
            id=author.id,
            user_name=author.user_name,
            name=author.name,
            surname=author.surname,
            has_photo=author_has_photo,
        ),
        recipe=PostRecipe(
            meal_id=recipe.meal_id,
            title=recipe.title,
            total_prep_minutes=recipe.total_prep_minutes,
            servings=recipe.servings,
            tags=recipe.tags,
            ingredients=recipe.ingredients,
            required_appliances=recipe.required_appliances,
            blocks=recipe.blocks,
            photo_url=recipe_photo_url(post.id, recipe_photo_at) if recipe_photo_at else None,
        ),
        image_urls=[image_url(post.id, image_id) for image_id in image_ids],
        reactions=reactions or PostReactions(),
        comment_count=comment_count,
    )


def _get_shareable_recipe(db: Session, user: User, recipe_id: UUID) -> Recipe:
    """Return a recipe the user may share: their own, or a public one.

    Private recipes of other users get the same 404 as missing ones, so the
    response does not reveal that they exist.
    """
    recipe = db.get(Recipe, recipe_id)
    if recipe is None or not (recipe.is_public or recipe.user_id == user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Recipe not found")
    return recipe


def _read_photo(file: UploadFile, position: int) -> MealImage:
    """Read one upload into a MealImage, or raise 400/413 for a bad file."""
    if file.content_type not in settings.ALLOWED_IMAGE_TYPES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, _UNSUPPORTED_PHOTO)

    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    # Reading one byte past the limit is enough to know the file is too big.
    data = file.file.read(max_bytes + 1)
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The uploaded photo is empty.")
    if len(data) > max_bytes:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            f"Photo exceeds the {settings.MAX_FILE_SIZE_MB} MB limit.",
        )

    mime_type = sniff_image_type(data)
    if mime_type is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, _UNSUPPORTED_PHOTO)
    return MealImage(position=position, image_data=data, mime_type=mime_type)


def _moderate(
    db: Session, images: list[MealImage], moderator: ImageModerator | None
) -> None:
    """Refuse the post unless every photo is confirmed safe (fail closed).

    Photos are checked in parallel, so a post with four photos waits for
    roughly one Gemini call instead of four in a row.
    """
    if not images:
        return
    if moderator is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, _MODERATION_UNAVAILABLE)
    release_connection(db)
    try:
        with ThreadPoolExecutor(max_workers=len(images)) as pool:
            verdicts = list(
                pool.map(lambda image: moderator.is_safe(image.image_data, image.mime_type), images)
            )
    except ImageModerationError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, _MODERATION_UNAVAILABLE)
    if not all(verdicts):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, _UNSUITABLE_PHOTO)


def publish_meal(
    db: Session,
    author: User,
    recipe_id: UUID,
    description: str | None,
    photos: list[UploadFile],
    moderator: ImageModerator | None,
) -> MealPostRead:
    """Publish a recipe to the Global Feed with an optional caption and photos.

    Cheap checks (count, recipe access, file type and size) run first, then
    moderation, and only then is anything written. The post is saved with its
    photos in one transaction, so a failure leaves nothing behind (UC-11 E1).
    """
    if len(photos) > settings.MAX_POST_IMAGES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"You can add up to {settings.MAX_POST_IMAGES} photos.",
        )
    recipe = _get_shareable_recipe(db, author, recipe_id)
    images = [_read_photo(photo, position) for position, photo in enumerate(photos)]
    _moderate(db, images, moderator)

    post = MealPost(
        author_user_id=author.id,
        recipe_id=recipe.meal_id,
        description=description or None,
        images=images,
    )
    db.add(post)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Publishing a meal post failed")
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, _PUBLISH_FAILED)

    db.refresh(post)
    photo_at = _recipe_photo_versions(db, [recipe.meal_id]).get(recipe.meal_id)
    return to_read(
        post,
        author,
        recipe,
        [image.id for image in images],
        recipe_photo_at=photo_at,
        author_has_photo=_has_photo(db, author),
    )


def _has_photo(db: Session, user: User) -> bool:
    return user.id in user_pp_service.ids_with_photo(db, [user.id])


def _recipe_photo_versions(db: Session, recipe_ids: list[UUID]) -> dict[UUID, datetime]:
    """When each recipe's photo last changed, for recipes that have one.

    Only the timestamp is read; it versions the photo URL so a replaced photo
    is fetched again instead of coming from the browser cache.
    """
    if not recipe_ids:
        return {}
    rows = db.execute(
        select(RecipeImage.recipe_id, RecipeImage.updated_at).where(
            RecipeImage.recipe_id.in_(recipe_ids)
        )
    ).all()
    return dict(rows)


def _image_ids_by_post(db: Session, post_ids: list[int]) -> dict[int, list[int]]:
    """Photo ids of the given posts in upload order, without the image bytes."""
    rows = db.execute(
        select(MealImage.post_id, MealImage.id)
        .where(MealImage.post_id.in_(post_ids))
        .order_by(MealImage.post_id, MealImage.position)
    ).all()
    grouped: dict[int, list[int]] = defaultdict(list)
    for post_id, image_id in rows:
        grouped[post_id].append(image_id)
    return grouped


def _reactions_by_post(
    db: Session, post_ids: list[int], viewer_id: int
) -> dict[int, PostReactions]:
    """Like/dislike counts and the viewer's reaction for each post, in one query.

    Posts nobody reacted to are missing from the result; callers fall back
    to zero counts.
    """
    if not post_ids:
        return {}
    rows = db.execute(
        select(
            MealPostReaction.post_id,
            func.count().filter(MealPostReaction.reaction == ReactionType.LIKE),
            func.count().filter(MealPostReaction.reaction == ReactionType.DISLIKE),
            # At most one row per user and post, so max() just picks the viewer's.
            func.max(
                case(
                    (MealPostReaction.user_id == viewer_id, MealPostReaction.reaction),
                )
            ),
        )
        .where(MealPostReaction.post_id.in_(post_ids))
        .group_by(MealPostReaction.post_id)
    ).all()
    return {
        post_id: PostReactions(
            like_count=likes, dislike_count=dislikes, my_reaction=my_reaction
        )
        for post_id, likes, dislikes, my_reaction in rows
    }


def _feed_page(
    db: Session, viewer: User, limit: int, before_id: int | None, *filters
) -> MealFeedPage:
    """Return one page of posts matching ``filters``, newest first.

    Ids grow with every insert, so ordering by id is the same as ordering by
    publish time, and "id < before_id" picks up exactly where the last page
    ended (keyset pagination). Photo ids, reaction and comment counts and who
    has a profile photo each come from one extra query for the whole page; image
    bytes are never loaded here.
    """
    query = (
        select(MealPost, User, Recipe)
        .join(User, User.id == MealPost.author_user_id)
        .join(Recipe, Recipe.meal_id == MealPost.recipe_id)
        .where(*filters)
        .order_by(MealPost.id.desc())
        # One extra row tells us whether another page exists.
        .limit(limit + 1)
    )
    if before_id is not None:
        query = query.where(MealPost.id < before_id)

    rows = db.execute(query).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    post_ids = [post.id for post, _, _ in rows]
    image_ids = _image_ids_by_post(db, post_ids)
    reactions = _reactions_by_post(db, post_ids, viewer.id)
    comment_counts = comment_service.counts_by_post(db, post_ids)
    photo_versions = _recipe_photo_versions(db, list({recipe.meal_id for _, _, recipe in rows}))
    with_photo = user_pp_service.ids_with_photo(db, (author.id for _, author, _ in rows))
    items = [
        to_read(
            post,
            author,
            recipe,
            image_ids.get(post.id, []),
            reactions.get(post.id),
            photo_versions.get(recipe.meal_id),
            author.id in with_photo,
            comment_counts.get(post.id, 0),
        )
        for post, author, recipe in rows
    ]
    return MealFeedPage(
        items=items,
        next_before_id=items[-1].id if has_more else None,
    )


def list_global_feed(
    db: Session, viewer: User, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """Return one page of every other user's posts, newest first.

    The viewer's own posts are left out; they are listed by list_my_posts.
    """
    return _feed_page(db, viewer, limit, before_id, MealPost.author_user_id != viewer.id)


def _friend_ids(user_id: int):
    """Subquery of the user's accepted friends, whichever side sent the request.

    Removing a friend deletes the row, and pending or declined requests are
    filtered out, so only current friendships count (FR-47, FR-48).
    """
    return select(
        case(
            (FriendRequest.requester_user_id == user_id, FriendRequest.recipient_user_id),
            else_=FriendRequest.requester_user_id,
        )
    ).where(
        FriendRequest.status == FriendRequestStatus.ACCEPTED,
        or_(
            FriendRequest.requester_user_id == user_id,
            FriendRequest.recipient_user_id == user_id,
        ),
    )


def list_friends_feed(
    db: Session, user: User, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """Return one page of posts by the user's accepted friends, newest first."""
    return _feed_page(
        db, user, limit, before_id, MealPost.author_user_id.in_(_friend_ids(user.id))
    )


def list_my_posts(
    db: Session, user: User, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """Return one page of the user's own posts, newest first (My posts page)."""
    return list_posts_by(db, user, user, limit, before_id)


def list_posts_by(
    db: Session, viewer: User, author: User, limit: int, before_id: int | None = None
) -> MealFeedPage:
    """Return one page of a user's posts as the viewer sees them, newest first."""
    return _feed_page(db, viewer, limit, before_id, MealPost.author_user_id == author.id)


def count_posts(db: Session, user: User) -> MealPostCount:
    """How many posts the user has published; shown on profiles."""
    count = db.scalar(
        select(func.count()).select_from(MealPost).where(MealPost.author_user_id == user.id)
    )
    return MealPostCount(count=count)


def get_recipe_photo_or_404(db: Session, post_id: int) -> RecipeImage:
    """The photo of the recipe a post shares.

    Anyone who can see the post can see this photo, even when the recipe
    itself is private; sharing it in a post is the author's choice.
    """
    post = _post_or_404(db, post_id)
    image = db.get(RecipeImage, post.recipe_id)
    if image is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return image


def get_image_or_404(db: Session, post_id: int, image_id: int) -> MealImage:
    image = db.scalar(
        select(MealImage).where(MealImage.id == image_id, MealImage.post_id == post_id)
    )
    if image is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    return image


def _post_or_404(db: Session, post_id: int) -> MealPost:
    post = db.get(MealPost, post_id)
    if post is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Post not found")
    return post


def _get_owned_post(db: Session, post_id: int, current_user: User, action: str) -> MealPost:
    post = _post_or_404(db, post_id)
    if post.author_user_id != current_user.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            f"You can only {action} your own posts.",
        )
    return post


def update_meal_post(
    db: Session,
    current_user: User,
    post_id: int,
    description: str | None,
    remove_image_ids: list[int],
    new_photos: list[UploadFile],
    moderator: ImageModerator | None,
) -> MealPostRead:
    """Update a post's caption and/or photos (author only).

    Cheap checks (ownership, photo IDs, total count, file validation) run before
    moderation, and changes are committed in one transaction.
    """
    post = _get_owned_post(db, post_id, current_user, "edit")
    existing_images = list(
        db.scalars(
            select(MealImage)
            .where(MealImage.post_id == post.id)
            .order_by(MealImage.position)
        ).all()
    )
    existing_by_id = {image.id: image for image in existing_images}
    remove_ids = set(remove_image_ids)
    if not remove_ids.issubset(existing_by_id):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "One or more photos do not belong to this post.",
        )

    kept_images = [image for image in existing_images if image.id not in remove_ids]
    if len(kept_images) + len(new_photos) > settings.MAX_POST_IMAGES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"You can add up to {settings.MAX_POST_IMAGES} photos.",
        )

    added_images = [
        _read_photo(photo, position=len(kept_images) + offset)
        for offset, photo in enumerate(new_photos)
    ]
    _moderate(db, added_images, moderator)

    if description is not None:
        post.description = description or None

    try:
        for image_id in remove_ids:
            db.delete(existing_by_id[image_id])
        if remove_ids:
            db.flush()

        for new_position, image in enumerate(kept_images):
            if image.position != new_position:
                image.position = new_position
        if kept_images:
            db.flush()

        for image in added_images:
            image.post_id = post.id
            db.add(image)

        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Updating meal post %s failed", post_id)
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, _UPDATE_FAILED)

    db.refresh(post)
    recipe = db.get(Recipe, post.recipe_id)
    final_image_ids = [image.id for image in kept_images] + [
        image.id for image in added_images
    ]
    reactions = _reactions_by_post(db, [post.id], current_user.id).get(post.id)
    photo_at = _recipe_photo_versions(db, [recipe.meal_id]).get(recipe.meal_id)
    return to_read(
        post,
        current_user,
        recipe,
        final_image_ids,
        reactions,
        photo_at,
        _has_photo(db, current_user),
        comment_service.counts_by_post(db, [post.id]).get(post.id, 0),
    )


def delete_meal_post(db: Session, current_user: User, post_id: int) -> None:
    """Delete a post and its photos (author only)."""
    post = _get_owned_post(db, post_id, current_user, "delete")
    db.delete(post)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Deleting meal post %s failed", post_id)
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, _DELETE_FAILED)


def _reactions_of(db: Session, post_id: int, viewer_id: int) -> PostReactions:
    return _reactions_by_post(db, [post_id], viewer_id).get(post_id) or PostReactions()


def set_reaction(
    db: Session, user: User, post_id: int, reaction: ReactionType
) -> PostReactions:
    """Like or dislike a post; a second reaction replaces the first.

    INSERT ... ON CONFLICT DO UPDATE is one atomic statement, so double clicks
    or two open tabs can never leave two reactions for the same user.
    """
    _post_or_404(db, post_id)
    upsert = insert(MealPostReaction).values(
        post_id=post_id, user_id=user.id, reaction=reaction
    )
    upsert = upsert.on_conflict_do_update(
        index_elements=[MealPostReaction.post_id, MealPostReaction.user_id],
        set_={"reaction": upsert.excluded.reaction},
    )
    try:
        db.execute(upsert)
        db.commit()
    except IntegrityError:
        # The post was deleted between the check above and the insert.
        db.rollback()
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Post not found")
    return _reactions_of(db, post_id, user.id)


def remove_reaction(db: Session, user: User, post_id: int) -> PostReactions:
    """Take back the user's reaction; doing it twice is harmless."""
    _post_or_404(db, post_id)
    db.execute(
        delete(MealPostReaction).where(
            MealPostReaction.post_id == post_id, MealPostReaction.user_id == user.id
        )
    )
    db.commit()
    return _reactions_of(db, post_id, user.id)
