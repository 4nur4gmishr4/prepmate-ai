import { Link } from 'react-router-dom';
export default function StaticPage({ title, content }: { title: string; content: string }) {
  const sections = content
    .trim()
    .split(/\n\n+/)
    .filter(Boolean)
    .map((block, i) => {
      const [first, ...rest] = block.split('\n');
      const heading = /^\d+\.\s/.test(first) ? first : rest.length > 0 ? first : '';
      return { id: `section-${i}`, heading, body: heading ? rest : [first, ...rest] };
    });
  return (
    <main id="main-content" className="article-layout">
      <article>
        <div className="eyebrow">
          <Link className="text-link" to="/">
            Roundcraft
          </Link>{' '}
          / Information
        </div>
        <h1>{title}</h1>
        {sections.map((s) => (
          <section key={s.id} id={s.id}>
            {s.heading && <h2>{s.heading}</h2>}
            {s.body.map((line, i) =>
              line.startsWith('- ') ? <p key={i}>• {line.slice(2)}</p> : <p key={i}>{line}</p>,
            )}
          </section>
        ))}
      </article>
      {sections.filter((s) => s.heading).length > 1 && (
        <nav className="article-toc" aria-label="On this page">
          <div className="eyebrow">On this page</div>
          {sections
            .filter((s) => s.heading)
            .map((s) => (
              <a key={s.id} href={'#' + s.id}>
                {s.heading}
              </a>
            ))}
        </nav>
      )}
    </main>
  );
}
