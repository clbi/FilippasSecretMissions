import { useState } from 'react'
import { posts, profiles } from '../content/social'
import { byNewest, stamp } from '../format'
import { AppShell, Initials, PictureCard } from '../ui'

const feed = [...posts].sort(byNewest)

export default function FeedApp({ onClose }: { onClose: () => void }) {
  const [profile, setProfile] = useState<string | null>(null)

  if (profile) {
    const p = profiles[profile]
    return (
      <AppShell title={profile} onBack={() => setProfile(null)} backLabel="Flöde" tint="#4a63c9">
        <div className="mg-contact">
          <Initials name={profile} size={84} />
          <h3>{profile}</h3>
          {p && <p>{p.about}</p>}
          <dl className="mg-fields">
            {p?.lives && (
              <>
                <dt>bor i</dt>
                <dd>{p.lives}</dd>
              </>
            )}
            {p?.phone && (
              <>
                <dt>telefon</dt>
                <dd>{p.phone}</dd>
              </>
            )}
          </dl>
        </div>
        {feed
          .filter((x) => x.author === profile)
          .map((x) => (
            <PostCard key={x.id} post={x} onAuthor={setProfile} />
          ))}
      </AppShell>
    )
  }

  return (
    <AppShell title="vänboken" onBack={onClose} tint="#4a63c9">
      {feed.map((x) => (
        <PostCard key={x.id} post={x} onAuthor={setProfile} />
      ))}
    </AppShell>
  )
}

function PostCard({ post, onAuthor }: { post: (typeof posts)[number]; onAuthor: (name: string) => void }) {
  return (
    <article className="mg-post">
      <header className="mg-post__head">
        <Initials name={post.author} size={40} />
        <div>
          <button type="button" className="mg-link mg-strong" onClick={() => onAuthor(post.author)}>
            {post.author}
          </button>
          <small className="mg-muted mg-block">
            {stamp(post.at)}
            {post.place && ` · 📍 ${post.place}`}
          </small>
        </div>
      </header>
      <p className="mg-post__text">{post.text}</p>
      {post.live && <p className="mg-live">🔴 {post.live}</p>}
      {post.picture && <PictureCard picture={post.picture} />}
      <p className="mg-muted mg-small">
        👍 {post.likes} · {post.comments?.length ?? 0} kommentarer
      </p>
      {post.comments?.map((c, i) => (
        <div key={i} className="mg-comment">
          <button type="button" className="mg-link mg-strong" onClick={() => onAuthor(c.author)}>
            {c.author}
          </button>{' '}
          {c.text}
          <small className="mg-muted mg-block">{stamp(c.at)}</small>
        </div>
      ))}
    </article>
  )
}
