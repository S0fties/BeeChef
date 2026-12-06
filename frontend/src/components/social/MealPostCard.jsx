import { ImageOff } from 'lucide-react'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { formatTimeAgo } from '../../utils/timeAgo'

function MealPhoto({ path, alt }) {
  const { src, status } = useAuthorizedImage(path)

  if (status === 'error') {
    return (
      <div className="mt-3 flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-[#eef1ea] bg-[#f4f7ef] text-[#697065]">
        <ImageOff aria-hidden="true" size={22} />
        <span className="text-xs font-medium">Photo unavailable</span>
      </div>
    )
  }

  return (
    <div className="mt-3 aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f4f7ef]">
      {src ? (
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="h-full w-full animate-pulse bg-[#edf2e8]" />
      )}
    </div>
  )
}

function MealPostCard({ post }) {
  const { author } = post
  const fullName = [author.name, author.surname].filter(Boolean).join(' ')
  const initial = (author.name || author.user_name).charAt(0).toUpperCase()

  return (
    <article aria-label={post.title} className="border-b border-[#e9e9df] py-5">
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

      {post.image_url && <MealPhoto path={post.image_url} alt={post.title} />}

      <h3 className="m-0 mt-3 text-[15px] font-semibold leading-snug text-[#253b2d]">
        {post.title}
      </h3>
      {post.description && (
        <p className="m-0 mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-[#4e5e4d]">
          {post.description}
        </p>
      )}
    </article>
  )
}

export default MealPostCard
