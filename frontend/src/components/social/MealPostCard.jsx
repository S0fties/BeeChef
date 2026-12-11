import { RecipeCard } from '../recipes'
import PhotoCarousel from './PhotoCarousel.jsx'
import { useAuthorizedImages } from '../../hooks/useAuthorizedImages'
import { toSharedRecipeCardData } from '../../utils/sharedRecipeCard'
import { formatTimeAgo } from '../../utils/timeAgo'

function MealPostCard({ post }) {
  const { author, recipe } = post
  const fullName = [author.name, author.surname].filter(Boolean).join(' ')
  const initial = (author.name || author.user_name).charAt(0).toUpperCase()
  const photos = useAuthorizedImages(post.image_urls)

  return (
    <article aria-label={recipe.title} className="border-b border-[#e9e9df] py-5">
      <header className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] font-bold text-[#456346]"
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold text-[#2e4433]">
            {fullName || author.user_name}
          </p>
          <p className="m-0 truncate text-xs text-[#81867c]">@{author.user_name}</p>
        </div>
        <time
          dateTime={post.created_at}
          title={new Date(post.created_at).toLocaleString()}
          className="shrink-0 text-xs text-[#81867c]"
        >
          {formatTimeAgo(post.created_at)}
        </time>
      </header>

      {photos.length > 0 && <PhotoCarousel photos={photos} keys={post.image_urls} />}

      {post.description && (
        <p className="m-0 mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-[#4e5e4d]">
          {post.description}
        </p>
      )}

      {/* Read-only in the feed: no favorite, fork or edit actions here. */}
      <RecipeCard
        className="mt-3"
        recipe={toSharedRecipeCardData(recipe, photos[0]?.src)}
      />
    </article>
  )
}

export default MealPostCard
